import assert from "node:assert/strict";
import test from "node:test";
import { analyzeScheduleTrace } from "../js/engine/schedule.js";

test("Lab 3: R1(A) R2(A) W1(A) W2(A) has a cycle and is not conflict serializable", () => {
  const res = analyzeScheduleTrace("R1(A) R2(A) W1(A) W2(A)");
  assert.equal(res.conflictSerializable, false);
  assert.equal(res.serialOrder, null);
  assert.ok(res.cycleEdges.length >= 2, "Expected cycle edges T1->T2 and T2->T1");
});

test("Lab 3: R1(A) W1(A) R2(A) W2(A) R1(B) W1(B) R2(B) W2(B) is serializable with order T1, T2", () => {
  const res = analyzeScheduleTrace("R1(A) W1(A) R2(A) W2(A) R1(B) W1(B) R2(B) W2(B)");
  assert.equal(res.conflictSerializable, true);
  assert.deepEqual(res.serialOrder, ["T1", "T2"]);
  assert.equal(res.cycleEdges.length, 0);
});

test("Lab 3: W1(A) R2(A) C2 C1 is conflict serializable but not recoverable", () => {
  const res = analyzeScheduleTrace("W1(A) R2(A) C2 C1");
  assert.equal(res.conflictSerializable, true);
  assert.deepEqual(res.serialOrder, ["T1", "T2"]);
  assert.equal(res.recoverable, false);
  assert.equal(res.cascadeless, false);
  assert.equal(res.strict, false);
});

test("Lab 3: W1(A) R2(A) C1 C2 is recoverable but not cascadeless", () => {
  const res = analyzeScheduleTrace("W1(A) R2(A) C1 C2");
  assert.equal(res.conflictSerializable, true);
  assert.equal(res.recoverable, true);
  assert.equal(res.cascadeless, false);
  assert.equal(res.strict, false);
});

test("Lab 3: W1(A) W2(A) C1 C2 is cascadeless (and recoverable) but not strict", () => {
  const res = analyzeScheduleTrace("W1(A) W2(A) C1 C2");
  assert.equal(res.conflictSerializable, true);
  assert.equal(res.recoverable, true);
  assert.equal(res.cascadeless, true);
  assert.equal(res.strict, false);
});

test("Lab 3: W1(A) C1 R2(A) C2 is strict (and therefore cascadeless and recoverable)", () => {
  const res = analyzeScheduleTrace("W1(A) C1 R2(A) C2");
  assert.equal(res.conflictSerializable, true);
  assert.equal(res.recoverable, true);
  assert.equal(res.cascadeless, true);
  assert.equal(res.strict, true);
});

test("Lab 3: W1(A) A1 R2(A) C2 is recoverable, cascadeless, and strict", () => {
  const res = analyzeScheduleTrace("W1(A) A1 R2(A) C2");
  assert.equal(res.recoverable, true);
  assert.equal(res.cascadeless, true);
  assert.equal(res.strict, true);
});

test("Lab 3: W1(A) R2(A) A1 C2 is not recoverable, not cascadeless, and not strict", () => {
  const res = analyzeScheduleTrace("W1(A) R2(A) A1 C2");
  assert.equal(res.recoverable, false);
  assert.equal(res.cascadeless, false);
  assert.equal(res.strict, false);
});
