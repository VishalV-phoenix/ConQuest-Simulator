import assert from "node:assert/strict";
import test from "node:test";
import { runIsolationTrace } from "../js/engine/locks.js";

const EXPECTED_MATRIX = [
  // [scenarioId, RU, RC, RR, SER]
  ["dirty-read", "happens", "prevented", "prevented", "prevented"],
  ["non-repeatable-read", "happens", "happens", "prevented", "prevented"],
  ["phantom-read", "happens", "happens", "happens", "prevented"],
  ["lost-update", "happens", "happens", "deadlock", "deadlock"]
];

const LEVELS = ["RU", "RC", "RR", "SER"];

for (const [scenarioId, ...expectedOutcomes] of EXPECTED_MATRIX) {
  LEVELS.forEach((levelId, idx) => {
    const expected = expectedOutcomes[idx];
    test(`Lab 2 matrix: ${scenarioId} under ${levelId} -> ${expected}`, () => {
      const res = runIsolationTrace({ scenarioId, levelId });
      assert.equal(res.outcome, expected);
      assert.ok(res.frames.length >= 4, "Should emit complete trace frames");

      if (expected === "deadlock") {
        const abortFrame = res.frames.find((f) => f.status === "aborted");
        assert.ok(abortFrame, "Deadlock should emit an abort frame");
        assert.ok(abortFrame.note.includes("Deadlock"), "Abort note should explain deadlock");
        assert.equal(res.frames[res.frames.length - 1].data.A, 120);
      }
    });
  });
}

test("Lab 2: dirty read under RU shows T2 reading uncommitted A=50 while final A=100", () => {
  const res = runIsolationTrace({ scenarioId: "dirty-read", levelId: "RU" });
  const t2Read = res.frames.find((f) => f.actor === "T2" && f.op === "read(A)");
  assert.equal(t2Read.reads.T2[0], 50);
  assert.equal(res.frames[res.frames.length - 1].data.A, 100);
});

test("Lab 2: phantom read prevented under SER keeps both T1 scans at 5", () => {
  const res = runIsolationTrace({ scenarioId: "phantom-read", levelId: "SER" });
  const last = res.frames[res.frames.length - 1];
  assert.deepEqual(last.reads.T1, [5, 5]);
});
