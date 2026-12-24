export const OUTCOME_COLORS = {
  question: "var(--dot-question, #2563EB)",
  grounded: "var(--dot-grounded, #16A34A)",
  wrong: "var(--dot-wrong, #DC2626)",
  badFormat: "var(--dot-badFormat, #D97706)",
  cached: "var(--dot-cached, #0D9488)",
  blocked: "var(--dot-blocked, #64748B)",
  ingestion: "var(--dot-ingestion, #9333EA)"
};

const OUTCOME_KEYS = ["grounded", "wrong", "badFormat", "cached", "blocked"];
const ROLLING_WINDOW = 40;
const DEFAULT_TRANSITION_MS = 900;

function normalizeDistribution(dist = {}) {
  const clean = {};
  let sum = 0;
  for (const k of OUTCOME_KEYS) {
    const v = Math.max(0, Number(dist[k]) || 0);
    clean[k] = v;
    sum += v;
  }
  if (sum <= 0) {
    return { grounded: 1, wrong: 0, badFormat: 0, cached: 0, blocked: 0 };
  }
  for (const k of OUTCOME_KEYS) {
    clean[k] /= sum;
  }
  return clean;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class OutcomeModel {
  constructor() {
    this._fromProbs = normalizeDistribution({ grounded: 1 });
    this._toProbs = normalizeDistribution({ grounded: 1 });
    this._probTransitionStart = 0;
    this._probTransitionMs = DEFAULT_TRANSITION_MS;

    this._fromLatency = 1200;
    this._toLatency = 1200;
    this._fromCost = 100;
    this._toCost = 100;
    this._metricTransitionStart = 0;
    this._metricTransitionMs = DEFAULT_TRANSITION_MS;

    this.recentOutcomes = [];
  }

  reset() {
    this.recentOutcomes = [];
  }

  setOutcomeTarget(probs, { instant = false, now = performance.now() } = {}) {
    const normalized = normalizeDistribution(probs);
    if (instant) {
      this._fromProbs = { ...normalized };
      this._toProbs = { ...normalized };
      this._probTransitionStart = now;
      this._probTransitionMs = 0;
      return;
    }
    this._fromProbs = this.getCurrentDistribution(now);
    this._toProbs = normalized;
    this._probTransitionStart = now;
    this._probTransitionMs = DEFAULT_TRANSITION_MS;
  }

  setMetricTargets({ latencyMs, costPerDay }, { instant = false, now = performance.now() } = {}) {
    const cur = this.getCurrentMetrics(now);
    const nextLat = Math.max(0, Number(latencyMs ?? cur.latencyMs) || 0);
    const nextCost = Math.max(0, Number(costPerDay ?? cur.costPerDay) || 0);
    if (instant) {
      this._fromLatency = nextLat;
      this._toLatency = nextLat;
      this._fromCost = nextCost;
      this._toCost = nextCost;
      this._metricTransitionStart = now;
      this._metricTransitionMs = 0;
      return;
    }
    this._fromLatency = cur.latencyMs;
    this._toLatency = nextLat;
    this._fromCost = cur.costPerDay;
    this._toCost = nextCost;
    this._metricTransitionStart = now;
    this._metricTransitionMs = DEFAULT_TRANSITION_MS;
  }

  getCurrentDistribution(now = performance.now()) {
    if (this._probTransitionMs <= 0) return { ...this._toProbs };
    const t = Math.min(1, Math.max(0, (now - this._probTransitionStart) / this._probTransitionMs));
    const out = {};
    for (const k of OUTCOME_KEYS) {
      out[k] = lerp(this._fromProbs[k], this._toProbs[k], t);
    }
    return out;
  }

  getCurrentMetrics(now = performance.now()) {
    if (this._metricTransitionMs <= 0) {
      return { latencyMs: this._toLatency, costPerDay: this._toCost };
    }
    const t = Math.min(1, Math.max(0, (now - this._metricTransitionStart) / this._metricTransitionMs));
    return {
      latencyMs: lerp(this._fromLatency, this._toLatency, t),
      costPerDay: lerp(this._fromCost, this._toCost, t)
    };
  }

  pickOutcome(now = performance.now(), hint = null) {
    if (hint && OUTCOME_COLORS[hint]) {
      return hint;
    }
    const dist = this.getCurrentDistribution(now);
    // Exclude cached/blocked when picking among answer-node outcomes unless no answer outcomes exist
    const answerWeight = dist.grounded + dist.wrong + dist.badFormat;
    if (answerWeight <= 0) return "grounded";
    const r = Math.random() * answerWeight;
    if (r < dist.wrong) return "wrong";
    if (r < dist.wrong + dist.badFormat) return "badFormat";
    return "grounded";
  }

  recordOutcome(category) {
    this.recentOutcomes.push(category);
    if (this.recentOutcomes.length > ROLLING_WINDOW) {
      this.recentOutcomes.shift();
    }
  }

  getWrongShare(now = performance.now()) {
    if (this.recentOutcomes.length >= 6) {
      const wrongCount = this.recentOutcomes.filter((c) => c === "wrong").length;
      return wrongCount / this.recentOutcomes.length;
    }
    return this.getCurrentDistribution(now).wrong;
  }

  formatSnapshot(now = performance.now()) {
    const { latencyMs, costPerDay } = this.getCurrentMetrics(now);
    const wrongPct = Math.round(this.getWrongShare(now) * 100);
    const latencyText = latencyMs >= 1000
      ? `${(latencyMs / 1000).toFixed(1)} s`
      : `${Math.round(latencyMs)} ms`;
    return {
      latencyMs: Math.round(latencyMs),
      latencyText,
      wrongPct,
      costPerDay: Math.round(costPerDay),
      costText: `$${Math.round(costPerDay)}*`
    };
  }
}
