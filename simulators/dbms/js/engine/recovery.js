/**
 * Pure simulation engine for Lab 5: Crash and recover (WAL, Steal / No-Force, Checkpoints, Undo/Redo).
 * Note: This is a simplified undo-then-redo recovery algorithm that depends on strict schedules
 * (no two uncommitted transactions may write the same item). It is NOT ARIES.
 */

function clonePages(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = typeof v === "object" && v !== null ? { ...v } : v;
  }
  return out;
}

function cloneLog(arr) {
  return arr.map((rec) => ({
    ...rec,
    activeTxns: rec.activeTxns ? [...rec.activeTxns] : undefined
  }));
}

export function formatLogRecord(rec) {
  if (!rec) return "";
  if (rec.type === "start") return `<${rec.txn}, start>`;
  if (rec.type === "write") return `<${rec.txn}, ${rec.item}, ${rec.oldVal}, ${rec.newVal}>`;
  if (rec.type === "commit") return `<${rec.txn}, commit>`;
  if (rec.type === "abort") return `<${rec.txn}, abort>`;
  if (rec.type === "checkpoint") {
    const list = rec.activeTxns && rec.activeTxns.length ? rec.activeTxns.join(", ") : "none";
    return `<checkpoint [${list}]>`;
  }
  return String(rec.type || "");
}

function makeFrame({
  step,
  actor,
  op,
  status = "ok",
  wal,
  crashed,
  bufferPool,
  logBuffer,
  diskLog,
  diskPages,
  phase = "normal",
  activeLogIndex = null,
  activeTxns = [],
  committedTxns = [],
  abortedTxns = [],
  note
}) {
  return {
    step,
    actor,
    op,
    status,
    wal,
    crashed,
    phase,
    activeLogIndex,
    bufferPool: clonePages(bufferPool),
    logBuffer: cloneLog(logBuffer),
    diskLog: cloneLog(diskLog),
    diskPages: { ...diskPages },
    activeTxns: [...activeTxns],
    committedTxns: [...committedTxns],
    abortedTxns: [...abortedTxns],
    note
  };
}

/**
 * Runs a sequence of recovery actions from clean initial state and returns an immutable array of frames.
 *
 * Supported action objects:
 * - { type: "write", txn: "T1", item: "A", value: 150 }
 * - { type: "flushLog" }
 * - { type: "flushPage", item: "B" }
 * - { type: "commit", txn: "T1" }
 * - { type: "checkpoint" }
 * - { type: "crash" }
 * - { type: "recover" }
 */
