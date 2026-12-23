import { buildIngestionPath, buildOnlinePath } from "./flows.js?v=4";
import { OUTCOME_COLORS, OutcomeModel } from "./outcomes.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const EDGE_TRAVEL_MS = 450;
const DOT_RADIUS = 5.5;
const INGESTION_DEFAULT_RATE = 0.7;

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getMaxDots() {
  return window.innerWidth < 700 ? 25 : 40;
}

export class TrafficSimulator {
  constructor(graph, dotsLayer, onMetrics) {
    this.graph = graph;
    this.dotsLayer = dotsLayer;
    this.onMetrics = onMetrics;
    this.outcomes = new OutcomeModel();

    this.running = false;
    this.frozen = false;
    this.paused = false;
    this.rate = 3;
    this.speed = 1;

    this.flowOpts = {
      toolShare: 0,
      skipRetrieval: 0,
      cacheHit: 0,
      easyShare: 0,
      riskyShare: 0,
      attackRate: 0,
      accessFilter: false,
      ingestionRate: INGESTION_DEFAULT_RATE
    };

    this.dots = [];
    this.nodeOverrides = new Map();

    this._rafId = null;
    this._lastFrame = 0;
    this._spawnAcc = 0;
    this._ingestAcc = 0;
    this._lastMetricsUpdate = 0;
  }

  start(rate = 3) {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this.rate = rate;
    this.running = true;
    this.frozen = false;
    this.paused = false;
    this._spawnAcc = 0;
    this._ingestAcc = 0;
    this._lastMetricsUpdate = 0;
    this._lastFrame = performance.now();
    this._loop(this._lastFrame);
  }

  setRate(rate) {
    this.rate = Math.max(0, Number(rate) || 0);
  }

  setSpeed(speed) {
    this.speed = Math.max(0.25, Number(speed) || 1);
  }

  setFlowOptions(opts = {}) {
    this.flowOpts = { ...this.flowOpts, ...opts };
  }

  setOutcomeTarget(probs, { instant = false } = {}) {
    this.outcomes.setOutcomeTarget(probs, { instant, now: performance.now() });
  }

  setMetricTargets(metrics, { instant = false } = {}) {
    this.outcomes.setMetricTargets(metrics, { instant, now: performance.now() });
  }

