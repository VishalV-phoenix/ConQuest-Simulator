const STEP_DELAY_MS = 1400;

function applyIncidentTargets(simulator, stage) {
  if (stage.outcomes?.incident) {
    simulator.setOutcomeTarget(stage.outcomes.incident);
  }
  if (stage.metrics) {
    simulator.setMetricTargets({
      latencyMs: stage.metrics.latencyMs?.incident,
      costPerDay: stage.metrics.costPerDay?.incident
    });
  }
}

function makeAnswerIncidentEffect({ warnNode, warnText, errorTextFn }) {
  return ({ simulator, stage, speed, onIncidentReady }) => {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    applyIncidentTargets(simulator, stage);
    if (warnNode) {
      simulator.setNodeOverride(warnNode, { state: "warn", statusText: warnText });
    }
    simulator.setNodeOverride("answer", {
      state: "warn",
      statusText: warnText
    });

    timers.push(
      setTimeout(() => {
        const wrongPct = Math.round((stage.outcomes?.incident?.wrong ?? 0.30) * 100);
        simulator.setNodeOverride("answer", {
          state: "error",
          statusText: errorTextFn ? errorTextFn(wrongPct) : `Wrong ${wrongPct}%`
        });
        onIncidentReady?.();
      }, STEP_DELAY_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  };
}

export const effects = {
  demoFlowIncident: makeAnswerIncidentEffect({ warnText: "Rising..." }),

  bareModel({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    applyIncidentTargets(simulator, stage);
    simulator.setRate((stage.traffic?.rate || 4) + 2);
    simulator.setNodeOverride("llm-bare", { state: "warn", statusText: "No limits" });

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("llm-bare", { state: "error", statusText: "Unbounded" });
        onIncidentReady?.();
      }, STEP_DELAY_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  messyOutput({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    applyIncidentTargets(simulator, stage);
    simulator.setNodeOverride("llm", { state: "warn", statusText: "Free text" });
    simulator.setNodeOverride("answer", { state: "warn", statusText: "Bad shape" });

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("answer", { state: "error", statusText: "Bad JSON" });
        onIncidentReady?.();
      }, STEP_DELAY_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  hallucination: makeAnswerIncidentEffect({ warnText: "Guessing" }),

  blurryChunks: makeAnswerIncidentEffect({ warnNode: "vdb", warnText: "Blurry" }),

  chunkBurst({ simulator }) {
    simulator.spawnIngestionBurst(5);
    return () => {};
  },

  missedExactTerm: makeAnswerIncidentEffect({ warnNode: "retriever", warnText: "Miss term" }),

  looseResults: makeAnswerIncidentEffect({ warnNode: "retriever", warnText: "Noisy k" }),

  vagueQuery: makeAnswerIncidentEffect({ warnNode: "retriever", warnText: "Vague q" }),

  forgetful: makeAnswerIncidentEffect({ warnNode: "orch", warnText: "No memory" }),

  overflow({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    applyIncidentTargets(simulator, stage);
    simulator.setNodeOverride("session", { state: "warn", statusText: "Growing" });
    simulator.setNodeOverride("llm", { state: "warn", statusText: "Ctx full" });
    simulator.setNodeOverride("answer", { state: "warn", statusText: "Slow..." });

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("llm", { state: "error", statusText: "Overflow" });
        simulator.setNodeOverride("answer", { state: "error", statusText: "Truncated" });
        onIncidentReady?.();
      }, STEP_DELAY_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  cantAct: makeAnswerIncidentEffect({ warnNode: "llm", warnText: "No tools" }),

  runawayAgent({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const intervals = [];
    const scale = 1 / Math.max(speed || 1, 1);

    applyIncidentTargets(simulator, stage);
    simulator.setNodeOverride("orch", { state: "warn", statusText: "Looping" });
    simulator.setNodeOverride("tools", { state: "warn", statusText: "Retrying" });
    simulator.setNodeOverride("answer", { state: "warn", statusText: "Stalled" });

    simulator.spawnSpecialQuestion({
      forceTools: true,
      toolLoops: 6,
      stopAtLoop: true,
      colorOverride: "var(--dot-badFormat, #D97706)",
      tag: "Step 1"
    });

    intervals.push(
      setInterval(() => {
        simulator.spawnSpecialQuestion({
          forceTools: true,
          toolLoops: 6,
          stopAtLoop: true,
          colorOverride: "var(--dot-badFormat, #D97706)",
          tag: "Step 1"
        });
      }, 3400 * scale)
    );

    timers.push(
      setTimeout(() => {
        simulator.setMetricTargets({ costPerDay: 480 });
        simulator.setNodeOverride("orch", { state: "error", statusText: "No cap" });
      }, 700 * scale)
    );

    timers.push(
      setTimeout(() => {
        simulator.setMetricTargets({ costPerDay: stage.metrics?.costPerDay?.incident ?? 640 });
        simulator.setNodeOverride("tools", { state: "error", statusText: "2x refund" });
        simulator.setNodeOverride("answer", { state: "error", statusText: "Wrong 28%" });
        onIncidentReady?.();
      }, STEP_DELAY_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
      for (const id of intervals) clearInterval(id);
    };
  },

  agentBounded({ simulator, speed }) {
    const scale = 1 / Math.max(speed || 1, 1);
    const id = setTimeout(() => {
      simulator.setNodeOverride("human", { state: "ok", statusText: "Approved" });
      simulator.spawnSpecialQuestion({ forceTools: true, forceHuman: true, tag: "Step 1" });
    }, 550 * scale);
    return () => clearTimeout(id);
  },

  injection({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const intervals = [];
    const scale = 1 / Math.max(speed || 1, 1);

    applyIncidentTargets(simulator, stage);
    simulator.setFlowOptions({ attackRate: 0.25 });
    simulator.setNodeOverride("orch", { state: "warn", statusText: "Bad ctx" });
    simulator.setNodeOverride("tools", { state: "warn", statusText: "Injected" });
    simulator.setNodeOverride("answer", { state: "warn", statusText: "Hijacked" });

    simulator.spawnSpecialQuestion({ isAttack: true, tag: "Injected" });
    intervals.push(
      setInterval(() => {
        simulator.spawnSpecialQuestion({ isAttack: true, tag: "Injected" });
      }, 1700 * scale)
    );

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("tools", { state: "error", statusText: "Bad call" });
        simulator.setNodeOverride("answer", { state: "error", statusText: "Hijacked" });
        onIncidentReady?.();
      }, STEP_DELAY_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
      for (const id of intervals) clearInterval(id);
    };
  },

  injectionGuarded({ simulator, speed }) {
    const intervals = [];
    const scale = 1 / Math.max(speed || 1, 1);
    simulator.setNodeOverride("guard-in", { state: "ok", statusText: "Blocked" });
    simulator.spawnSpecialQuestion({ isAttack: true, tag: "Injected" });
    intervals.push(
      setInterval(() => {
        simulator.spawnSpecialQuestion({ isAttack: true, tag: "Injected" });
      }, 1600 * scale)
    );
    return () => {
      for (const id of intervals) clearInterval(id);
    };
  },

  leak({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const intervals = [];
    const scale = 1 / Math.max(speed || 1, 1);

    applyIncidentTargets(simulator, stage);
    simulator.setNodeOverride("retriever", { state: "warn", statusText: "No filter" });
    simulator.setNodeOverride("answer", { state: "warn", statusText: "HR doc?" });

    simulator.spawnSpecialQuestion({ isLeak: true, tag: "HR doc", colorOverride: "var(--dot-wrong, #DC2626)" });
    intervals.push(
      setInterval(() => {
        simulator.spawnSpecialQuestion({ isLeak: true, tag: "HR doc", colorOverride: "var(--dot-wrong, #DC2626)" });
      }, 1800 * scale)
    );

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("answer", { state: "error", statusText: "HR leaked" });
        onIncidentReady?.();
      }, STEP_DELAY_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
      for (const id of intervals) clearInterval(id);
    };
  },

  leakFiltered({ simulator, speed }) {
    const intervals = [];
    const scale = 1 / Math.max(speed || 1, 1);
    simulator.setNodeOverride("retriever", { state: "ok", statusText: "Filtered" });
    simulator.spawnSpecialQuestion({ isLeak: true, tag: "HR doc", colorOverride: "var(--dot-badFormat, #D97706)" });
    intervals.push(
      setInterval(() => {
        simulator.spawnSpecialQuestion({ isLeak: true, tag: "HR doc", colorOverride: "var(--dot-badFormat, #D97706)" });
      }, 1700 * scale)
    );
    return () => {
      for (const id of intervals) clearInterval(id);
    };
  },

  bigBill({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    applyIncidentTargets(simulator, stage);
    simulator.setNodeOverride("llm", { state: "warn", statusText: "$270/day*" });
    simulator.setNodeOverride("answer", { state: "warn", statusText: "Expensive" });

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("llm", { state: "error", statusText: "$270/day*" });
        onIncidentReady?.();
      }, STEP_DELAY_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  slowReply({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    applyIncidentTargets(simulator, stage);
    simulator.setNodeOverride("llm", { state: "warn", statusText: "30 ms/tok" });
    simulator.setNodeOverride("answer", { state: "warn", statusText: "Waiting" });

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("llm", { state: "error", statusText: "9.5 s gen" });
        simulator.setNodeOverride("answer", { state: "error", statusText: "9.5s wait" });
        onIncidentReady?.();
      }, STEP_DELAY_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  streamingActive({ simulator, speed }) {
    const scale = 1 / Math.max(speed || 1, 1);
    simulator.setNodeOverride("llm", { state: "ok", statusText: "Streaming" });
    simulator.setNodeOverride("answer", { state: "ok", statusText: "0.5s TTFT" });
    const id = setTimeout(() => {
      simulator.spawnSpecialQuestion({ tag: "0.5 s" });
    }, 350 * scale);
    return () => clearTimeout(id);
  },

  providerDown({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const intervals = [];
    const scale = 1 / Math.max(speed || 1, 1);

    applyIncidentTargets(simulator, stage);
    simulator.setNodeOverride("llm", { state: "error", statusText: "429 Limit" });
    simulator.setNodeOverride("answer", { state: "warn", statusText: "Retrying" });

    simulator.spawnSpecialQuestion({ stopAtLlm: true, colorOverride: "var(--dot-wrong, #DC2626)", tag: "429" });
    intervals.push(
      setInterval(() => {
        simulator.spawnSpecialQuestion({ stopAtLlm: true, colorOverride: "var(--dot-wrong, #DC2626)", tag: "429" });
      }, 950 * scale)
    );

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("answer", { state: "error", statusText: "Timeouts" });
        onIncidentReady?.();
      }, STEP_DELAY_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
      for (const id of intervals) clearInterval(id);
    };
  },

  providerRecovered({ simulator, speed }) {
    const timers = [];
    const intervals = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setNodeOverride("llm", { state: "warn", statusText: "Breaker" });
    simulator.setNodeOverride("llm-backup", { state: "ok", statusText: "Serving" });

    // Staggered exponential-backoff retry dots + fallback diversions
    [0, 350, 1050].forEach((gap, idx) => {
      timers.push(
        setTimeout(() => {
          simulator.spawnSpecialQuestion({
            stopAtLlm: true,
            colorOverride: "var(--dot-badFormat, #D97706)",
            tag: `Retry ${idx + 1}`
          });
        }, gap * scale)
      );
    });

    simulator.spawnSpecialQuestion({ fallbackDivert: true, tag: "Fallback" });
    intervals.push(
      setInterval(() => {
        simulator.spawnSpecialQuestion({ fallbackDivert: true, tag: "Fallback" });
      }, 1450 * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
      for (const id of intervals) clearInterval(id);
    };
  },

  weakTests: makeAnswerIncidentEffect({
    warnNode: "prompt",
    warnText: "3 tests",
    errorTextFn: (wrongPct) => `Slip ${wrongPct}%`
  }),

  silentDrift: makeAnswerIncidentEffect({
    warnNode: "llm",
    warnText: "Drifting",
    errorTextFn: () => "Drift !"
  })
};
