import assert from "node:assert/strict";
import test from "node:test";
import {
  computeClosureTrace,
  findCandidateKeys,
  classifyNormalForm,
  checkLosslessChase,
  checkDependencyPreservation
} from "../js/engine/normalize.js";

test("Lab 6 must-pass 1: R(A,B,C,D) with A->B, B->C, C->D has key {A} and highest normal form 2NF", () => {
  const attrs = ["A", "B", "C", "D"];
  const fds = [
    { lhs: ["A"], rhs: ["B"] },
    { lhs: ["B"], rhs: ["C"] },
    { lhs: ["C"], rhs: ["D"] }
  ];

  const closureRes = computeClosureTrace(attrs, fds, ["A"]);
  assert.deepEqual(closureRes.closure, ["A", "B", "C", "D"]);
  assert.equal(closureRes.frames.length, 4);

  const nf = classifyNormalForm(attrs, fds);
  assert.deepEqual(nf.candidateKeys, [["A"]]);
  assert.equal(nf.highestForm, "2NF");
  assert.ok(nf.transitiveViolations.length >= 2);
});

test("Lab 6 must-pass 2: Orders(OrderID, ProductID, Qty, ProductName) is 1NF only due to partial dependency", () => {
  const attrs = ["OrderID", "ProductID", "Qty", "ProductName"];
  const fds = [
    { lhs: ["OrderID", "ProductID"], rhs: ["Qty"] },
    { lhs: ["ProductID"], rhs: ["ProductName"] }
  ];

  const nf = classifyNormalForm(attrs, fds);
  assert.deepEqual(nf.candidateKeys, [["OrderID", "ProductID"]]);
  assert.equal(nf.highestForm, "1NF");
  assert.equal(nf.partialViolations.length, 1);

  // Decomposing into (OrderID, ProductID, Qty) and (ProductID, ProductName) is lossless and dependency preserving
  const decomp = [
    ["OrderID", "ProductID", "Qty"],
    ["ProductID", "ProductName"]
  ];
  assert.equal(checkLosslessChase(attrs, decomp, fds).lossless, true);
  assert.equal(checkDependencyPreservation(attrs, decomp, fds).preserved, true);
});

test("Lab 6 must-pass 3: Teaching(Student, Subject, Teacher) is 3NF (not BCNF) and BCNF decomposition loses FD preservation", () => {
  const attrs = ["Student", "Subject", "Teacher"];
  const fds = [
    { lhs: ["Student", "Subject"], rhs: ["Teacher"] },
    { lhs: ["Teacher"], rhs: ["Subject"] }
  ];

  const keys = findCandidateKeys(attrs, fds);
  assert.equal(keys.candidateKeys.length, 2);

  const nf = classifyNormalForm(attrs, fds);
  assert.equal(nf.highestForm, "3NF");
  assert.equal(nf.bcnfViolations.length, 1);

  const bcnfDecomp = [
    ["Teacher", "Subject"],
    ["Student", "Teacher"]
  ];
  assert.equal(checkLosslessChase(attrs, bcnfDecomp, fds).lossless, true);
  const dep = checkDependencyPreservation(attrs, bcnfDecomp, fds);
  assert.equal(dep.preserved, false);
  assert.equal(dep.missingFds.length, 1);
});

test("Lab 6 lossy decomposition & non-atomic 1NF violation are detected", () => {
  const attrs = ["A", "B", "C"];
  const fds = [{ lhs: ["A"], rhs: ["B"] }];

  // Bad split on B instead of A->B: R1(A, B) and R2(B, C) -> B is not a superkey of either, wait A->B holds on R1, R1∩R2=B, B->C doesn't hold -> lossy!
  const lossy = checkLosslessChase(attrs, [["A", "B"], ["B", "C"]], fds);
  assert.equal(lossy.lossless, false);

  const unf = classifyNormalForm(attrs, fds, { hasNonAtomicCell: true });
  assert.equal(unf.highestForm, "UNF");
});