  freeze() {
    this.frozen = true;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  pause() {
    if (!this.running || this.paused) return;
    this.paused = true;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  resume() {
    if (!this.running || !this.paused) return;
    this.paused = false;
    this._lastFrame = performance.now();
    if (!this.frozen && !this._rafId) {
      this._loop(this._lastFrame);
    }
  }

  stop() {
    this.running = false;
    this.frozen = false;
    this.paused = false;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this.clearDots();
    this.outcomes.reset();
    this.clearOverrides();
    this._emitMetrics(performance.now());
  }

  clearDots() {
    for (const dot of this.dots) {
      dot.el.remove();
      dot.tagEl?.remove();
    }
    this.dotsLayer.innerHTML = "";
    this.dots = [];
  }

  setNodeOverride(nodeId, override) {
    this.nodeOverrides.set(nodeId, override);
  }

  clearOverrides() {
    this.nodeOverrides.clear();
  }

  syncDotsToUpdatedPaths() {
    for (const dot of this.dots) {
      if (dot.fading || !dot.pathEl || !dot.pathEl.isConnected) continue;
      const len = dot.pathEl.getTotalLength();
      if (len > 0) dot.totalLen = len;
      if (dot.progress >= 0) {
        this._positionDot(dot);
      }
    }
  }

  spawnSpecialQuestion({
    isAttack = false,
    isLeak = false,
    forceTools = false,
    forceHuman = false,
    toolLoops = 1,
    stopAtLoop = false,
    fallbackDivert = false,
    stopAtLlm = false,
    delayMs = 0,
    colorOverride = null,
    tag = null
  } = {}) {
    if (this.dots.length >= getMaxDots()) return;
    this._spawnQuestionDot(performance.now(), {
      isAttack,
      isLeak,
      forceTools,
      forceHuman,
      toolLoops,
      stopAtLoop,
      fallbackDivert,
      stopAtLlm,
      delayMs,
      colorOverride,
      tag
    });
  }

  spawnIngestionBurst(count = 4) {
    const visible = new Set(this.graph.nodeElements.keys());
    const hops = buildIngestionPath(visible, this.graph.getTopologyEdges());
    if (!hops.length) return;
    for (let i = 0; i < count; i++) {
      if (this.dots.length >= getMaxDots()) break;
      this._spawnDotFromHops(hops, {
        color: OUTCOME_COLORS.ingestion,
        isIngestion: true,
        progress: -i * 0.22
      });
    }
  }

  _loop(now) {
    if (!this.running || this.frozen || this.paused) return;

    const rawDt = Math.min(now - this._lastFrame, 100);
    this._lastFrame = now;
    const dt = rawDt * this.speed;

    const maxDots = getMaxDots();
    if (this.rate > 0 && this.graph.nodeElements.has("user")) {
      const effectiveRate = prefersReducedMotion() ? Math.min(this.rate, 3.5) : this.rate;
      const intervalMs = 1000 / effectiveRate;
      this._spawnAcc += dt;
      while (this._spawnAcc >= intervalMs) {
        this._spawnAcc -= intervalMs;
        if (this.dots.length < maxDots) {
          const isAttack = (this.flowOpts.attackRate || 0) > 0 && Math.random() < this.flowOpts.attackRate;
          this._spawnQuestionDot(now, { isAttack });
        }
      }
    }

    if (this.graph.nodeElements.has("docs") && this.graph.nodeElements.has("vdb")) {
      const ingRate = this.flowOpts.ingestionRate ?? INGESTION_DEFAULT_RATE;
      if (ingRate > 0) {
        const ingInterval = 1000 / ingRate;
        this._ingestAcc += dt;
        while (this._ingestAcc >= ingInterval) {
          this._ingestAcc -= ingInterval;
          if (this.dots.length < maxDots) {
            const visible = new Set(this.graph.nodeElements.keys());
            const hops = buildIngestionPath(visible, this.graph.getTopologyEdges());
            if (hops.length) {
              this._spawnDotFromHops(hops, { color: OUTCOME_COLORS.ingestion, isIngestion: true });
            }
          }
        }
      }
    }

    const travelDuration = prefersReducedMotion() ? EDGE_TRAVEL_MS * 1.6 : EDGE_TRAVEL_MS;
    const nextDots = [];

    for (const dot of this.dots) {
      if (dot.fading) {
        dot.fadeElapsed += dt;
        const opacity = Math.max(0, 1 - dot.fadeElapsed / 320);
        dot.el.setAttribute("opacity", opacity.toFixed(2));
        if (dot.tagEl) dot.tagEl.setAttribute("opacity", opacity.toFixed(2));
        if (opacity <= 0) {
          dot.el.remove();
          dot.tagEl?.remove();
        } else {
          nextDots.push(dot);
        }
        continue;
      }

      if (dot.progress < 0) {
        dot.progress += dt / travelDuration;
        nextDots.push(dot);
        continue;
      }

      dot.progress += dt / travelDuration;
      if (dot.progress >= 1) {
        const continued = this._advanceDotHop(dot, now);
        if (continued) nextDots.push(dot);
      } else {
        this._positionDot(dot);
        nextDots.push(dot);
      }
    }

    this.dots = nextDots;

    if (now - this._lastMetricsUpdate >= 180) {
      this._lastMetricsUpdate = now;
      this._updateStatusAndMetrics(now);
    }

    this._rafId = requestAnimationFrame((t) => this._loop(t));
  }

  _spawnQuestionDot(
    now,
    {
      isAttack = false,
      isLeak = false,
      forceTools = false,
      forceHuman = false,
      toolLoops = 1,
      stopAtLoop = false,
      fallbackDivert = false,
      stopAtLlm = false,
      delayMs = 0,
      colorOverride = null,
      tag = null
    } = {}
  ) {
    const visible = new Set(this.graph.nodeElements.keys());
    const edges = this.graph.getTopologyEdges();
    const plan = buildOnlinePath(visible, edges, {
      ...this.flowOpts,
      isAttack,
      isLeak,
      forceTools,
      forceHuman,
      toolLoops,
      stopAtLoop,
      fallbackDivert,
      stopAtLlm
    });
    if (!plan.hops || !plan.hops.length) return;

    this._spawnDotFromHops(plan.hops, {
      color: colorOverride || OUTCOME_COLORS.question,
      terminalNode: plan.terminalNode,
      outcomeHint: plan.outcomeHint,
      isAttack: Boolean(plan.isAttack),
      tag,
      progress: delayMs > 0 ? -(delayMs / EDGE_TRAVEL_MS) : 0
    });
  }

  _spawnDotFromHops(
    hops,
    {
      color = OUTCOME_COLORS.question,
      terminalNode = null,
      outcomeHint = null,
      isIngestion = false,
      isSecondary = false,
      isAttack = false,
      tag = null,
      progress = 0
    } = {}
  ) {
    const first = hops[0];
    const pathEl = this.graph.getEdgePath(first.from, first.to);
    if (!pathEl || !pathEl.isConnected) return null;
    const totalLen = pathEl.getTotalLength();
    if (!totalLen) return null;

    const el = document.createElementNS(SVG_NS, "circle");
    const cls = [
      "traffic-dot",
      isSecondary ? "is-secondary" : "",
      isAttack ? "is-attack" : ""
    ].filter(Boolean).join(" ");
    el.setAttribute("class", cls);
    el.setAttribute("r", String(isSecondary ? 4.2 : DOT_RADIUS));
    el.setAttribute("fill", color);
    el.setAttribute("opacity", "0.95");

    const initialTag = first.stepTag || tag;
    let tagEl = null;
    if (initialTag) {
      tagEl = document.createElementNS(SVG_NS, "text");
      tagEl.setAttribute("class", "dot-tag");
      tagEl.setAttribute("text-anchor", "middle");
      tagEl.textContent = initialTag;
    }

    const dot = {
      el,
      tagEl,
      baseTag: tag,
      hops,
      hopIndex: 0,
      pathEl,
      totalLen,
      reverse: Boolean(first.reverse),
      progress,
      color,
      terminalNode,
      outcomeHint,
      isIngestion,
      isSecondary,
      isAttack,
      tag,
      fading: false,
      fadeElapsed: 0
    };

    if (progress >= 0) this._positionDot(dot);
    this.dotsLayer.appendChild(el);
    if (tagEl) this.dotsLayer.appendChild(tagEl);
    this.dots.push(dot);

    if (Array.isArray(first.parallelSpokes) && first.parallelSpokes.length) {
      for (const sp of first.parallelSpokes) {
        this._spawnDotFromHops(
          [
            { from: sp.from, to: sp.to, reverse: false, isSpoke: true },
            { from: sp.from, to: sp.to, reverse: true, isSpoke: true }
          ],
          { color, isSecondary: true, isIngestion }
        );
      }
    }
    return dot;
  }

  _advanceDotHop(dot, now) {
    const nextIndex = dot.hopIndex + 1;
    if (nextIndex >= dot.hops.length) {
      return this._finishDot(dot, now);
    }

    const nextHop = dot.hops[nextIndex];
    const pathEl = this.graph.getEdgePath(nextHop.from, nextHop.to);
    if (!pathEl || !pathEl.isConnected) {
      dot.el.remove();
      dot.tagEl?.remove();
      return false;
    }

    const totalLen = pathEl.getTotalLength();
    if (!totalLen) {
      dot.el.remove();
      dot.tagEl?.remove();
      return false;
    }

    dot.hopIndex = nextIndex;
    dot.pathEl = pathEl;
    dot.totalLen = totalLen;
    dot.reverse = Boolean(nextHop.reverse);
    dot.progress = 0;

    const nextTag = nextHop.stepTag || dot.baseTag;
    if (nextTag) {
      if (!dot.tagEl) {
        dot.tagEl = document.createElementNS(SVG_NS, "text");
        dot.tagEl.setAttribute("class", "dot-tag");
        dot.tagEl.setAttribute("text-anchor", "middle");
        this.dotsLayer.appendChild(dot.tagEl);
      }
      dot.tagEl.textContent = nextTag;
    } else if (dot.tagEl) {
      dot.tagEl.textContent = "";
    }

    if (Array.isArray(nextHop.parallelSpokes) && nextHop.parallelSpokes.length) {
      for (const sp of nextHop.parallelSpokes) {
        if (this.dots.length < getMaxDots() + 6) {
          this._spawnDotFromHops(
            [
              { from: sp.from, to: sp.to, reverse: false, isSpoke: true },
              { from: sp.from, to: sp.to, reverse: true, isSpoke: true }
            ],
            { color: dot.color, isSecondary: true, isIngestion: dot.isIngestion }
          );
        }
      }
    }

    this._positionDot(dot);
    return true;
  }

  _finishDot(dot, now) {
    dot.fading = true;
    dot.fadeElapsed = 0;

    if (dot.isIngestion || dot.isSecondary) {
      return true;
    }

    const outcome = this.outcomes.pickOutcome(now, dot.outcomeHint);
    const color = OUTCOME_COLORS[outcome] || OUTCOME_COLORS.grounded;
    dot.color = color;
    dot.el.setAttribute("fill", color);
    this.outcomes.recordOutcome(outcome);
    return true;
  }

  _positionDot(dot) {
    const clamped = Math.min(1, Math.max(0, dot.progress));
    const ratio = dot.reverse ? 1 - clamped : clamped;
    const pt = dot.pathEl.getPointAtLength(ratio * dot.totalLen);
    dot.el.setAttribute("cx", pt.x.toFixed(1));
    dot.el.setAttribute("cy", pt.y.toFixed(1));
    if (dot.tagEl) {
      dot.tagEl.setAttribute("x", pt.x.toFixed(1));
      dot.tagEl.setAttribute("y", (pt.y - 10).toFixed(1));
    }
  }

  _updateStatusAndMetrics(now) {
    const snapshot = this._emitMetrics(now);
    const wrongPct = snapshot.wrongPct;

    for (const nodeId of this.graph.nodeElements.keys()) {
      const override = this.nodeOverrides.get(nodeId);
      if (override) {
        this.graph.setNodeStatus(nodeId, override.state || "warn", override.statusText || "Alert");
        continue;
      }

      if (nodeId === "user") {
        this.graph.setNodeStatus(nodeId, "ok", "Active");
      } else if (nodeId === "answer" || nodeId === "llm-bare") {
        const st = wrongPct >= 30 ? "error" : wrongPct >= 15 ? "warn" : "ok";
        this.graph.setNodeStatus(nodeId, st, `Wrong ${wrongPct}%`);
      } else {
        this.graph.setNodeStatus(nodeId, "ok", "OK");
      }
    }
  }

  _emitMetrics(now) {
    const snapshot = this.outcomes.formatSnapshot(now);
    this.onMetrics?.(snapshot);
    return snapshot;
  }
}
