export const ISOLATION_LEVELS = {
  RU: {
    id: "RU",
    label: "Read Uncommitted",
    readLock: "none",
    writeLock: "end",
    rangeLock: "none"
  },
  RC: {
    id: "RC",
    label: "Read Committed",
    readLock: "short",
    writeLock: "end",
    rangeLock: "none"
  },
  RR: {
    id: "RR",
    label: "Repeatable Read",
    readLock: "end",
    writeLock: "end",
    rangeLock: "none"
  },
  SER: {
    id: "SER",
    label: "Serializable",
    readLock: "end",
    writeLock: "end",
    rangeLock: "end"
  }
};

export const ISOLATION_SCHEDULES = {
  "dirty-read": {
    id: "dirty-read",
    label: "Dirty read",
    initialData: { A: 100 },
    ops: [
      { txn: "T1", kind: "write", item: "A", val: 50 },
      { txn: "T2", kind: "read", item: "A" },
      { txn: "T1", kind: "abort" },
      { txn: "T2", kind: "commit" }
    ]
  },
  "non-repeatable-read": {
    id: "non-repeatable-read",
    label: "Non-repeatable read",
    initialData: { A: 100 },
    ops: [
      { txn: "T1", kind: "read", item: "A" },
      { txn: "T2", kind: "write", item: "A", val: 150 },
      { txn: "T2", kind: "commit" },
      { txn: "T1", kind: "read", item: "A" },
      { txn: "T1", kind: "commit" }
    ]
  },
  "phantom-read": {
    id: "phantom-read",
    label: "Phantom read",
    initialData: {},
    initialRangeCount: 5,
    ops: [
      { txn: "T1", kind: "scanRange", item: "age>20" },
      { txn: "T2", kind: "insertRange", item: "age>20" },
      { txn: "T2", kind: "commit" },
      { txn: "T1", kind: "scanRange", item: "age>20" },
      { txn: "T1", kind: "commit" }
    ]
  },
  "lost-update": {
    id: "lost-update",
    label: "Lost update",
    initialData: { A: 100 },
    ops: [
      { txn: "T1", kind: "read", item: "A" },
      { txn: "T2", kind: "read", item: "A" },
      { txn: "T1", kind: "write", item: "A", val: 120 },
      { txn: "T2", kind: "write", item: "A", val: 130 },
      { txn: "T1", kind: "commit" },
      { txn: "T2", kind: "commit" }
    ]
  }
};

function findCycle(edges) {
  const adj = new Map();
  for (const [u, v] of edges) {
    if (!adj.has(u)) adj.set(u, []);
    adj.get(u).push(v);
  }
  const color = new Map(); // 0/undef unvisited, 1 visiting, 2 done
  const parent = new Map();

  for (const start of adj.keys()) {
    if (color.get(start)) continue;
    const stack = [[start, 0]];
    color.set(start, 1);

    while (stack.length) {
      const top = stack[stack.length - 1];
      const node = top[0];
      const neighbors = adj.get(node) || [];
      if (top[1] >= neighbors.length) {
        color.set(node, 2);
        stack.pop();
        continue;
      }
      const next = neighbors[top[1]++];
      const nextColor = color.get(next);
      if (nextColor === 1) {
        const cycle = [next];
        for (let i = stack.length - 1; i >= 0; i--) {
          cycle.push(stack[i][0]);
          if (stack[i][0] === next) break;
        }
        return cycle.reverse();
      }
      if (!nextColor) {
        parent.set(next, node);
        color.set(next, 1);
        stack.push([next, 0]);
      }
    }
  }
  return null;
}

function opLabel(op) {
  if (op.kind === "read") return `read(${op.item})`;
  if (op.kind === "write") return `write(${op.item} = ${op.val})`;
  if (op.kind === "scanRange") return `WHERE ${op.item}`;
  if (op.kind === "insertRange") return `INSERT (${op.item})`;
  if (op.kind === "commit") return `commit(${op.txn})`;
  if (op.kind === "abort") return `abort(${op.txn})`;
  return op.kind;
}

/**
 * Simulates an interleaved schedule under lock-based isolation rules.
 * Results emerge purely from lock acquisition/release & conflict rules.
 */