export function runRecoveryTrace({
  initialDisk = { A: 100, B: 200 },
  wal = true,
  actions = []
} = {}) {
  const frames = [];
  let step = 0;
  let lsn = 1;

  let diskPages = { ...initialDisk };
  let bufferPool = {};
  for (const [k, v] of Object.entries(initialDisk)) {
    bufferPool[k] = { value: v, dirty: false };
  }
  let logBuffer = [];
  let diskLog = [];

  const started = new Set();
  const committed = new Set();
  const aborted = new Set();
  // Strict schedule tracking: item -> active uncommitted writer txn
  const itemWriters = new Map();
  let crashed = false;

  const getActiveTxns = () =>
    Array.from(started).filter((t) => !committed.has(t) && !aborted.has(t));

  const appendLog = (rec) => {
    const full = { lsn: lsn++, ...rec };
    full.text = formatLogRecord(full);
    logBuffer.push(full);
    return full;
  };

  const flushLogBufferToDisk = () => {
    if (logBuffer.length === 0) return 0;
    const count = logBuffer.length;
    diskLog = diskLog.concat(logBuffer);
    logBuffer = [];
    return count;
  };

  const releaseWriterLocksFor = (txn) => {
    for (const [item, owner] of itemWriters.entries()) {
      if (owner === txn) itemWriters.delete(item);
    }
  };

  frames.push(
    makeFrame({
      step: step++,
      actor: "DBMS",
      op: "init",
      status: "ok",
      wal,
      crashed,
      bufferPool,
      logBuffer,
      diskLog,
      diskPages,
      activeTxns: getActiveTxns(),
      committedTxns: Array.from(committed),
      abortedTxns: Array.from(aborted),
      note: `Initial state: Disk has ${Object.entries(diskPages).map(([k, v]) => `${k}=${v}`).join(", ")}. WAL is ${wal ? "ON" : "OFF"}.`
    })
  );

  for (const action of actions) {
    if (!action || !action.type) continue;

    if (action.type === "write") {
      const { txn, item, value } = action;
      if (crashed) {
        frames.push(
          makeFrame({
            step: step++,
            actor: txn,
            op: `write(${item}=${value})`,
            status: "rejected",
            wal,
            crashed,
            bufferPool,
            logBuffer,
            diskLog,
            diskPages,
            activeTxns: getActiveTxns(),
            committedTxns: Array.from(committed),
            abortedTxns: Array.from(aborted),
            note: "System has crashed. Run Recover before executing new writes."
          })
        );
        continue;
      }

      if (committed.has(txn) || aborted.has(txn)) {
        frames.push(
          makeFrame({
            step: step++,
            actor: txn,
            op: `write(${item}=${value})`,
            status: "rejected",
            wal,
            crashed,
            bufferPool,
            logBuffer,
            diskLog,
            diskPages,
            activeTxns: getActiveTxns(),
            committedTxns: Array.from(committed),
            abortedTxns: Array.from(aborted),
            note: `${txn} already finished (${committed.has(txn) ? "committed" : "aborted"}). Pick another transaction.`
          })
        );
        continue;
      }

      const currentWriter = itemWriters.get(item);
      if (currentWriter && currentWriter !== txn) {
        frames.push(
          makeFrame({
            step: step++,
            actor: txn,
            op: `write(${item}=${value})`,
            status: "rejected",
            wal,
            crashed,
            bufferPool,
            logBuffer,
            diskLog,
            diskPages,
            activeTxns: getActiveTxns(),
            committedTxns: Array.from(committed),
            abortedTxns: Array.from(aborted),
            note: `Rejected (strict schedule rule): ${currentWriter} has an uncommitted write on ${item}. Two uncommitted transactions cannot write the same item.`
          })
        );
        continue;
      }

      if (!started.has(txn)) {
        started.add(txn);
        appendLog({ type: "start", txn });
      }

      if (!bufferPool[item]) {
        bufferPool[item] = { value: diskPages[item] ?? 0, dirty: false };
      }

      const oldVal = bufferPool[item].value;
      const newVal = Number(value);
      bufferPool[item] = { value: newVal, dirty: true };
      itemWriters.set(item, txn);
      const rec = appendLog({ type: "write", txn, item, oldVal, newVal });

      frames.push(
        makeFrame({
          step: step++,
          actor: txn,
          op: `write(${item}=${newVal})`,
          status: "ok",
          wal,
          crashed,
          bufferPool,
          logBuffer,
          diskLog,
          diskPages,
          activeTxns: getActiveTxns(),
          committedTxns: Array.from(committed),
          abortedTxns: Array.from(aborted),
          note: `${txn} updated ${item} from ${oldVal} to ${newVal} in the buffer pool (dirty page) and appended ${rec.text} to the log buffer.`
        })
      );
      continue;
    }

    if (action.type === "flushLog") {
      if (crashed) continue;
      const flushed = flushLogBufferToDisk();
      frames.push(
        makeFrame({
          step: step++,
          actor: "LOG",
          op: "flush_log",
          status: "ok",
          wal,
          crashed,
          bufferPool,
          logBuffer,
          diskLog,
          diskPages,
          activeTxns: getActiveTxns(),
          committedTxns: Array.from(committed),
          abortedTxns: Array.from(aborted),
          note:
            flushed > 0
              ? `Flushed ${flushed} log record${flushed === 1 ? "" : "s"} from log buffer to disk log.`
              : "Log buffer is already empty; nothing to flush."
        })
      );
      continue;
    }

    if (action.type === "flushPage") {
      if (crashed) continue;
      const item = action.item;
      const page = bufferPool[item];
      if (!page) continue;

      let flushedLogs = 0;
      if (wal && logBuffer.length > 0) {
        flushedLogs = flushLogBufferToDisk();
      }
      diskPages[item] = page.value;
      bufferPool[item] = { value: page.value, dirty: false };

      const walMsg = wal
        ? flushedLogs > 0
          ? `WAL flushed ${flushedLogs} log record(s) to disk first, then flushed`
          : "WAL satisfied (logs already on disk); flushed"
        : logBuffer.length > 0
          ? "WAL is OFF — flushed page directly to disk while its log records stay in memory!"
          : "WAL is OFF; flushed";

      frames.push(
        makeFrame({
          step: step++,
          actor: "BUF",
          op: `flush_page(${item})`,
          status: !wal && logBuffer.length > 0 ? "blocked" : "ok",
          wal,
          crashed,
          bufferPool,
          logBuffer,
          diskLog,
          diskPages,
          activeTxns: getActiveTxns(),
          committedTxns: Array.from(committed),
          abortedTxns: Array.from(aborted),
          note: `${walMsg} dirty page ${item}=${page.value} (steal) to disk.`
        })
      );
      continue;
    }

    if (action.type === "commit") {
      const txn = action.txn;
      if (crashed) continue;
      if (!started.has(txn) || committed.has(txn) || aborted.has(txn)) {
        frames.push(
          makeFrame({
            step: step++,
            actor: txn,
            op: `commit(${txn})`,
            status: "rejected",
            wal,
            crashed,
            bufferPool,
            logBuffer,
            diskLog,
            diskPages,
            activeTxns: getActiveTxns(),
            committedTxns: Array.from(committed),
            abortedTxns: Array.from(aborted),
            note: `${txn} has no active uncommitted work to commit.`
          })
        );
        continue;
      }

      appendLog({ type: "commit", txn });
      let flushed = 0;
      if (wal) {
        flushed = flushLogBufferToDisk();
      }
      committed.add(txn);
      releaseWriterLocksFor(txn);

      frames.push(
        makeFrame({
          step: step++,
          actor: txn,
          op: `commit(${txn})`,
          status: "ok",
          wal,
          crashed,
          bufferPool,
          logBuffer,
          diskLog,
          diskPages,
          activeTxns: getActiveTxns(),
          committedTxns: Array.from(committed),
          abortedTxns: Array.from(aborted),
          note: wal
            ? `${txn} committed: flushed ${flushed} log record(s) including <${txn}, commit> to disk (no-force: dirty pages stay in RAM).`
            : `${txn} appended <${txn}, commit> to memory log buffer, but WAL is OFF so it was not forced to disk.`
        })
      );
      continue;
    }

    if (action.type === "checkpoint") {
      if (crashed) continue;
      const activeAtCkpt = getActiveTxns();
      flushLogBufferToDisk();
      for (const [item, page] of Object.entries(bufferPool)) {
        if (page.dirty) {
          diskPages[item] = page.value;
          bufferPool[item] = { value: page.value, dirty: false };
        }
      }
      const ckptRec = {
        lsn: lsn++,
        type: "checkpoint",
        txn: "CKPT",
        activeTxns: activeAtCkpt
      };
      ckptRec.text = formatLogRecord(ckptRec);
      diskLog.push(ckptRec);

      frames.push(
        makeFrame({
          step: step++,
          actor: "CKPT",
          op: "checkpoint",
          status: "ok",
          wal,
          crashed,
          bufferPool,
          logBuffer,
          diskLog,
          diskPages,
          activeTxns: activeAtCkpt,
          committedTxns: Array.from(committed),
          abortedTxns: Array.from(aborted),
          note: `Checkpoint wrote ${ckptRec.text} after flushing the log and all dirty pages to disk. Redo can start here; undo may still scan earlier.`
        })
      );
      continue;
    }

    if (action.type === "crash") {
      crashed = true;
      logBuffer = [];
      for (const item of Object.keys(diskPages)) {
        bufferPool[item] = { value: diskPages[item], dirty: false };
      }

      frames.push(
        makeFrame({
          step: step++,
          actor: "CRASH",
          op: "power_loss",
          status: "aborted",
          wal,
          crashed,
          bufferPool,
          logBuffer,
          diskLog,
          diskPages,
          phase: "crashed",
          activeTxns: getActiveTxns(),
          committedTxns: Array.from(committed),
          abortedTxns: Array.from(aborted),
          note: `Power cut! Buffer pool and log buffer wiped. Disk currently holds ${Object.entries(diskPages).map(([k, v]) => `${k}=${v}`).join(", ")}.`
        })
      );
      continue;
    }

    if (action.type === "recover") {
      // Determine committed vs aborted solely from stable diskLog
      const diskCommitted = new Set();
      const diskAborted = new Set();
      const diskSeenTxns = new Set();
      let lastCheckpointIdx = -1;

      diskLog.forEach((rec, idx) => {
        if (rec.type === "checkpoint") {
          lastCheckpointIdx = idx;
          if (rec.activeTxns) {
            rec.activeTxns.forEach((t) => diskSeenTxns.add(t));
          }
        } else if (rec.txn && rec.txn !== "CKPT") {
          diskSeenTxns.add(rec.txn);
          if (rec.type === "commit") diskCommitted.add(rec.txn);
          if (rec.type === "abort") diskAborted.add(rec.txn);
        }
      });

      const undoTxns = Array.from(diskSeenTxns).filter(
        (t) => !diskCommitted.has(t) && !diskAborted.has(t)
      );

      frames.push(
        makeFrame({
          step: step++,
          actor: "RECOV",
          op: "recover_start",
          status: "ok",
          wal,
          crashed: true,
          bufferPool,
          logBuffer,
          diskLog,
          diskPages,
          phase: "undo",
          activeTxns: undoTxns,
          committedTxns: Array.from(diskCommitted),
          abortedTxns: Array.from(diskAborted),
          note:
            diskLog.length === 0
              ? "Recovery scanning disk log: log is empty! Nothing can be undone or redone."
              : `Recovery starts (simple undo-then-redo, NOT ARIES). Committed in disk log: ${Array.from(diskCommitted).join(", ") || "none"}. Uncommitted to undo: ${undoTxns.join(", ") || "none"}.`
        })
      );

      // Phase 1: UNDO backwards across entire diskLog for uncommitted txns
      for (let i = diskLog.length - 1; i >= 0; i--) {
        const rec = diskLog[i];
        if (rec.type === "write" && undoTxns.includes(rec.txn)) {
          diskPages[rec.item] = rec.oldVal;
          bufferPool[rec.item] = { value: rec.oldVal, dirty: false };
          frames.push(
            makeFrame({
              step: step++,
              actor: "UNDO",
              op: `undo(${rec.item}=${rec.oldVal})`,
              status: "ok",
              wal,
              crashed: true,
              bufferPool,
              logBuffer,
              diskLog,
              diskPages,
              phase: "undo",
              activeLogIndex: i,
              activeTxns: undoTxns,
              committedTxns: Array.from(diskCommitted),
              abortedTxns: Array.from(diskAborted),
              note: `UNDO ${rec.text}: restored ${rec.item} on disk from ${rec.newVal} back to ${rec.oldVal}.${lastCheckpointIdx >= 0 && i < lastCheckpointIdx ? " (Scanned before the checkpoint!)" : ""}`
            })
          );
        } else if (rec.type === "checkpoint" && undoTxns.length > 0) {
          frames.push(
            makeFrame({
              step: step++,
              actor: "UNDO",
              op: "scan_past_ckpt",
              status: "ok",
              wal,
              crashed: true,
              bufferPool,
              logBuffer,
              diskLog,
              diskPages,
              phase: "undo",
              activeLogIndex: i,
              activeTxns: undoTxns,
              committedTxns: Array.from(diskCommitted),
              abortedTxns: Array.from(diskAborted),
              note: `UNDO passed ${rec.text}: continuing backwards because uncommitted transaction(s) (${undoTxns.join(", ")}) may have writes before the checkpoint.`
            })
          );
        }
      }

      // Append abort markers for undone txns
      for (const txn of undoTxns) {
        const abortRec = { lsn: lsn++, type: "abort", txn };
        abortRec.text = formatLogRecord(abortRec);
        diskLog.push(abortRec);
        diskAborted.add(txn);
      }

      // Phase 2: REDO forwards starting after last checkpoint (or index 0 if none)
      const redoStart = lastCheckpointIdx >= 0 ? lastCheckpointIdx + 1 : 0;
      if (lastCheckpointIdx >= 0) {
        frames.push(
          makeFrame({
            step: step++,
            actor: "REDO",
            op: "redo_from_ckpt",
            status: "ok",
            wal,
            crashed: true,
            bufferPool,
            logBuffer,
            diskLog,
            diskPages,
            phase: "redo",
            activeLogIndex: lastCheckpointIdx,
            activeTxns: [],
            committedTxns: Array.from(diskCommitted),
            abortedTxns: Array.from(diskAborted),
            note: `REDO starts from ${diskLog[lastCheckpointIdx].text} (dirty pages up to checkpoint were already flushed).`
          })
        );
      }

      for (let i = redoStart; i < diskLog.length; i++) {
        const rec = diskLog[i];
        if (rec.type === "write" && diskCommitted.has(rec.txn)) {
          diskPages[rec.item] = rec.newVal;
          bufferPool[rec.item] = { value: rec.newVal, dirty: false };
          frames.push(
            makeFrame({
              step: step++,
              actor: "REDO",
              op: `redo(${rec.item}=${rec.newVal})`,
              status: "ok",
              wal,
              crashed: true,
              bufferPool,
              logBuffer,
              diskLog,
              diskPages,
              phase: "redo",
              activeLogIndex: i,
              activeTxns: [],
              committedTxns: Array.from(diskCommitted),
              abortedTxns: Array.from(diskAborted),
              note: `REDO ${rec.text}: applied committed value ${rec.item}=${rec.newVal} to disk.`
            })
          );
        }
      }

      crashed = false;
      started.clear();
      committed.clear();
      aborted.clear();
      itemWriters.clear();
      diskCommitted.forEach((t) => {
        started.add(t);
        committed.add(t);
      });
      diskAborted.forEach((t) => {
        started.add(t);
        aborted.add(t);
      });

      frames.push(
        makeFrame({
          step: step++,
          actor: "RECOV",
          op: "recover_done",
          status: "ok",
          wal,
          crashed: false,
          bufferPool,
          logBuffer,
          diskLog,
          diskPages,
          phase: "recovered",
          activeTxns: [],
          committedTxns: Array.from(committed),
          abortedTxns: Array.from(aborted),
          note: `Recovery complete! Disk pages: ${Object.entries(diskPages).map(([k, v]) => `${k}=${v}`).join(", ")}.`
        })
      );
    }
  }

  return frames;
}
