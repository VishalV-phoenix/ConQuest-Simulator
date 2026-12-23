import test from "node:test";
import assert from "node:assert/strict";

import {
  estimateTokens,
  calculateChunks,
  calculateTokenBudget,
  calculateCost,
  calculateLatency,
  calculateRetrievalMetrics
} from "../simulators/ai-system-design/js/ui/labs-math.js";

test("estimateTokens handles normal strings, short text, and empty input", () => {
  assert.deepEqual(estimateTokens(""), { chars: 0, approxTokens: 0, minTokens: 0, maxTokens: 0 });
  const hi = estimateTokens("hi");
  assert.equal(hi.chars, 2);
  assert.equal(hi.approxTokens, 1);
  const sample = estimateTokens("abcd".repeat(10));
  assert.equal(sample.chars, 40);
  assert.equal(sample.approxTokens, 10);
});

test("calculateChunks matches PDF example (25 chunks) and invalid/edge cases", () => {
  const def = calculateChunks(10000, 500, 100);
  assert.equal(def.valid, true);
  assert.equal(def.stride, 400);
  assert.equal(def.chunks, 25);

  const invalid = calculateChunks(1000, 200, 200);
  assert.equal(invalid.valid, false);
  assert.equal(invalid.chunks, 0);

  assert.equal(calculateChunks(0, 500, 100).chunks, 0);
  assert.equal(calculateChunks(300, 500, 100).chunks, 1);
});

test("calculateTokenBudget matches PDF example (500 free) and over-budget case", () => {
  const def = calculateTokenBudget();
  assert.equal(def.used, 7500);
  assert.equal(def.free, 500);
  assert.equal(def.overBudget, false);

  const over = calculateTokenBudget({ windowSize: 8000, system: 1000, history: 4000, retrieved: 3000, answer: 1000 });
  assert.equal(over.used, 9000);
  assert.equal(over.free, -1000);
  assert.equal(over.overBudget, true);
});

test("calculateCost matches PDF example ($0.0027/req, $270/day, $189/day at 30% cache)", () => {
  const base = calculateCost();
  assert.ok(Math.abs(base.perRequest - 0.0027) < 1e-9);
  assert.ok(Math.abs(base.dailyCost - 270) < 1e-9);

  const cached = calculateCost({ cacheHitPct: 30 });
  assert.ok(Math.abs(cached.dailyCost - 189) < 1e-9);

  const clamped = calculateCost({ cacheHitPct: 150 });
  assert.equal(clamped.cacheHitPct, 100);
  assert.equal(clamped.dailyCost, 0);
});

test("calculateLatency matches PDF example (9.5 s) and 0 output tokens", () => {
  const def = calculateLatency();
  assert.equal(def.ttftSec, 0.5);
  assert.equal(def.generationSec, 9);
  assert.equal(def.totalSec, 9.5);

  const instant = calculateLatency({ ttftSec: 0.4, msPerToken: 30, outputTokens: 0 });
  assert.equal(instant.generationSec, 0);
  assert.equal(instant.totalSec, 0.4);
});

test("calculateRetrievalMetrics matches PDF example (MRR 0.567) and blank/invalid ranks", () => {
  const def = calculateRetrievalMetrics([1, 3, null, 2, 1], 5);
  assert.equal(def.hitAt1, 0.4);
  assert.equal(def.hitAt3, 0.8);
  assert.equal(def.recallAt5, 0.8);
  assert.equal(def.mrr, 0.567);

  const empty = calculateRetrievalMetrics([null, "", 0, -2], 5);
  assert.equal(empty.hitAt1, 0);
  assert.equal(empty.hitAt3, 0);
  assert.equal(empty.recallAt5, 0);
  assert.equal(empty.mrr, 0);
});