export function runIsolationTrace({ scenarioId, levelId } = {}) {
  const scenario = ISOLATION_SCHEDULES[scenarioId];
  const level = ISOLATION_LEVELS[levelId];
  if (!scenario || !level) {
    throw new Error(`Invalid scenario (${scenarioId}) or isolation level (${levelId})`);
  }

  const data = { ...(scenario.initialData || {}) };
  let rangeCount = scenario.initialRangeCount ?? 5;
  const undoLog = new Map(); // txn -> [{ item, oldVal, type }]
  const locks = []; // { item, mode: 'S'|'X'|'RANGE', owner }
  const txnTimestamps = { T1: 1, T2: 2, T3: 3 };
  const txnReads = { T1: [], T2: [], T3: [] };
  const writesByTxn = new Map(); // item -> Set<txn>
  const dirtyItems = new Map(); // item -> writerTxn
  let lostUpdateVictim = null;

  const aborted = new Set();
  const committed = new Set();
  const blockedBy = new Map(); // txn -> blockerTxn

  // Split ops into per-txn queues while preserving global desired dispatch order
  const txnsPresent = [...new Set(scenario.ops.map((o) => o.txn))];
  const txnCursors = new Map(txnsPresent.map((t) => [t, 0]));
  const txnQueues = new Map(txnsPresent.map((t) => [t, scenario.ops.filter((o) => o.txn === t)]));
  const globalOrder = scenario.ops.map((o) => o.txn);
  let globalCursor = 0;

  const frames = [];
  let step = 0;

  function snapshotLocks() {
    return locks.map((l) => ({ ...l }));
  }

  function snapshotWaitsFor() {
    return [...blockedBy.entries()];
  }

  function emit({ actor, op, status, note }) {
    frames.push({
      step: step++,
      actor,
      op,
      status,
      data: { ...data },
      rangeCount,
      locks: snapshotLocks(),
      waitsFor: snapshotWaitsFor(),
      aborted: [...aborted],
      committed: [...committed],
      reads: { T1: [...txnReads.T1], T2: [...txnReads.T2] },
      note
    });
  }

  function releaseLocks(txn) {
    for (let i = locks.length - 1; i >= 0; i--) {
      if (locks[i].owner === txn) locks.splice(i, 1);
    }
    for (const [waiter, holder] of blockedBy.entries()) {
      if (holder === txn) blockedBy.delete(waiter);
    }
  }

  function rollbackTxn(txn) {
    const entries = undoLog.get(txn) || [];
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i];
      if (e.type === "data") data[e.item] = e.oldVal;
      if (e.type === "range") rangeCount = e.oldVal;
    }
    for (const [item, writer] of dirtyItems.entries()) {
      if (writer === txn) dirtyItems.delete(item);
    }
    aborted.add(txn);
    releaseLocks(txn);
  }

  function findConflictingHolders(txn, item, mode) {
    const holders = [];
    for (const l of locks) {
      if (l.item !== item || l.owner === txn) continue;
      if (mode === "S" && l.mode === "X") holders.push(l.owner);
      else if (mode === "X" && (l.mode === "S" || l.mode === "X")) holders.push(l.owner);
      else if (mode === "RANGE_INSERT" && l.mode === "RANGE") holders.push(l.owner);
    }
    return [...new Set(holders)];
  }

  function acquireLock(txn, item, mode) {
    const conflicts = findConflictingHolders(txn, item, mode);
    if (conflicts.length > 0) {
      return { granted: false, blocker: conflicts[0] };
    }
    const existing = locks.find((l) => l.item === item && l.owner === txn);
    if (existing) {
      if (existing.mode === "S" && mode === "X") existing.mode = "X";
    } else if (mode !== "RANGE_INSERT") {
      locks.push({ item, mode, owner: txn });
    }
    return { granted: true };
  }

  function nextRunnableTxn() {
    // First prefer any non-blocked transaction whose next op is due in globalOrder
    while (globalCursor < globalOrder.length) {
      const t = globalOrder[globalCursor];
      const cur = txnCursors.get(t);
      const q = txnQueues.get(t);
      if (aborted.has(t) || committed.has(t) || cur >= q.length) {
        globalCursor++;
        continue;
      }
      if (!blockedBy.has(t)) return t;
      break;
    }
    // Otherwise pick any unblocked active transaction that still has operations
    for (const t of txnsPresent) {
      if (aborted.has(t) || committed.has(t)) continue;
      if (blockedBy.has(t)) continue;
      if (txnCursors.get(t) < txnQueues.get(t).length) return t;
    }
    return null;
  }

  emit({
    actor: "SYS",
    op: "init",
    status: "ok",
    note: `${scenario.label} under ${level.label}.`
  });

  let dirtyReadHappened = false;
  let nonRepeatableHappened = false;
  let phantomHappened = false;
  let lostUpdateHappened = false;
  let deadlockAborted = false;

  let guard = 0;
  while (guard++ < 40) {
    const txn = nextRunnableTxn();
    if (!txn) {
      // Check if deadlock cycle exists among blocked txns
      const cycle = findCycle(snapshotWaitsFor());
      if (cycle) {
        // Victim: youngest transaction (highest timestamp) in cycle
        let victim = cycle[0];
        for (const t of cycle) {
          if (txnTimestamps[t] > txnTimestamps[victim]) victim = t;
        }
        rollbackTxn(victim);
        blockedBy.delete(victim);
        deadlockAborted = true;
        emit({
          actor: victim,
          op: `abort(${victim})`,
          status: "aborted",
          note: `Deadlock cycle (${cycle.join(" -> ")})! Victim ${victim} (younger) aborts and releases locks.`
        });
        continue;
      }
      break;
    }

    const q = txnQueues.get(txn);
    const cur = txnCursors.get(txn);
    const op = q[cur];
    const label = opLabel(op);

    if (op.kind === "read") {
      if (level.readLock !== "none") {
        const res = acquireLock(txn, op.item, "S");
        if (!res.granted) {
          blockedBy.set(txn, res.blocker);
          emit({
            actor: txn,
            op: label,
            status: "blocked",
            note: `${txn} waits for S(${op.item}) because ${res.blocker} holds X(${op.item}).`
          });
          continue;
        }
      }

      const val = data[op.item];
      const writer = dirtyItems.get(op.item);
      if (writer && writer !== txn) dirtyReadHappened = true;
      if (txnReads[txn].length && txnReads[txn][0] !== val) nonRepeatableHappened = true;
      txnReads[txn].push(val);

      if (level.readLock === "short") {
        for (let i = locks.length - 1; i >= 0; i--) {
          if (locks[i].owner === txn && locks[i].item === op.item && locks[i].mode === "S") {
            locks.splice(i, 1);
          }
        }
      }

      txnCursors.set(txn, cur + 1);
      if (globalOrder[globalCursor] === txn) globalCursor++;
      emit({
        actor: txn,
        op: label,
        status: "ok",
        note:
          level.readLock === "none"
            ? `${txn} reads ${op.item} = ${val} with NO read lock.`
            : level.readLock === "short"
              ? `${txn} acquires S(${op.item}), reads ${val}, and immediately releases S.`
              : `${txn} acquires S(${op.item}) (held until commit) and reads ${val}.`
      });
      continue;
    }

    if (op.kind === "write") {
      const res = acquireLock(txn, op.item, "X");
      if (!res.granted) {
        blockedBy.set(txn, res.blocker);
        emit({
          actor: txn,
          op: label,
          status: "blocked",
          note: `${txn} waits for X(${op.item}) held/conflicted by ${res.blocker}.`
        });
        continue;
      }

      const oldVal = data[op.item];
      if (!undoLog.has(txn)) undoLog.set(txn, []);
      undoLog.get(txn).push({ type: "data", item: op.item, oldVal });

      if (!writesByTxn.has(op.item)) writesByTxn.set(op.item, new Set());
      const prevWriters = writesByTxn.get(op.item);
      if (prevWriters.size > 0 && !prevWriters.has(txn) && txnReads[txn]?.length) {
        lostUpdateHappened = true;
        lostUpdateVictim = [...prevWriters][0];
      }
      prevWriters.add(txn);

      data[op.item] = op.val;
      dirtyItems.set(op.item, txn);

      txnCursors.set(txn, cur + 1);
      if (globalOrder[globalCursor] === txn) globalCursor++;
      emit({
        actor: txn,
        op: label,
        status: "ok",
        note: `${txn} acquires X(${op.item}) and writes ${op.item} = ${op.val} (uncommitted).`
      });
      continue;
    }

    if (op.kind === "scanRange") {
      if (level.rangeLock === "end") {
        const res = acquireLock(txn, op.item, "RANGE");
        if (!res.granted) {
          blockedBy.set(txn, res.blocker);
          emit({
            actor: txn,
            op: label,
            status: "blocked",
            note: `${txn} waits for range lock on ${op.item}.`
          });
          continue;
        }
      }
      if (txnReads[txn].length && txnReads[txn][0] !== rangeCount) phantomHappened = true;
      txnReads[txn].push(rangeCount);

      txnCursors.set(txn, cur + 1);
      if (globalOrder[globalCursor] === txn) globalCursor++;
      emit({
        actor: txn,
        op: label,
        status: "ok",
        note:
          level.rangeLock === "end"
            ? `${txn} locks range (${op.item}) until commit and finds ${rangeCount} rows.`
            : `${txn} scans (${op.item}) with no range lock and finds ${rangeCount} rows.`
      });
      continue;
    }

    if (op.kind === "insertRange") {
      const res = acquireLock(txn, op.item, "RANGE_INSERT");
      if (!res.granted) {
        blockedBy.set(txn, res.blocker);
        emit({
          actor: txn,
          op: label,
          status: "blocked",
          note: `${txn} waits: ${res.blocker} holds a range lock on (${op.item}).`
        });
        continue;
      }
      if (!undoLog.has(txn)) undoLog.set(txn, []);
      undoLog.get(txn).push({ type: "range", item: op.item, oldVal: rangeCount });
      rangeCount += 1;

      txnCursors.set(txn, cur + 1);
      if (globalOrder[globalCursor] === txn) globalCursor++;
      emit({
        actor: txn,
        op: label,
        status: "ok",
        note: `${txn} inserts a matching row (${op.item}): count is now ${rangeCount}.`
      });
      continue;
    }

    if (op.kind === "commit") {
      for (const [item, writer] of dirtyItems.entries()) {
        if (writer === txn) dirtyItems.delete(item);
      }
      committed.add(txn);
      releaseLocks(txn);

      txnCursors.set(txn, cur + 1);
      if (globalOrder[globalCursor] === txn) globalCursor++;
      emit({
        actor: txn,
        op: label,
        status: "ok",
        note: `${txn} commits and releases its locks.`
      });
      continue;
    }

    if (op.kind === "abort") {
      rollbackTxn(txn);

      txnCursors.set(txn, cur + 1);
      if (globalOrder[globalCursor] === txn) globalCursor++;
      emit({
        actor: txn,
        op: label,
        status: "aborted",
        note: `${txn} aborts, rolls back its changes, and releases locks.`
      });
    }
  }

  let outcome = "prevented";
  if (deadlockAborted) {
    outcome = "deadlock";
  } else if (
    (scenarioId === "dirty-read" && dirtyReadHappened) ||
    (scenarioId === "non-repeatable-read" && nonRepeatableHappened) ||
    (scenarioId === "phantom-read" && phantomHappened) ||
    (scenarioId === "lost-update" && lostUpdateHappened)
  ) {
    outcome = "happens";
  }

  const summary =
    outcome === "deadlock"
      ? `Deadlock detected: ${[...aborted].join(", ")} aborted so the survivor's update held.`
      : outcome === "happens"
        ? `${scenario.label} happened under ${level.label}.${lostUpdateVictim ? ` ${lostUpdateVictim}'s update was overwritten.` : ""}`
        : `${scenario.label} prevented under ${level.label}.`;

  return {
    frames,
    outcome, // "happens" | "prevented" | "deadlock"
    summary,
    level,
    scenario
  };
}

