export const TXN_STATES = {
  ACTIVE: "Active",
  PARTIALLY_COMMITTED: "Partially committed",
  COMMITTED: "Committed",
  FAILED: "Failed",
  ABORTED: "Aborted"
};

function makeFrame({
  step,
  actor = "T1",
  op,
  status = "ok",
  txnState,
  data,
  diskData,
  log,
  note,
  crashPoint = null
}) {
  return {
    step,
    actor,
    op,
    status,
    txnState,
    data: { ...data },
    diskData: { ...diskData },
    locks: [],
    waitsFor: [],
    log: log.map((entry) => ({ ...entry })),
    crashPoint,
    note
  };
}

/**
 * Simulates a bank transfer (debit A, credit B) as a pure trace of frames.
 * Never mutates inputs and never touches the DOM.
 */
export function runTransferTrace({
  startA = 500,
  startB = 300,
  amount = 100,
  atomicity = true,
  consistencyCheck = true,
  flushLogAtCommit = true,
  crashAfter = null
} = {}) {
  const frames = [];
  const mem = { A: startA, B: startB };
  const disk = { A: startA, B: startB };
  const log = [];
  let step = 0;

  const pushCrashRecovery = (afterLabel, committedBeforeCrash) => {
    const preCrashA = mem.A;
    const preCrashB = mem.B;

    if (committedBeforeCrash && flushLogAtCommit) {
      frames.push(
        makeFrame({
          step: step++,
          actor: "CRASH",
          op: "power_loss",
          status: "ok",
          txnState: TXN_STATES.COMMITTED,
          data: mem,
          diskData: disk,
          log,
          note: "Power lost after commit. The commit record is safely on disk, so REDO keeps the transfer intact."
        })
      );
      return;
    }

    if (committedBeforeCrash && !flushLogAtCommit) {
      mem.A = disk.A;
      mem.B = disk.B;
      frames.push(
        makeFrame({
          step: step++,
          actor: "CRASH",
          op: "power_loss",
          status: "aborted",
          txnState: TXN_STATES.FAILED,
          data: { A: preCrashA, B: preCrashB },
          diskData: disk,
          log,
          note: "Power lost after \"success\"! Memory is wiped and commit log records never reached disk. State moves to Failed."
        })
      );
      frames.push(
        makeFrame({
          step: step++,
          actor: "RECOVERY",
          op: "abort(T1)",
          status: "aborted",
          txnState: TXN_STATES.ABORTED,
          data: mem,
          diskData: disk,
          log,
          note: `Transfer vanished because log was not flushed at commit: disk still holds A = ${disk.A}, B = ${disk.B}.`
        })
      );
      return;
    }

    // Crashed mid-transaction before commit: by WAL, a log record reaches disk before its dirty data page
    for (const entry of log) {
      entry.flushed = true;
    }
    frames.push(
      makeFrame({
        step: step++,
        actor: "CRASH",
        op: "power_loss",
        status: "aborted",
        txnState: TXN_STATES.FAILED,
        data: { A: preCrashA, B: preCrashB },
        diskData: { ...mem },
        log,
        note: `System crashed ${afterLabel}! Uncommitted partial writes reached storage: A = ${preCrashA}, B = ${preCrashB}.`
      })
    );

    if (atomicity) {
      mem.A = startA;
      mem.B = startB;
      disk.A = startA;
      disk.B = startB;
      log.push({ txn: "T1", kind: "abort", flushed: true });
      frames.push(
        makeFrame({
          step: step++,
          actor: "RECOVERY",
          op: "undo(T1)",
          status: "aborted",
          txnState: TXN_STATES.ABORTED,
          data: mem,
          diskData: disk,
          log,
          note: `Atomicity ON: Recovery manager replays the log backwards (UNDO) and restores A = ${startA}, B = ${startB}.`
        })
      );
    } else {
      disk.A = preCrashA;
      disk.B = preCrashB;
      frames.push(
        makeFrame({
          step: step++,
          actor: "RECOVERY",
          op: "no_undo",
          status: "aborted",
          txnState: TXN_STATES.FAILED,
          data: mem,
          diskData: disk,
          log,
          note: `Atomicity OFF: No UNDO runs. Partial state remains: A = ${disk.A}, B = ${disk.B} (${preCrashA !== startA && preCrashB === startB ? `${amount} is missing!` : "inconsistent balances!"}).`
        })
      );
    }
  };

  log.push({ txn: "T1", kind: "start", flushed: flushLogAtCommit });
  frames.push(
    makeFrame({
      step: step++,
      op: "begin(T1)",
      txnState: TXN_STATES.ACTIVE,
      data: mem,
      diskData: disk,
      log,
      crashPoint: "begin",
      note: `T1 enters Active state. Initial balances: A = ${startA}, B = ${startB}.`
    })
  );
  if (crashAfter === "begin") {
    pushCrashRecovery("right after begin(T1)", false);
    return frames;
  }

  // Step: read(A)
  const readA = mem.A;
  frames.push(
    makeFrame({
      step: step++,
      op: "read(A)",
      txnState: TXN_STATES.ACTIVE,
      data: mem,
      diskData: disk,
      log,
      crashPoint: "readA",
      note: `T1 reads A = ${readA}.`
    })
  );
  if (crashAfter === "readA") {
    pushCrashRecovery("after read(A)", false);
    return frames;
  }

  // Check amount validity & consistency constraint
  if (!Number.isFinite(amount) || amount <= 0) {
    frames.push(
      makeFrame({
        step: step++,
        op: "validate(amount)",
        status: "rejected",
        txnState: TXN_STATES.FAILED,
        data: mem,
        diskData: disk,
        log,
        note: "Transfer amount must be greater than 0. Transaction moves to Failed."
      })
    );
    log.push({ txn: "T1", kind: "abort", flushed: true });
    frames.push(
      makeFrame({
        step: step++,
        op: "rollback(T1)",
        status: "aborted",
        txnState: TXN_STATES.ABORTED,
        data: mem,
        diskData: disk,
        log,
        note: `Aborted cleanly. Balances remain A = ${mem.A}, B = ${mem.B}.`
      })
    );
    return frames;
  }

  const nextA = readA - amount;
  if (consistencyCheck && nextA < 0) {
    frames.push(
      makeFrame({
        step: step++,
        op: `write(A = ${nextA})`,
        status: "rejected",
        txnState: TXN_STATES.FAILED,
        data: mem,
        diskData: disk,
        log,
        note: `Constraint check (balance >= 0) rejected debit: ${readA} - ${amount} = ${nextA} < 0. State moves to Failed.`
      })
    );
    log.push({ txn: "T1", kind: "abort", flushed: true });
    frames.push(
      makeFrame({
        step: step++,
        op: "rollback(T1)",
        status: "aborted",
        txnState: TXN_STATES.ABORTED,
        data: mem,
        diskData: disk,
        log,
        note: `Rolled back to preserve Consistency. A = ${mem.A}, B = ${mem.B}.`
      })
    );
    return frames;
  }

  // Step: write(A)
  mem.A = nextA;
  log.push({ txn: "T1", kind: "write", item: "A", oldVal: readA, newVal: nextA, flushed: flushLogAtCommit });
  frames.push(
    makeFrame({
      step: step++,
      op: `write(A = ${nextA})`,
      txnState: TXN_STATES.ACTIVE,
      data: mem,
      diskData: disk,
      log,
      crashPoint: "writeA",
      note: `T1 debits ${amount} from A (${readA} -> ${nextA}). B is still ${mem.B}.`
    })
  );
  if (crashAfter === "writeA") {
    pushCrashRecovery("after writing A", false);
    return frames;
  }

  // Step: read(B)
  const readB = mem.B;
  frames.push(
    makeFrame({
      step: step++,
      op: "read(B)",
      txnState: TXN_STATES.ACTIVE,
      data: mem,
      diskData: disk,
      log,
      crashPoint: "readB",
      note: `T1 reads B = ${readB}.`
    })
  );
  if (crashAfter === "readB") {
    pushCrashRecovery("after read(B)", false);
    return frames;
  }

  // Step: write(B) -> Partially committed (last statement executed)
  const nextB = readB + amount;
  mem.B = nextB;
  log.push({
    txn: "T1",
    kind: "write",
    item: "B",
    oldVal: readB,
    newVal: nextB,
    flushed: flushLogAtCommit
  });
  frames.push(
    makeFrame({
      step: step++,
      op: `write(B = ${nextB})`,
      txnState: TXN_STATES.PARTIALLY_COMMITTED,
      data: mem,
      diskData: disk,
      log,
      crashPoint: "writeB",
      note: `T1 credits ${amount} to B (${readB} -> ${nextB}). Last statement finished -> Partially committed.`
    })
  );
  if (crashAfter === "writeB") {
    pushCrashRecovery("after write(B) before commit", false);
    return frames;
  }

  // Step: commit
  if (flushLogAtCommit) {
    disk.A = mem.A;
    disk.B = mem.B;
    log.push({ txn: "T1", kind: "commit", flushed: true });
    frames.push(
      makeFrame({
        step: step++,
        op: "commit(T1)",
        txnState: TXN_STATES.COMMITTED,
        data: mem,
        diskData: disk,
        log,
        crashPoint: "afterCommit",
        note: `Log flushed and <T1, commit> written to disk. State is Committed: A = ${disk.A}, B = ${disk.B}.`
      })
    );
  } else {
    log.push({ txn: "T1", kind: "commit", flushed: false });
    frames.push(
      makeFrame({
        step: step++,
        op: "commit(T1) [unflushed]",
        txnState: TXN_STATES.PARTIALLY_COMMITTED,
        data: mem,
        diskData: disk,
        log,
        crashPoint: "afterCommit",
        note: `User told "success" in memory (A = ${mem.A}, B = ${mem.B}), but log is NOT flushed to disk yet (disk still has A = ${disk.A}, B = ${disk.B}).`
      })
    );
  }

  if (crashAfter === "afterCommit") {
    pushCrashRecovery("after commit", true);
  }

  return frames;
}
