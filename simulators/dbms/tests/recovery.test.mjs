import assert from "node:assert/strict";
import test from "node:test";
import { runRecoveryTrace } from "../js/engine/recovery.js";

test("Lab 5 must-pass 1: WAL on, T1 commits (no-force), T2 writes B & flushes page (steal), crash, recover -> A=150, B=200", () => {
  const frames = runRecoveryTrace({
    initialDisk: { A: 100, B: 200 },
    wal: true,
    actions: [
      { type: "write", txn: "T1", item: "A", value: 150 },
      { type: "commit", txn: "T1" },
      { type: "write", txn: "T2", item: "B", value: 250 },
      { type: "flushPage", item: "B" },
      { type: "crash" },
      { type: "recover" }
    ]
  });

  const crashFrame = frames.find((f) => f.op === "power_loss");
  assert.deepEqual(crashFrame.diskPages, { A: 100, B: 250 });

  const last = frames[frames.length - 1];
  assert.equal(last.op, "recover_done");
  assert.deepEqual(last.diskPages, { A: 150, B: 200 });

  // Verify order: UNDO B=200 happens before REDO A=150
  const undoIdx = frames.findIndex((f) => f.op === "undo(B=200)");
  const redoIdx = frames.findIndex((f) => f.op === "redo(A=150)");
  assert.ok(undoIdx > 0 && redoIdx > undoIdx, "UNDO must precede REDO");
});

test("Lab 5 must-pass 2: WAL off, flush B page before log record reaches disk, crash -> B stays 250 and cannot be undone", () => {
  const frames = runRecoveryTrace({
    initialDisk: { A: 100, B: 200 },
    wal: false,
    actions: [
      { type: "write", txn: "T2", item: "B", value: 250 },
      { type: "flushPage", item: "B" },
      { type: "crash" },
      { type: "recover" }
    ]
  });

  const crashFrame = frames.find((f) => f.op === "power_loss");
  assert.equal(crashFrame.diskLog.length, 0);
  assert.deepEqual(crashFrame.diskPages, { A: 100, B: 250 });

  const last = frames[frames.length - 1];
  assert.equal(last.diskPages.B, 250, "Without WAL log record on disk, B cannot be undone");
});

test("Lab 5 strict schedule enforcement rejects concurrent uncommitted write to same item", () => {
  const frames = runRecoveryTrace({
    initialDisk: { A: 100, B: 200 },
    wal: true,
    actions: [
      { type: "write", txn: "T1", item: "A", value: 150 },
      { type: "write", txn: "T2", item: "A", value: 999 }
    ]
  });

  const rejected = frames.find((f) => f.actor === "T2" && f.status === "rejected");
  assert.ok(rejected, "Second uncommitted writer on same item must be rejected");
  assert.equal(rejected.bufferPool.A.value, 150);
});

test("Lab 5 checkpoint: redo starts from checkpoint while undo still scans before checkpoint", () => {
  const frames = runRecoveryTrace({
    initialDisk: { A: 100, B: 200, C: 300 },
    wal: true,
    actions: [
      { type: "write", txn: "T1", item: "A", value: 150 },
      { type: "commit", txn: "T1" },
      { type: "write", txn: "T2", item: "B", value: 250 },
      { type: "checkpoint" },
      { type: "write", txn: "T3", item: "C", value: 350 },
      { type: "commit", txn: "T3" },
      { type: "crash" },
      { type: "recover" }
    ]
  });

  const last = frames[frames.length - 1];
  assert.deepEqual(last.diskPages, { A: 150, B: 200, C: 350 });

  // T1 was before checkpoint and already flushed by checkpoint -> should NOT be redone
  const redoA = frames.find((f) => f.op === "redo(A=150)");
  assert.equal(redoA, undefined, "Pre-checkpoint committed write should not be redone");

  // T3 was after checkpoint -> redone; T2 was before checkpoint and uncommitted -> undone
  assert.ok(frames.some((f) => f.op === "redo(C=350)"));
  assert.ok(frames.some((f) => f.op === "undo(B=250)") || frames.some((f) => f.op === "undo(B=200)"));
  assert.ok(frames.some((f) => f.op === "scan_past_ckpt"));
});
