// Tunable timings (ms at 1x speed) for incident visual sequences
const OVERLOAD_STEP_MS = 1100;
const CRASH_STEP_MS = 2300;

export const effects = {
  /**
   * Stage 1: Traffic grows 5x -> server turns amber -> overloaded -> crashes ("Down").
   * Returns a cleanup function that clears pending timers.
   */
  serverOverload({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    // Step 1: Traffic spikes 5x (e.g. 3 -> 15 req/s)
    simulator.setRate(stage.traffic.incidentRate);
    simulator.setNodeOverride("server", {
      load: 0.78,
      state: "warn",
      statusText: "Busy"
    });
    simulator.setGlobalOverrides({ latencyMs: 420, errorPct: 8 });

    // Step 2: CPU hits 100%, latency spikes
    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("server", {
          load: 1.4,
          state: "error",
          statusText: "Overloaded"
        });
        simulator.setGlobalOverrides({ latencyMs: 2850, errorPct: 62 });
      }, OVERLOAD_STEP_MS * scale)
    );

    // Step 3: Server crashes, whole site is down -> show Incident popup
    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("server", {
          load: 2.0,
          crashed: true,
          state: "down",
          statusText: "Down"
        });
        simulator.setGlobalOverrides({ latencyMs: 3200, errorPct: 100 });
        if (onIncidentReady) onIncidentReady();
      }, CRASH_STEP_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 2: App tier stays healthy, single Database saturates on ~90% reads -> Down.
   */
  dbOverload({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setRate(stage.traffic.incidentRate);
    simulator.setNodeOverride("db", {
      load: 0.78,
      state: "warn",
      statusText: "Busy"
    });
    simulator.setGlobalOverrides({ latencyMs: 380, errorPct: 6 });

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("db", {
          load: 1.45,
          state: "error",
          statusText: "Overloaded"
        });
        simulator.setGlobalOverrides({ latencyMs: 2400, errorPct: 58 });
      }, OVERLOAD_STEP_MS * scale)
    );

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("db", {
          load: 2.0,
          crashed: true,
          state: "down",
          statusText: "Down"
        });
        simulator.setGlobalOverrides({ latencyMs: 3100, errorPct: 100 });
        if (onIncidentReady) onIncidentReady();
      }, CRASH_STEP_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 3: Replicas lag behind DB Primary, causing a stale profile read.
   */
  staleRead({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setRate(stage.traffic.incidentRate);
    simulator.setNodeOverride("replica1", {
      load: 0.72,
      state: "warn",
      statusText: "Lagging"
    });
    simulator.setNodeOverride("replica2", {
      load: 0.72,
      state: "warn",
      statusText: "Lagging"
    });

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("replica1", {
          load: 0.85,
          state: "error",
          statusText: "Stale read"
        });
        simulator.setGlobalOverrides({ latencyMs: 85, errorPct: 14 });
        if (onIncidentReady) onIncidentReady();
      }, 1500 * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 3 Fix Visual: Demonstrates Primary failure & Replica promotion (failover).
   */
  failoverDemo({ simulator, speed }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("db-primary", {
          load: 0,
          crashed: true,
          state: "down",
          statusText: "Down"
        });
        simulator.setNodeOverride("replica1", {
          load: 0.4,
          state: "promoted",
          statusText: "Promoted"
        });
      }, 1400 * scale)
    );

    timers.push(
      setTimeout(() => {
        simulator.clearOverrides();
      }, 3100 * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 4: Popular reads overwhelm both Read Replicas while app tier stays healthy.
   */
  cacheHotspot({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setRate(stage.traffic.incidentRate);
    for (const rep of ["replica1", "replica2"]) {
      simulator.setNodeOverride(rep, {
        load: 0.78,
        state: "warn",
        statusText: "Busy"
      });
    }
    simulator.setGlobalOverrides({ latencyMs: 360, errorPct: 5 });

    timers.push(
      setTimeout(() => {
        for (const rep of ["replica1", "replica2"]) {
          simulator.setNodeOverride(rep, {
            load: 1.45,
            state: "error",
            statusText: "Overloaded"
          });
        }
        simulator.setGlobalOverrides({ latencyMs: 2200, errorPct: 54 });
      }, OVERLOAD_STEP_MS * scale)
    );

    timers.push(
      setTimeout(() => {
        for (const rep of ["replica1", "replica2"]) {
          simulator.setNodeOverride(rep, {
            load: 2.0,
            crashed: true,
            state: "down",
            statusText: "Down"
          });
        }
        simulator.setGlobalOverrides({ latencyMs: 2950, errorPct: 92 });
        if (onIncidentReady) onIncidentReady();
      }, CRASH_STEP_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 5: Hot key TTL expires; concurrent misses stampede into DB replicas.
   */
  stampede({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setRate(stage.traffic.incidentRate);
    simulator.setHitRate(0.05);
    simulator.setNodeOverride("cache", {
      load: 0.72,
      state: "warn",
      statusText: "TTL Expired"
    });
    for (const rep of ["replica1", "replica2"]) {
      simulator.setNodeOverride(rep, {
        load: 0.8,
        state: "warn",
        statusText: "Busy"
      });
    }
    simulator.setGlobalOverrides({ latencyMs: 440, errorPct: 8 });

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("cache", {
          load: 0.85,
          state: "warn",
          statusText: "Stampede"
        });
        for (const rep of ["replica1", "replica2"]) {
          simulator.setNodeOverride(rep, {
            load: 1.5,
            state: "error",
            statusText: "Overloaded"
          });
        }
        simulator.setGlobalOverrides({ latencyMs: 2150, errorPct: 55 });
      }, OVERLOAD_STEP_MS * scale)
    );

    timers.push(
      setTimeout(() => {
        for (const rep of ["replica1", "replica2"]) {
          simulator.setNodeOverride(rep, {
            load: 2.0,
            crashed: true,
            state: "down",
            statusText: "Down"
          });
        }
        simulator.setGlobalOverrides({ latencyMs: 2800, errorPct: 88 });
        if (onIncidentReady) onIncidentReady();
      }, CRASH_STEP_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 5 Fix Visual: Cache acquires a per-key lock while one fill goes to DB.
   */
  stampedeCoalesce({ simulator, speed }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setHitRate(0.2);
    simulator.setNodeOverride("cache", {
      load: 0.35,
      state: "promoted",
      statusText: "Lock"
    });

    timers.push(
      setTimeout(() => {
        simulator.setHitRate(0.92);
        simulator.clearOverrides();
      }, 1600 * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 6: Write volume exceeds single DB Primary capacity while replicas stay idle/healthy.
   */
  writeOverload({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setRate(stage.traffic.incidentRate);
    simulator.setNodeOverride("db-primary", {
      load: 0.8,
      state: "warn",
      statusText: "Busy"
    });
    simulator.setGlobalOverrides({ latencyMs: 390, errorPct: 7 });

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("db-primary", {
          load: 1.5,
          state: "error",
          statusText: "Overloaded"
        });
        simulator.setGlobalOverrides({ latencyMs: 2300, errorPct: 48 });
      }, OVERLOAD_STEP_MS * scale)
    );

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("db-primary", {
          load: 2.0,
          crashed: true,
          state: "down",
          statusText: "Down"
        });
        simulator.setGlobalOverrides({ latencyMs: 2950, errorPct: 72 });
        if (onIncidentReady) onIncidentReady();
      }, CRASH_STEP_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 7: Adding a 4th shard with hash(key) mod N remaps ~75% of keys.
   */
  remapKeys({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setRate(stage.traffic.incidentRate);
    simulator.setHitRate(0.2);
    simulator.setNodeOverride("shard-router", {
      load: 0.78,
      state: "warn",
      statusText: "Mod 3 → 4"
    });
    for (const s of ["shard-a", "shard-b", "shard-c"]) {
      simulator.setNodeOverride(s, {
        load: 0.8,
        state: "warn",
        statusText: "Remapping"
      });
    }
    simulator.setGlobalOverrides({ latencyMs: 520, errorPct: 12 });

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("shard-router", {
          load: 1.15,
          state: "error",
          statusText: "75% moved"
        });
        for (const s of ["shard-a", "shard-b", "shard-c"]) {
          simulator.setNodeOverride(s, {
            load: 1.4,
            state: "error",
            statusText: "Miss storm"
          });
        }
        simulator.setGlobalOverrides({ latencyMs: 2450, errorPct: 64 });
        if (onIncidentReady) onIncidentReady();
      }, CRASH_STEP_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 8: Synchronous email + image resize blocks app servers during spikes.
   */
  slowRequests({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setRate(stage.traffic.incidentRate);
    simulator.setNodeOverride("lb", {
      load: 0.72,
      state: "warn",
      statusText: "Queued"
    });
    for (const app of ["app1", "app2", "app3"]) {
      simulator.setNodeOverride(app, {
        load: 0.82,
        state: "warn",
        statusText: "Blocked"
      });
    }
    simulator.setGlobalOverrides({ latencyMs: 1450, errorPct: 18 });

    timers.push(
      setTimeout(() => {
        for (const app of ["app1", "app2", "app3"]) {
          simulator.setNodeOverride(app, {
            load: 1.6,
            state: "error",
            statusText: "Overloaded"
          });
        }
        simulator.setGlobalOverrides({ latencyMs: 2900, errorPct: 54 });
      }, OVERLOAD_STEP_MS * scale)
    );

    timers.push(
      setTimeout(() => {
        for (const app of ["app1", "app2", "app3"]) {
          simulator.setNodeOverride(app, {
            load: 2.0,
            crashed: true,
            state: "down",
            statusText: "Timeout"
          });
        }
        simulator.setGlobalOverrides({ latencyMs: 3400, errorPct: 78 });
        if (onIncidentReady) onIncidentReady();
      }, CRASH_STEP_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 9: Lost ack causes redelivery and double-charging at Workers.
   */
  duplicateMessage({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setRate(stage.traffic.incidentRate);
    simulator.setNodeOverride("queue", {
      load: 0.72,
      state: "warn",
      statusText: "Ack lost"
    });
    simulator.setNodeOverride("workers", {
      load: 0.78,
      state: "warn",
      statusText: "Redelivering"
    });

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("workers", {
          load: 1.15,
          state: "error",
          statusText: "2x Charge!"
        });
        simulator.setGlobalOverrides({ latencyMs: 420, errorPct: 28 });
        if (onIncidentReady) onIncidentReady();
      }, 1700 * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 10: Network partition splits Shard A/B from Shard C/D.
   */
  partition({ simulator, graph, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setRate(stage.traffic.incidentRate);
    graph?.setPartitionOverlay(true);
    simulator.setNodeOverride("shard-c", {
      load: 0.8,
      state: "warn",
      statusText: "Split"
    });
    simulator.setNodeOverride("shard-d", {
      load: 0.8,
      state: "warn",
      statusText: "Split"
    });

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("shard-router", {
          load: 0.85,
          state: "warn",
          statusText: "Partitioned"
        });
        simulator.setNodeOverride("shard-c", {
          load: 1.2,
          state: "error",
          statusText: "Out of sync"
        });
        simulator.setNodeOverride("shard-d", {
          load: 1.2,
          state: "error",
          statusText: "Out of sync"
        });
        simulator.setGlobalOverrides({ latencyMs: 1100, errorPct: 45 });
        if (onIncidentReady) onIncidentReady();
      }, 1600 * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 11: Bot flood overwhelms Load Balancer and App Servers.
   */
  botFlood({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setRate(stage.traffic.incidentRate);
    simulator.setNodeOverride("clients", {
      load: 0.85,
      state: "warn",
      statusText: "Bot spike"
    });
    simulator.setNodeOverride("lb", {
      load: 0.85,
      state: "warn",
      statusText: "Busy"
    });
    simulator.setGlobalOverrides({ latencyMs: 580, errorPct: 14 });

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("lb", {
          load: 1.4,
          state: "error",
          statusText: "Overloaded"
        });
        for (const app of ["app1", "app2", "app3"]) {
          simulator.setNodeOverride(app, {
            load: 1.5,
            state: "error",
            statusText: "Overloaded"
          });
        }
        simulator.setGlobalOverrides({ latencyMs: 2650, errorPct: 58 });
      }, OVERLOAD_STEP_MS * scale)
    );

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("lb", {
          load: 1.8,
          crashed: true,
          state: "down",
          statusText: "Flooded"
        });
        for (const app of ["app1", "app2", "app3"]) {
          simulator.setNodeOverride(app, {
            load: 1.9,
            crashed: true,
            state: "down",
            statusText: "Down"
          });
        }
        simulator.setGlobalOverrides({ latencyMs: 3600, errorPct: 90 });
        if (onIncidentReady) onIncidentReady();
      }, CRASH_STEP_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 12: Slow 3rd-party Payment API causes thread pileup & retry storm.
   */
  slowDependency({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setRate(stage.traffic.incidentRate);
    simulator.setNodeOverride("payment-api", {
      load: 1.3,
      state: "error",
      statusText: "Slow (5s)"
    });
    for (const app of ["app1", "app2"]) {
      simulator.setNodeOverride(app, {
        load: 0.85,
        state: "warn",
        statusText: "Waiting"
      });
    }
    simulator.setGlobalOverrides({ latencyMs: 1800, errorPct: 22 });

    timers.push(
      setTimeout(() => {
        for (const app of ["app1", "app2", "app3"]) {
          simulator.setNodeOverride(app, {
            load: 1.7,
            state: "error",
            statusText: "Retry storm"
          });
        }
        simulator.setGlobalOverrides({ latencyMs: 3400, errorPct: 60 });
      }, OVERLOAD_STEP_MS * scale)
    );

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("payment-api", {
          load: 2.0,
          crashed: true,
          state: "down",
          statusText: "Timeout"
        });
        for (const app of ["app1", "app2", "app3"]) {
          simulator.setNodeOverride(app, {
            load: 2.0,
            crashed: true,
            state: "down",
            statusText: "Stalled"
          });
        }
        simulator.setGlobalOverrides({ latencyMs: 4500, errorPct: 84 });
        if (onIncidentReady) onIncidentReady();
      }, CRASH_STEP_MS * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 12 Fix Visual: Circuit Breaker cycles Closed -> Open (Fallback) -> Half-Open -> Closed.
   */
  circuitBreakerCycle({ simulator, speed }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setCircuitBreakerState("open");
    simulator.setNodeOverride("payment-api", {
      load: 0.2,
      state: "warn",
      statusText: "CB: Open"
    });

    timers.push(
      setTimeout(() => {
        simulator.setCircuitBreakerState("half-open");
        simulator.setNodeOverride("payment-api", {
          load: 0.3,
          state: "promoted",
          statusText: "Half-Open"
        });
      }, 1500 * scale)
    );

    timers.push(
      setTimeout(() => {
        simulator.setCircuitBreakerState("closed");
        simulator.clearOverrides();
      }, 3100 * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  },

  /**
   * Stage 13: Origin is healthy, but cross-continent distance slows static files for Global Users.
   */
  farAwayLatency({ simulator, stage, speed, onIncidentReady }) {
    const timers = [];
    const scale = 1 / Math.max(speed || 1, 1);

    simulator.setRate(stage.traffic.incidentRate);
    simulator.setNodeOverride("clients-far", {
      load: 0.72,
      state: "warn",
      statusText: "150ms+ RTT"
    });
    simulator.setGlobalOverrides({ latencyMs: 340, errorPct: 0 });

    timers.push(
      setTimeout(() => {
        simulator.setNodeOverride("clients-far", {
          load: 0.92,
          state: "error",
          statusText: "Slow assets"
        });
        simulator.setGlobalOverrides({ latencyMs: 820, errorPct: 0 });
        if (onIncidentReady) onIncidentReady();
      }, 1700 * scale)
    );

    return () => {
      for (const id of timers) clearTimeout(id);
    };
  }
};
