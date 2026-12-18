const STORAGE_KEY = "sdsim.v1";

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
  constructor() {
    this.data = this._load();
    this.listeners = new Set();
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
    localStorage.removeItem(STORAGE_KEY);
    this.data = defaultState();
    for (const fn of this.listeners) fn(this.data);
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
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
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }
}
