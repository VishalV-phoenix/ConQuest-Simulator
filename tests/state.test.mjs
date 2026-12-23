import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import { PHASES, SimulationState } from "/shared/js/state.js?v=1";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    has(k) {
      return map.has(k);
    }
  };
}

let mockStorage;

beforeEach(() => {
  mockStorage = createMemoryStorage();
  globalThis.localStorage = mockStorage;
});

test("save, load, recordAttempt, markStageCompleted, and hasSavedProgress", () => {
  const s1 = new SimulationState({ storageKey: "cq.sd.v1" });
  assert.equal(s1.hasSavedProgress(), false);
  assert.equal(s1.get().currentStage, 1);
  assert.equal(s1.get().phase, PHASES.INTRO);

  s1.recordAttempt(1);
  s1.recordAttempt(1);
  s1.markStageCompleted(1, ["latency", "load-balancer"]);
  s1.update({ currentStage: 2, phase: PHASES.QUESTION });
  assert.equal(s1.hasSavedProgress(), true);

  const s2 = new SimulationState({ storageKey: "cq.sd.v1" });
  assert.equal(s2.get().currentStage, 2);
  assert.equal(s2.get().phase, PHASES.QUESTION);
  assert.equal(s2.get().attempts[1], 2);
  assert.deepEqual(s2.get().completed, [1]);
  assert.deepEqual(s2.get().unlocked, ["latency", "load-balancer"]);
});

test("reload normalizes transient RUNNING, INCIDENT, and FIXING phases", () => {
  mockStorage.setItem("cq.ai.v1", JSON.stringify({ currentStage: 3, phase: PHASES.RUNNING }));
  assert.equal(new SimulationState({ storageKey: "cq.ai.v1" }).get().phase, PHASES.INTRO);

  mockStorage.setItem("cq.ai.v1", JSON.stringify({ currentStage: 3, phase: PHASES.INCIDENT }));
  assert.equal(new SimulationState({ storageKey: "cq.ai.v1" }).get().phase, PHASES.INTRO);

  mockStorage.setItem("cq.ai.v1", JSON.stringify({ currentStage: 3, phase: PHASES.FIXING }));
  assert.equal(new SimulationState({ storageKey: "cq.ai.v1" }).get().phase, PHASES.LEARN);
});

test("separate storage keys stay isolated across updates and reset", () => {
  const sd = new SimulationState({ storageKey: "cq.sd.v1", legacyStorageKey: "sdsim.v1" });
  const ai = new SimulationState({ storageKey: "cq.ai.v1" });

  sd.markStageCompleted(1, ["latency"]);
  sd.update({ currentStage: 2 });
  ai.markStageCompleted(1, ["token"]);
  ai.update({ currentStage: 2 });

  let notified = 0;
  ai.subscribe(() => {
    notified += 1;
  });
  ai.reset();

  assert.equal(notified, 1);
  assert.equal(ai.get().currentStage, 1);
  assert.equal(ai.hasSavedProgress(), false);
  assert.equal(mockStorage.has("cq.ai.v1"), false);

  assert.equal(sd.get().currentStage, 2);
  assert.equal(new SimulationState({ storageKey: "cq.sd.v1" }).get().currentStage, 2);
  assert.deepEqual(new SimulationState({ storageKey: "cq.sd.v1" }).get().unlocked, ["latency"]);
});

test("legacy key migration moves sdsim.v1 to cq.sd.v1 without overwriting existing cq.sd.v1", () => {
  mockStorage.setItem(
    "sdsim.v1",
    JSON.stringify({ currentStage: 4, phase: PHASES.INTRO, completed: [1, 2, 3], unlocked: ["cdn"] })
  );
  const migrated = new SimulationState({ storageKey: "cq.sd.v1", legacyStorageKey: "sdsim.v1" });
  assert.equal(migrated.get().currentStage, 4);
  assert.deepEqual(migrated.get().completed, [1, 2, 3]);
  assert.equal(mockStorage.has("sdsim.v1"), false);
  assert.equal(mockStorage.has("cq.sd.v1"), true);

  // If both exist, existing cq.sd.v1 wins
  mockStorage.setItem("sdsim.v1", JSON.stringify({ currentStage: 9 }));
  mockStorage.setItem("cq.sd.v1", JSON.stringify({ currentStage: 2 }));
  const kept = new SimulationState({ storageKey: "cq.sd.v1", legacyStorageKey: "sdsim.v1" });
  assert.equal(kept.get().currentStage, 2);
});

test("corrupted localStorage data falls back safely without throwing", () => {
  mockStorage.setItem("cq.sd.v1", "{not valid json");
  const s1 = new SimulationState({ storageKey: "cq.sd.v1" });
  assert.equal(s1.get().currentStage, 1);
  assert.equal(s1.get().phase, PHASES.INTRO);
  assert.deepEqual(s1.get().completed, []);

  mockStorage.setItem(
    "cq.ai.v1",
    JSON.stringify({ currentStage: 5, completed: "bad", unlocked: 123, attempts: "bad" })
  );
  const s2 = new SimulationState({ storageKey: "cq.ai.v1" });
  assert.equal(s2.get().currentStage, 5);
  assert.deepEqual(s2.get().completed, []);
  assert.deepEqual(s2.get().unlocked, []);
  assert.deepEqual(s2.get().attempts, {});
});
