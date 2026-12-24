import assert from "node:assert/strict";
import test from "node:test";
import { runLockManagerTrace } from "../js/engine/locks.js";

test("Lab 4: Why two phases? No 2PL lets T2 read total 150; valid 2PL yields total 200", () => {
  const broken = runLockManagerTrace({
    scenarioId: "why-two-phases",
    twoPlMode: "NO_2PL",
    validTwoPlOrder: false
  });
  const brokenLast = broken.frames[broken.frames.length - 1];
  assert.equal(brokenLast.reads.T2.A + brokenLast.reads.T2.B, 150);

  const fixed = runLockManagerTrace({
    scenarioId: "why-two-phases",
    twoPlMode: "BASIC_2PL",
    validTwoPlOrder: true
  });
  const fixedLast = fixed.frames[fixed.frames.length - 1];
  assert.equal(fixedLast.reads.T2.A + fixedLast.reads.T2.B, 200);
});

test("Lab 4: Basic 2PL with early unlock rejects X(B) as a 2PL violation", () => {
  const res = runLockManagerTrace({
    scenarioId: "why-two-phases",
    twoPlMode: "BASIC_2PL",
    validTwoPlOrder: false
  });
  const rejected = res.frames.find((f) => f.status === "rejected");
  assert.ok(rejected, "Expected rejection in BASIC_2PL");
  assert.match(rejected.note, /2PL violation/i);
  assert.ok(res.rejectedReason);
});

for (const mode of ["STRICT_2PL", "RIGOROUS_2PL"]) {
  test(`Lab 4: ${mode} with 'Lock B before unlocking A' unticked grants X(B), blocks T2 until T1 commits, and yields total 200`, () => {
    const res = runLockManagerTrace({
      scenarioId: "why-two-phases",
      twoPlMode: mode,
      validTwoPlOrder: false
    });
    assert.equal(res.rejectedReason, null, `${mode} should not reject X(B) when A was never released`);
    const xbGranted = res.frames.find((f) => f.actor === "T1" && f.op === "X(B)" && f.status === "ok");
    assert.ok(xbGranted, `${mode} should grant X(B)`);
    const t2Blocked = res.frames.find((f) => f.actor === "T2" && f.status === "blocked");
    assert.ok(t2Blocked, `${mode} should block T2 while T1 holds X(A)`);
    const last = res.frames[res.frames.length - 1];
    assert.equal(last.reads.T2.A + last.reads.T2.B, 200);
  });
}

test("Lab 4: Strict 2PL still rejects a lock request after releasing a shared S lock early", () => {
  const res = runLockManagerTrace({
    twoPlMode: "STRICT_2PL",
    customOps: [
      { txn: "T1", kind: "lock", mode: "S", item: "A" },
      { txn: "T1", kind: "unlock", item: "A" },
      { txn: "T1", kind: "lock", mode: "X", item: "B" }
    ]
  });
  const rejected = res.frames.find((f) => f.status === "rejected");
  assert.ok(rejected, "Releasing S(A) starts shrinking phase so X(B) is rejected");
  assert.match(rejected.note, /2PL violation/i);
});

test("Lab 4: Basic 2PL causes cascading abort when T1 unlocks A before aborting; Strict 2PL prevents it", () => {
  const basic = runLockManagerTrace({
    scenarioId: "cascading-abort",
    twoPlMode: "BASIC_2PL"
  });
  assert.ok(basic.cascadingAborts.includes("T2"), "T2 should abort in Basic 2PL");

  const strict = runLockManagerTrace({
    scenarioId: "cascading-abort",
    twoPlMode: "STRICT_2PL"
  });
  assert.equal(strict.cascadingAborts.length, 0);
  assert.ok(strict.committed.includes("T2"), "T2 commits cleanly after waiting in Strict 2PL");
  assert.equal(strict.frames[strict.frames.length - 1].reads.T2.A, 100);
});

test("Lab 4: Deadlock Detection shows cycle, aborts youngest (T2), and states victim policy", () => {
  const res = runLockManagerTrace({
    scenarioId: "deadlock",
    twoPlMode: "STRICT_2PL",
    deadlockPolicy: "DETECTION"
  });
  assert.match(res.victimPolicyNote || "", /youngest/i);
  const cycleFrame = res.frames.find((f) => f.waitsFor.length === 2);
  assert.ok(cycleFrame, "Cycle wait-for edges should appear");
  const abortFrame = res.frames.find((f) => f.status === "aborted");
  assert.equal(abortFrame.actor, "T2");
  assert.match(abortFrame.note, /youngest/i);
});

test("Lab 4: Wait-die makes older T1 wait, then younger T2 dies on requesting A and keeps original timestamp", () => {
  const res = runLockManagerTrace({
    scenarioId: "deadlock",
    twoPlMode: "STRICT_2PL",
    deadlockPolicy: "WAIT_DIE"
  });
  const t1Wait = res.frames.find((f) => f.actor === "T1" && f.status === "blocked");
  assert.ok(t1Wait, "T1 (older) should wait when requesting B held by T2");
  const t2Die = res.frames.find((f) => f.actor === "T2" && f.status === "aborted");
  assert.ok(t2Die, "T2 (younger) should die when requesting A held by T1");
  const t2Restart = res.frames.find((f) => f.actor === "T2" && f.op === "restart(T2)");
  assert.ok(t2Restart, "T2 should restart");
  assert.equal(t2Restart.timestamps.T2, 2, "Restarted T2 keeps its original timestamp (2)");
});

test("Lab 4: Wound-wait aborts younger T2 immediately when older T1 requests B and keeps original timestamp", () => {
  const res = runLockManagerTrace({
    scenarioId: "deadlock",
    twoPlMode: "STRICT_2PL",
    deadlockPolicy: "WOUND_WAIT"
  });
  const t2Wounded = res.frames.find((f) => f.actor === "T2" && f.status === "aborted");
  assert.ok(t2Wounded, "T2 should be wounded immediately");
  assert.match(t2Wounded.note, /Wound-wait/i);
  const t1Blocked = res.frames.find((f) => f.actor === "T1" && f.status === "blocked");
  assert.equal(t1Blocked, undefined, "Older T1 never waits in wound-wait when conflicting with younger T2");
  const t2Restart = res.frames.find((f) => f.actor === "T2" && f.op === "restart(T2)");
  assert.ok(t2Restart);
  assert.equal(t2Restart.timestamps.T2, 2);
});
