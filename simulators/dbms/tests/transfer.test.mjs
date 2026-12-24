import assert from "node:assert/strict";
import test from "node:test";
import { runTransferTrace, TXN_STATES } from "../js/engine/transfer.js";

test("Lab 1: atomicity off, crash after writing A leaves A=400, B=300 (100 missing)", () => {
  const frames = runTransferTrace({
    startA: 500,
    startB: 300,
    amount: 100,
    atomicity: false,
    consistencyCheck: true,
    flushLogAtCommit: true,
    crashAfter: "writeA"
  });

  const last = frames[frames.length - 1];
  assert.equal(last.diskData.A, 400);
  assert.equal(last.diskData.B, 300);
  assert.equal(last.txnState, TXN_STATES.FAILED);
  assert.equal(last.status, "aborted");
});

test("Lab 1: atomicity on, crash after writing A restores A=500, B=300", () => {
  const frames = runTransferTrace({
    startA: 500,
    startB: 300,
    amount: 100,
    atomicity: true,
    consistencyCheck: true,
    flushLogAtCommit: true,
    crashAfter: "writeA"
  });

  const last = frames[frames.length - 1];
  assert.equal(last.diskData.A, 500);
  assert.equal(last.diskData.B, 300);
  assert.equal(last.data.A, 500);
  assert.equal(last.data.B, 300);
  assert.equal(last.txnState, TXN_STATES.ABORTED);
  assert.equal(last.op, "undo(T1)");
});

test("Lab 1: transfer 600 with constraint check on is rejected and rolled back", () => {
  const frames = runTransferTrace({
    startA: 500,
    startB: 300,
    amount: 600,
    atomicity: true,
    consistencyCheck: true,
    flushLogAtCommit: true,
    crashAfter: null
  });

  const rejected = frames.find((f) => f.status === "rejected");
  assert.ok(rejected, "Expected a rejected frame when balance < 0");
  assert.equal(rejected.txnState, TXN_STATES.FAILED);

  const last = frames[frames.length - 1];
  assert.equal(last.txnState, TXN_STATES.ABORTED);
  assert.equal(last.data.A, 500);
  assert.equal(last.data.B, 300);
});

test("Lab 1: flush log at commit off, crash after success loses the transfer", () => {
  const frames = runTransferTrace({
    startA: 500,
    startB: 300,
    amount: 100,
    atomicity: true,
    consistencyCheck: true,
    flushLogAtCommit: false,
    crashAfter: "afterCommit"
  });

  const beforeCrash = frames.find((f) => f.crashPoint === "afterCommit");
  assert.ok(beforeCrash, "Expected commit frame before crash");
  assert.equal(beforeCrash.data.A, 400);
  assert.equal(beforeCrash.data.B, 400);
  assert.equal(beforeCrash.diskData.A, 500);
  assert.equal(beforeCrash.diskData.B, 300);

  const last = frames[frames.length - 1];
  assert.equal(last.data.A, 500);
  assert.equal(last.data.B, 300);
  assert.equal(last.diskData.A, 500);
  assert.equal(last.diskData.B, 300);
  assert.equal(last.txnState, TXN_STATES.ABORTED);
});

test("Lab 1: clean commit follows Active -> Partially committed -> Committed and survives crash", () => {
  const frames = runTransferTrace({
    startA: 500,
    startB: 300,
    amount: 100,
    atomicity: true,
    consistencyCheck: true,
    flushLogAtCommit: true,
    crashAfter: "afterCommit"
  });

  const states = frames.map((f) => f.txnState);
  assert.ok(states.includes(TXN_STATES.ACTIVE));
  assert.ok(states.includes(TXN_STATES.PARTIALLY_COMMITTED));
  assert.equal(frames[frames.length - 1].txnState, TXN_STATES.COMMITTED);
  assert.equal(frames[frames.length - 1].diskData.A, 400);
  assert.equal(frames[frames.length - 1].diskData.B, 400);
});

test("Lab 1: flushLogAtCommit false keeps log unflushed before crash and steps Failed -> Aborted; mid-flight crash honors WAL", () => {
  const afterCommit = runTransferTrace({
    startA: 500,
    startB: 300,
    amount: 100,
    atomicity: true,
    consistencyCheck: true,
    flushLogAtCommit: false,
    crashAfter: "afterCommit"
  });
  const preCrash = afterCommit.find((f) => f.crashPoint === "afterCommit");
  assert.ok(preCrash.log.every((entry) => entry.flushed === false), "Expected all log records in buffer when flushLogAtCommit is false");
  assert.equal(afterCommit[afterCommit.length - 2].txnState, TXN_STATES.FAILED);
  assert.equal(afterCommit[afterCommit.length - 1].txnState, TXN_STATES.ABORTED);

  const midCrash = runTransferTrace({
    startA: 500,
    startB: 300,
    amount: 100,
    atomicity: true,
    consistencyCheck: true,
    flushLogAtCommit: false,
    crashAfter: "writeA"
  });
  const crashFrame = midCrash.find((f) => f.actor === "CRASH");
  assert.equal(crashFrame.diskData.A, 400);
  assert.ok(crashFrame.log.every((entry) => entry.flushed === true), "WAL: log record reaches disk before dirty data page");
});