export const TWO_PL_MODES = {
  NO_2PL: { id: "NO_2PL", label: "No 2PL" },
  BASIC_2PL: { id: "BASIC_2PL", label: "Basic 2PL" },
  STRICT_2PL: { id: "STRICT_2PL", label: "Strict 2PL" },
  RIGOROUS_2PL: { id: "RIGOROUS_2PL", label: "Rigorous 2PL" }
};

export const DEADLOCK_POLICIES = {
  DETECTION: { id: "DETECTION", label: "Detection (abort youngest)" },
  WAIT_DIE: { id: "WAIT_DIE", label: "Wait-die" },
  WOUND_WAIT: { id: "WOUND_WAIT", label: "Wound-wait" }
};

export const LOCK_MANAGER_SCENARIOS = {
  "why-two-phases": {
    id: "why-two-phases",
    label: "Why two phases?",
    initialData: { A: 100, B: 100 },
    timestamps: { T1: 1, T2: 2 },
    // Early unlock before locking B (breaks total -> 150 under No 2PL, rejected under 2PL)
    earlyUnlockOps: [
      { txn: "T1", kind: "lock", mode: "X", item: "A" },
      { txn: "T1", kind: "write", item: "A", val: 50 },
      { txn: "T1", kind: "unlock", item: "A" },
      { txn: "T2", kind: "lock", mode: "S", item: "A" },
      { txn: "T2", kind: "read", item: "A" },
      { txn: "T2", kind: "lock", mode: "S", item: "B" },
      { txn: "T2", kind: "read", item: "B" },
      { txn: "T2", kind: "unlock", item: "A" },
      { txn: "T2", kind: "unlock", item: "B" },
      { txn: "T2", kind: "commit" },
      { txn: "T1", kind: "lock", mode: "X", item: "B" },
      { txn: "T1", kind: "write", item: "B", val: 150 },
      { txn: "T1", kind: "unlock", item: "B" },
      { txn: "T1", kind: "commit" }
    ],
    // Valid 2PL order: acquire X(B) BEFORE unlocking A, so T2 reads 50 + 150 = 200
    twoPlOps: [
      { txn: "T1", kind: "lock", mode: "X", item: "A" },
      { txn: "T1", kind: "write", item: "A", val: 50 },
      { txn: "T1", kind: "lock", mode: "X", item: "B" },
      { txn: "T1", kind: "unlock", item: "A" },
      { txn: "T2", kind: "lock", mode: "S", item: "A" },
      { txn: "T2", kind: "read", item: "A" },
      { txn: "T2", kind: "lock", mode: "S", item: "B" },
      { txn: "T1", kind: "write", item: "B", val: 150 },
      { txn: "T1", kind: "unlock", item: "B" },
      { txn: "T1", kind: "commit" },
      { txn: "T2", kind: "read", item: "B" },
      { txn: "T2", kind: "unlock", item: "A" },
      { txn: "T2", kind: "unlock", item: "B" },
      { txn: "T2", kind: "commit" }
    ]
  },
  "cascading-abort": {
    id: "cascading-abort",
    label: "Unlock before abort",
    initialData: { A: 100 },
    timestamps: { T1: 1, T2: 2 },
    ops: [
      { txn: "T1", kind: "lock", mode: "X", item: "A" },
      { txn: "T1", kind: "write", item: "A", val: 200 },
      { txn: "T1", kind: "unlock", item: "A" },
      { txn: "T2", kind: "lock", mode: "S", item: "A" },
      { txn: "T2", kind: "read", item: "A" },
      { txn: "T1", kind: "abort" },
      { txn: "T2", kind: "commit" }
    ]
  },
  deadlock: {
    id: "deadlock",
    label: "Deadlock: X1(A) X2(B) X1(B) X2(A)",
    initialData: { A: 100, B: 100 },
    timestamps: { T1: 1, T2: 2 },
    ops: [
      { txn: "T1", kind: "lock", mode: "X", item: "A" },
      { txn: "T2", kind: "lock", mode: "X", item: "B" },
      { txn: "T1", kind: "lock", mode: "X", item: "B" },
      { txn: "T2", kind: "lock", mode: "X", item: "A" },
      { txn: "T1", kind: "write", item: "A", val: 110 },
      { txn: "T1", kind: "write", item: "B", val: 90 },
      { txn: "T1", kind: "commit" },
      { txn: "T2", kind: "write", item: "B", val: 200 },
      { txn: "T2", kind: "write", item: "A", val: 50 },
      { txn: "T2", kind: "commit" }
    ]
  }
};

