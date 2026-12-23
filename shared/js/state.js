function migrateLegacyStorageKey(oldKey, newKey) {
  try {
    const oldVal = localStorage.getItem(oldKey);
    const newVal = localStorage.getItem(newKey);
    if (oldVal !== null && newVal === null) {
      localStorage.setItem(newKey, oldVal);
      localStorage.removeItem(oldKey);
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
}

export const PHASES = {
  INTRO: "INTRO",
  RUNNING: "RUNNING",
  INCIDENT: "INCIDENT",
  QUESTION: "QUESTION",
  FIXING: "FIXING",
  LEARN: "LEARN",
  DONE: "DONE"
};

function defaultState() {
  return {
    currentStage: 1,
    phase: PHASES.INTRO,
    completed: [],
    attempts: {},
    unlocked: [],
    reviewing: null
  };
}

export class SimulationState {
  constructor({ storageKey, legacyStorageKey = null } = {}) {
    this.storageKey = storageKey;
    this.legacyStorageKey = legacyStorageKey;
    this.data = this._load();
    this.listeners = new Set();
    this.paused = false;
  }

  pause() {
    this.paused = true;
  }

  resume() {
    this.paused = false;
  }

  isPaused() {
    return this.paused;
  }

  hasSavedProgress() {
    try {
      const raw = this.storageKey ? localStorage.getItem(this.storageKey) : null;
      if (!raw) return false;
    } catch {
      // Fall back to in-memory state check
    }
    const d = this.data;
    return (
      d.currentStage > 1 ||
      d.completed.length > 0 ||
      d.unlocked.length > 0 ||
      d.phase !== PHASES.INTRO
    );
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  get() {
    return this.data;
  }

  update(patch) {
    this.data = { ...this.data, ...patch };
    this._save();
    for (const fn of this.listeners) fn(this.data);
  }

  recordAttempt(stageId) {
    const prev = this.data.attempts[stageId] || 0;
    this.update({
      attempts: { ...this.data.attempts, [stageId]: prev + 1 }
    });
  }

  markStageCompleted(stageId, conceptIds = []) {
    const completed = this.data.completed.includes(stageId)
      ? this.data.completed
      : [...this.data.completed, stageId];

    const unlockedSet = new Set([...this.data.unlocked, ...conceptIds]);
    this.update({
      completed,
      unlocked: Array.from(unlockedSet)
    });
  }

  reset() {
    try {
      if (this.storageKey) localStorage.removeItem(this.storageKey);
      if (this.legacyStorageKey) localStorage.removeItem(this.legacyStorageKey);
    } catch {
      // Ignore storage access errors in restricted environments
    }
    this.data = defaultState();
    for (const fn of this.listeners) fn(this.data);
  }

  _load() {
    if (this.legacyStorageKey && this.storageKey) {
      migrateLegacyStorageKey(this.legacyStorageKey, this.storageKey);
    }
    try {
      const raw = this.storageKey ? localStorage.getItem(this.storageKey) : null;
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      const merged = {
        ...base,
        ...parsed,
        completed: Array.isArray(parsed.completed) ? parsed.completed : [],
        unlocked: Array.isArray(parsed.unlocked) ? parsed.unlocked : [],
        attempts: parsed.attempts && typeof parsed.attempts === "object" ? parsed.attempts : {}
      };
      // Normalize transient animation phases on reload
      if (merged.phase === PHASES.RUNNING || merged.phase === PHASES.INCIDENT) {
        merged.phase = PHASES.INTRO;
      } else if (merged.phase === PHASES.FIXING) {
        merged.phase = PHASES.LEARN;
      }
      return merged;
    } catch {
      return defaultState();
    }
  }

  _save() {
    if (!this.storageKey) return;
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }
}