function lmOpLabel(op) {
  if (op.kind === "lock") return `${op.mode}(${op.item})`;
  if (op.kind === "unlock") return `unlock(${op.item})`;
  if (op.kind === "read") return `read(${op.item})`;
  if (op.kind === "write") return `write(${op.item} = ${op.val})`;
  if (op.kind === "commit") return `commit(${op.txn})`;
  if (op.kind === "abort") return `abort(${op.txn})`;
  return op.kind;
}

/**
 * Pure trace engine for Lab 4 (Lock manager: No 2PL, Basic 2PL, Strict 2PL, Rigorous 2PL,
 * cascading aborts, Detection, Wait-die, and Wound-wait).
 */
export function runLockManagerTrace({
  scenarioId = "why-two-phases",
  twoPlMode = "NO_2PL",
  deadlockPolicy = "DETECTION",
  validTwoPlOrder = false,
  customOps = null,
  initialData = null,
  timestamps = null
} = {}) {
  const scenario = LOCK_MANAGER_SCENARIOS[scenarioId];
  const modeCfg = TWO_PL_MODES[twoPlMode];
  const dlCfg = DEADLOCK_POLICIES[deadlockPolicy];
  if (!modeCfg || !dlCfg || (!scenario && !customOps)) {
    throw new Error(`Invalid lock manager config: ${scenarioId}, ${twoPlMode}, ${deadlockPolicy}`);
  }

  const ops = customOps
    ? customOps.map((o) => ({ ...o }))
    : scenarioId === "why-two-phases"
      ? (validTwoPlOrder ? scenario.twoPlOps : scenario.earlyUnlockOps).map((o) => ({ ...o }))
      : scenario.ops.map((o) => ({ ...o }));

  const data = { ...(initialData || scenario?.initialData || { A: 100, B: 100 }) };
  const txnTs = { ...(timestamps || scenario?.timestamps || { T1: 1, T2: 2 }) };
  const txnsPresent = [...new Set(ops.map((o) => o.txn))];

  const locks = []; // { item, mode: 'S'|'X', owner }
  const shrinking = new Set(); // txns that have released at least one lock
  const blockedBy = new Map(); // txn -> blockerTxn
  const aborted = new Set();
  const committed = new Set();
  const restartQueue = []; // txns that died/wounded and will restart keeping original timestamp
  const restartedCount = {};
  const undoLog = new Map();
  const dirtyItems = new Map(); // item -> writerTxn (while uncommitted)
  const readFrom = new Map(); // readerTxn -> Set<writerTxn>
  const txnReads = new Map(); // txn -> { item: val }

  const txnQueues = new Map(txnsPresent.map((t) => [t, ops.filter((o) => o.txn === t)]));
  const txnCursors = new Map(txnsPresent.map((t) => [t, 0]));
  const globalOrder = ops.map((o) => o.txn);
  let globalCursor = 0;

  const frames = [];
  let step = 0;
  let rejectedReason = null;
  let victimPolicyNote = deadlockPolicy === "DETECTION" ? "Victim policy: abort youngest transaction." : null;
  let cascadingAborts = [];
  let deadlockEvents = [];

  function emit({ actor, op, status, note }) {
    const readsObj = {};
    for (const [t, map] of txnReads.entries()) readsObj[t] = { ...map };
    frames.push({
      step: step++,
      actor,
      op,
      status,
      data: { ...data },
      locks: locks.map((l) => ({ ...l })),
      waitsFor: [...blockedBy.entries()],
      aborted: [...aborted],
      committed: [...committed],
      shrinking: [...shrinking],
      timestamps: { ...txnTs },
      reads: readsObj,
      note
    });
  }

  function releaseTxnLocks(txn, { onlyUnheld = false } = {}) {
    for (let i = locks.length - 1; i >= 0; i--) {
      if (locks[i].owner !== txn) continue;
      if (onlyUnheld) {
        if (twoPlMode === "RIGOROUS_2PL") continue;
        if (twoPlMode === "STRICT_2PL" && locks[i].mode === "X") continue;
      }
      locks.splice(i, 1);
      shrinking.add(txn);
    }
    for (const [w, h] of blockedBy.entries()) {
      if (!locks.some((l) => l.owner === h)) blockedBy.delete(w);
    }
  }

  function rollbackTxn(txn, reasonNote) {
    const entries = undoLog.get(txn) || [];
    for (let i = entries.length - 1; i >= 0; i--) {
      data[entries[i].item] = entries[i].oldVal;
    }
    undoLog.set(txn, []);
    for (const [item, writer] of dirtyItems.entries()) {
      if (writer === txn) dirtyItems.delete(item);
    }
    aborted.add(txn);
    blockedBy.delete(txn);
    // Release ALL locks on abort
    for (let i = locks.length - 1; i >= 0; i--) {
      if (locks[i].owner === txn) locks.splice(i, 1);
    }
    for (const [w, h] of blockedBy.entries()) {
      if (h === txn) blockedBy.delete(w);
    }
    emit({
      actor: txn,
      op: `abort(${txn})`,
      status: "aborted",
      note: reasonNote
    });

    // Check cascading aborts: any txn that read dirty data from this aborted txn must abort!
    for (const [reader, writers] of readFrom.entries()) {
      if (writers.has(txn) && !aborted.has(reader) && !committed.has(reader)) {
        cascadingAborts.push(reader);
        rollbackTxn(reader, `Cascading abort: ${reader} read uncommitted data from ${txn}, so ${reader} must abort too.`);
      }
    }
  }

  function findConflictHolders(txn, item, mode) {
    const holders = [];
    for (const l of locks) {
      if (l.item !== item || l.owner === txn) continue;
      if (mode === "S" && l.mode === "X") holders.push(l.owner);
      else if (mode === "X" && (l.mode === "S" || l.mode === "X")) holders.push(l.owner);
    }
    return [...new Set(holders)];
  }

  function nextRunnable() {
    while (globalCursor < globalOrder.length) {
      const t = globalOrder[globalCursor];
      const cur = txnCursors.get(t);
      const q = txnQueues.get(t);
      if (aborted.has(t) || committed.has(t) || cur >= q.length) {
        globalCursor++;
        continue;
      }
      if (!blockedBy.has(t)) return t;
      break;
    }
    for (const t of txnsPresent) {
      if (aborted.has(t) || committed.has(t) || blockedBy.has(t)) continue;
      if (txnCursors.get(t) < txnQueues.get(t).length) return t;
    }
    return null;
  }

  emit({
    actor: "SYS",
    op: "init",
    status: "ok",
    note: `${scenario?.label || "Custom lock schedule"} · ${modeCfg.label} · ${dlCfg.label}.`
  });

  let guard = 0;
  while (guard++ < 60) {
    const txn = nextRunnable();
    if (!txn) {
      // Deadlock detection if blocked txns form a cycle
      const cycle = findCycle([...blockedBy.entries()]);
      if (cycle) {
        let victim = cycle[0];
        for (const t of cycle) {
          if (txnTs[t] > txnTs[victim]) victim = t;
        }
        deadlockEvents.push({ policy: "DETECTION", victim, cycle });
        rollbackTxn(
          victim,
          `Deadlock cycle (${cycle.join(" -> ")})! Victim policy (abort youngest): ${victim} (ts=${txnTs[victim]}) aborts.`
        );
        continue;
      }
      // Run any restarted transactions keeping their original timestamp!
      if (restartQueue.length > 0) {
        const restartTxn = restartQueue.shift();
        aborted.delete(restartTxn);
        shrinking.delete(restartTxn);
        txnCursors.set(restartTxn, 0);
        txnReads.set(restartTxn, {});
        readFrom.delete(restartTxn);
        emit({
          actor: restartTxn,
          op: `restart(${restartTxn})`,
          status: "ok",
          note: `${restartTxn} restarts keeping its original timestamp (ts=${txnTs[restartTxn]}).`
        });
        continue;
      }
      break;
    }

    const q = txnQueues.get(txn);
    const cur = txnCursors.get(txn);
    const op = q[cur];
    const label = lmOpLabel(op);

    if (op.kind === "lock") {
      // 2PL rule: cannot request a new lock after releasing any lock (shrinking phase)
      if (twoPlMode !== "NO_2PL" && shrinking.has(txn)) {
        const existing = locks.find((l) => l.owner === txn && l.item === op.item && l.mode === op.mode);
        if (!existing) {
          rejectedReason = `2PL violation (${modeCfg.label}): ${txn} requested ${op.mode}(${op.item}) after already unlocking in the shrinking phase.`;
          emit({
            actor: txn,
            op: label,
            status: "rejected",
            note: rejectedReason
          });
          aborted.add(txn);
          // Halt trace cleanly on 2PL violation
          break;
        }
      }

      const conflicts = findConflictHolders(txn, op.item, op.mode);
      if (conflicts.length > 0) {
        const holder = conflicts[0];

        if (deadlockPolicy === "WAIT_DIE") {
          if (txnTs[txn] < txnTs[holder]) {
            // Older waits
            blockedBy.set(txn, holder);
            emit({
              actor: txn,
              op: label,
              status: "blocked",
              note: `Wait-die: ${txn} (older, ts=${txnTs[txn]}) requests ${op.item} held by ${holder} (ts=${txnTs[holder]}) -> ${txn} waits.`
            });
            continue;
          } else {
            // Younger dies
            deadlockEvents.push({ policy: "WAIT_DIE", victim: txn, blocker: holder });
            restartedCount[txn] = (restartedCount[txn] || 0) + 1;
            rollbackTxn(
              txn,
              `Wait-die: ${txn} (younger, ts=${txnTs[txn]}) requested ${op.item} held by ${holder} (older, ts=${txnTs[holder]}) -> ${txn} dies and restarts with ts=${txnTs[txn]}.`
            );
            restartQueue.push(txn);
            continue;
          }
        }

        if (deadlockPolicy === "WOUND_WAIT") {
          if (txnTs[txn] < txnTs[holder]) {
            // Older wounds younger immediately
            deadlockEvents.push({ policy: "WOUND_WAIT", victim: holder, wounder: txn });
            restartedCount[holder] = (restartedCount[holder] || 0) + 1;
            rollbackTxn(
              holder,
              `Wound-wait: ${txn} (older, ts=${txnTs[txn]}) requested ${op.item} held by ${holder} (younger, ts=${txnTs[holder]}) -> ${holder} is wounded (aborts) and restarts with ts=${txnTs[holder]}.`
            );
            restartQueue.push(holder);
            // Fall through and acquire lock immediately!
          } else {
            // Younger waits
            blockedBy.set(txn, holder);
            emit({
              actor: txn,
              op: label,
              status: "blocked",
              note: `Wound-wait: ${txn} (younger, ts=${txnTs[txn]}) waits for ${holder} (older, ts=${txnTs[holder]}).`
            });
            continue;
          }
        } else {
          // DETECTION policy: wait
          blockedBy.set(txn, holder);
          emit({
            actor: txn,
            op: label,
            status: "blocked",
            note: `${txn} waits for ${op.mode}(${op.item}) held by ${holder}.`
          });
          continue;
        }
      }

      const existing = locks.find((l) => l.owner === txn && l.item === op.item);
      if (existing) {
        if (existing.mode === "S" && op.mode === "X") existing.mode = "X";
      } else {
        locks.push({ item: op.item, mode: op.mode, owner: txn });
      }
      txnCursors.set(txn, cur + 1);
      if (globalOrder[globalCursor] === txn) globalCursor++;
      emit({
        actor: txn,
        op: label,
        status: "ok",
        note: `${txn} acquires ${op.mode}(${op.item}).`
      });
      continue;
    }

    if (op.kind === "unlock") {
      const held = locks.find((l) => l.owner === txn && l.item === op.item);
      if (!held) {
        txnCursors.set(txn, cur + 1);
        if (globalOrder[globalCursor] === txn) globalCursor++;
        continue;
      }
      if (twoPlMode === "RIGOROUS_2PL") {
        // Hold S & X until commit; the lock was not released so the growing phase continues
        txnCursors.set(txn, cur + 1);
        if (globalOrder[globalCursor] === txn) globalCursor++;
        emit({
          actor: txn,
          op: `hold(${op.item})`,
          status: "ok",
          note: `Rigorous 2PL holds ${held.mode}(${op.item}) until ${txn} commits or aborts.`
        });
        continue;
      }
      if (twoPlMode === "STRICT_2PL" && held.mode === "X") {
        // Hold X until commit; the lock was not released so X locks requested later remain valid
        txnCursors.set(txn, cur + 1);
        if (globalOrder[globalCursor] === txn) globalCursor++;
        emit({
          actor: txn,
          op: `hold(${op.item})`,
          status: "ok",
          note: `Strict 2PL holds X(${op.item}) until ${txn} commits or aborts (preventing dirty reads).`
        });
        continue;
      }
      for (let i = locks.length - 1; i >= 0; i--) {
        if (locks[i].owner === txn && locks[i].item === op.item) locks.splice(i, 1);
      }
      shrinking.add(txn);
      for (const [w, h] of blockedBy.entries()) {
        if (h === txn && !findConflictHolders(w, op.item, "X").includes(txn)) {
          blockedBy.delete(w);
        }
      }
      txnCursors.set(txn, cur + 1);
      if (globalOrder[globalCursor] === txn) globalCursor++;
      emit({
        actor: txn,
        op: label,
        status: "ok",
        note: `${txn} unlocks ${op.item} (now in shrinking phase).`
      });
      continue;
    }

    if (op.kind === "read") {
      const val = data[op.item];
      if (!txnReads.has(txn)) txnReads.set(txn, {});
      txnReads.get(txn)[op.item] = val;
      const writer = dirtyItems.get(op.item);
      if (writer && writer !== txn) {
        if (!readFrom.has(txn)) readFrom.set(txn, new Set());
        readFrom.get(txn).add(writer);
      }
      txnCursors.set(txn, cur + 1);
      if (globalOrder[globalCursor] === txn) globalCursor++;
      emit({
        actor: txn,
        op: label,
        status: "ok",
        note: `${txn} reads ${op.item} = ${val}${writer && writer !== txn ? ` (uncommitted from ${writer}!)` : "."}`
      });
      continue;
    }

    if (op.kind === "write") {
      const oldVal = data[op.item];
      if (!undoLog.has(txn)) undoLog.set(txn, []);
      undoLog.get(txn).push({ item: op.item, oldVal });
      data[op.item] = op.val;
      dirtyItems.set(op.item, txn);
      txnCursors.set(txn, cur + 1);
      if (globalOrder[globalCursor] === txn) globalCursor++;
      emit({
        actor: txn,
        op: label,
        status: "ok",
        note: `${txn} writes ${op.item} = ${op.val}.`
      });
      continue;
    }

    if (op.kind === "abort") {
      txnCursors.set(txn, cur + 1);
      if (globalOrder[globalCursor] === txn) globalCursor++;
      rollbackTxn(txn, `${txn} aborts, restores old values, and releases locks.`);
      continue;
    }

    if (op.kind === "commit") {
      if (aborted.has(txn)) {
        txnCursors.set(txn, cur + 1);
        if (globalOrder[globalCursor] === txn) globalCursor++;
        continue;
      }
      for (const [item, writer] of dirtyItems.entries()) {
        if (writer === txn) dirtyItems.delete(item);
      }
      committed.add(txn);
      releaseTxnLocks(txn, { onlyUnheld: false });
      txnCursors.set(txn, cur + 1);
      if (globalOrder[globalCursor] === txn) globalCursor++;
      emit({
        actor: txn,
        op: label,
        status: "ok",
        note: `${txn} commits and releases all remaining locks.`
      });
    }
  }

  return {
    frames,
    rejectedReason,
    victimPolicyNote,
    cascadingAborts,
    deadlockEvents,
    timestamps: { ...txnTs },
    aborted: [...aborted],
    committed: [...committed]
  };
}

