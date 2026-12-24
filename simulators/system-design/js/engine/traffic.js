import { MASTER_NODES } from "./graph.js";

const SVG_NS = "http://www.w3.org/2000/svg";

// Tunable simulation constants
const BASE_LATENCY_MS = 40;
const EDGE_TRAVEL_MS = 620;
const LOAD_WINDOW_MS = 1200;
const DOT_RADIUS = 6;

const COLORS = {
  normal: "var(--dot-normal, #2563EB)",
  cache: "var(--dot-cache, #16A34A)",
  write: "var(--dot-write, #0D9488)",
  static: "var(--dot-static, #64748B)",
  warn: "var(--dot-warn, #F59E0B)",
  error: "var(--dot-error, #DC2626)"
};

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export class TrafficSimulator {
  constructor(graph, dotsLayer, onMetrics) {
    this.graph = graph;
    this.dotsLayer = dotsLayer;
    this.onMetrics = onMetrics;

    this.running = false;
    this.frozen = false;
    this.paused = false;
    this.rate = 0; // req/s
    this.speed = 1; // 1x or 2x
    this.readRatio = 0.9; // 90% reads, 10% writes when replicas exist
    this.hitRate = 0.8; // 80% cache hit rate when cache exists
    this.readYourWrites = false;
    this.asyncRate = 0; // probability app server enqueues background job
    this.dedupeEnabled = false;
    this.capMode = null; // null | "cp" | "ap"
    this.rateLimitActive = false;
    this.paymentCallRate = 0;
    this.circuitBreakerState = "closed"; // "closed" | "open" | "half-open"
    this.cdnHitRate = 0.65;
    this._recentWriterPending = false;

    this.dots = [];
    this.arrivals = new Map(); // nodeId -> timestamps[]
    this.recentOutcomes = []; // { t, ok }
    this.rrIndex = new Map(); // nodeId -> round-robin index
    this.nodeOverrides = new Map(); // nodeId -> { load?, crashed?, statusText?, state? }
    this.latencyOverride = null;
    this.errorOverride = null;

    this._rafId = null;
    this._lastFrame = 0;
    this._spawnAcc = 0;
    this._farSpawnAcc = 0;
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
    this._farSpawnAcc = 0;
    this._lastMetricsUpdate = 0;
    this._lastFrame = performance.now();
    this._loop(this._lastFrame);
  }

  setRate(rate) {
    this.rate = rate;
  }

  setSpeed(speed) {
    this.speed = speed;
  }

  setReadRatio(ratio) {
    this.readRatio = ratio;
  }

  setHitRate(rate) {
    this.hitRate = rate;
  }

  setReadYourWrites(enabled) {
    this.readYourWrites = Boolean(enabled);
    if (!enabled) this._recentWriterPending = false;
  }

  setAsyncRate(rate) {
    this.asyncRate = Math.max(0, Math.min(1, Number(rate) || 0));
  }

  setDedupeEnabled(enabled) {
    this.dedupeEnabled = Boolean(enabled);
  }

  setCapMode(mode) {
    this.capMode = mode;
  }

  setRateLimitActive(enabled) {
    this.rateLimitActive = Boolean(enabled);
  }

  setPaymentCallRate(rate) {
    this.paymentCallRate = Math.max(0, Math.min(1, Number(rate) || 0));
  }

  setCircuitBreakerState(cbState) {
    this.circuitBreakerState = cbState || "closed";
  }

  setCdnHitRate(rate) {
    this.cdnHitRate = Math.max(0, Math.min(1, Number(rate) || 0));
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
    this.arrivals.clear();
    this.recentOutcomes = [];
    this.clearOverrides();
    this.onMetrics({ rps: 0, latencyMs: BASE_LATENCY_MS, errorPct: 0 });
  }

  clearDots() {
    for (const dot of this.dots) {
      dot.el.remove();
    }
    this.dotsLayer.innerHTML = "";
    this.dots = [];
  }

  setNodeOverride(nodeId, override) {
    this.nodeOverrides.set(nodeId, override);
  }

  clearOverrides() {
    this.nodeOverrides.clear();
    this.latencyOverride = null;
    this.errorOverride = null;
  }

  setGlobalOverrides({ latencyMs = null, errorPct = null } = {}) {
    this.latencyOverride = latencyMs;
    this.errorOverride = errorPct;
  }

  _loop(now) {
    if (!this.running || this.frozen || this.paused) return;

    const rawDt = Math.min(now - this._lastFrame, 100);
    this._lastFrame = now;
    const dt = rawDt * this.speed;

    // Spawn new dots from clients and far-region clients
    if (this.rate > 0 && this.graph.nodeElements.has("clients")) {
      const effectiveRate = prefersReducedMotion() ? Math.min(this.rate, 4) : this.rate;
      const intervalMs = 1000 / effectiveRate;
      this._spawnAcc += dt;
      while (this._spawnAcc >= intervalMs) {
        this._spawnAcc -= intervalMs;
        this._spawnFrom("clients", now);
      }
      if (this.graph.nodeElements.has("clients-far")) {
        const farIntervalMs = 1000 / Math.max(1.5, effectiveRate * 0.45);
        this._farSpawnAcc += dt;
        while (this._farSpawnAcc >= farIntervalMs) {
          this._farSpawnAcc -= farIntervalMs;
          this._spawnFrom("clients-far", now);
        }
      }
    }

    // Advance dots
    const travelDuration = prefersReducedMotion() ? EDGE_TRAVEL_MS * 1.6 : EDGE_TRAVEL_MS;
    const nextDots = [];

    for (const dot of this.dots) {
      if (dot.fading) {
        dot.fadeElapsed += dt;
        const opacity = Math.max(0, 1 - dot.fadeElapsed / 320);
        dot.el.setAttribute("opacity", opacity.toFixed(2));
        if (opacity <= 0) {
          dot.el.remove();
        } else {
          nextDots.push(dot);
        }
        continue;
      }

      dot.progress += dt / travelDuration;
      if (dot.progress >= 1) {
        const continued = this._handleArrival(dot, now);
        if (continued) {
          nextDots.push(dot);
        }
      } else {
        this._syncDotColor(dot, now);
        this._positionDot(dot);
        nextDots.push(dot);
      }
    }

    this.dots = nextDots;

    // Update node statuses & meters periodically
    if (now - this._lastMetricsUpdate >= 180) {
      this._lastMetricsUpdate = now;
      this._updateLoadsAndMeters(now);
    }

    this._rafId = requestAnimationFrame((t) => this._loop(t));
  }

  _spawnFrom(nodeId, now) {
    const hasDatabase =
      this.graph.nodeElements.has("db-primary") || this.graph.nodeElements.has("shard-router");
    const isFarClient = nodeId === "clients-far";
    const isStaticAsset = isFarClient && Math.random() < this.cdnHitRate;
    const isWrite = !isStaticAsset && hasDatabase && Math.random() >= this.readRatio;
    let isRecentWriterRead = false;
    if (isWrite && this.readYourWrites) {
      this._recentWriterPending = true;
    } else if (!isStaticAsset && !isWrite && this.readYourWrites && this._recentWriterPending) {
      isRecentWriterRead = true;
      this._recentWriterPending = false;
    }

    const nextId = this._pickNextNode(nodeId, isWrite, isRecentWriterRead);
    if (!nextId) return;
    const pathEl = this.graph.getEdgePath(nodeId, nextId);
    if (!pathEl || !pathEl.isConnected) return;
    const totalLen = pathEl.getTotalLength();
    if (!totalLen) return;

    const baseColor = isStaticAsset
      ? COLORS.static
      : isWrite
        ? COLORS.write
        : COLORS.normal;
    const el = document.createElementNS(SVG_NS, "circle");
    el.setAttribute("class", "traffic-dot");
    el.setAttribute("r", String(DOT_RADIUS));
    el.setAttribute("fill", baseColor);
    el.setAttribute("opacity", "0.95");

    const dot = {
      el,
      fromId: nodeId,
      toId: nextId,
      pathEl,
      totalLen,
      progress: 0,
      color: baseColor,
      isWrite,
      isStaticAsset,
      isRecentWriterRead,
      isReplication: false,
      isCacheFill: false,
      isCacheMiss: false,
      reverse: false,
      fading: false,
      fadeElapsed: 0
    };
    this._syncDotColor(dot, now);
    this._positionDot(dot);
    this.dotsLayer.appendChild(el);
    this.dots.push(dot);
  }

  _spawnCacheFill(appId, now) {
    const pathEl = this.graph.getEdgePath(appId, "cache");
    if (!pathEl || !pathEl.isConnected) return;
    const totalLen = pathEl.getTotalLength();
    if (!totalLen) return;

    const el = document.createElementNS(SVG_NS, "circle");
    el.setAttribute("class", "traffic-dot is-secondary");
    el.setAttribute("r", "4.5");
    el.setAttribute("fill", COLORS.cache);
    el.setAttribute("opacity", "0.95");

    const dot = {
      el,
      fromId: appId,
      toId: "cache",
      pathEl,
      totalLen,
      progress: 0,
      color: COLORS.cache,
      isWrite: false,
      isRecentWriterRead: false,
      isReplication: false,
      isCacheFill: true,
      isCacheMiss: false,
      reverse: false,
      fading: false,
      fadeElapsed: 0
    };
    this._positionDot(dot);
    this.dotsLayer.appendChild(el);
    this.dots.push(dot);
  }

  _spawnAsyncJob(fromAppId, now) {
    const pathEl = this.graph.getEdgePath(fromAppId, "queue");
    if (!pathEl || !pathEl.isConnected) return;
    const totalLen = pathEl.getTotalLength();
    if (!totalLen) return;

    const el = document.createElementNS(SVG_NS, "circle");
    el.setAttribute("class", "traffic-dot is-secondary");
    el.setAttribute("r", "4.5");
    el.setAttribute("fill", COLORS.write);
    el.setAttribute("opacity", "0.95");

    const dot = {
      el,
      fromId: fromAppId,
      toId: "queue",
      pathEl,
      totalLen,
      progress: 0,
      color: COLORS.write,
      isWrite: true,
      isRecentWriterRead: false,
      isReplication: false,
      isCacheFill: false,
      isCacheMiss: false,
      isAsyncJob: true,
      reverse: false,
      fading: false,
      fadeElapsed: 0
    };
    this._positionDot(dot);
    this.dotsLayer.appendChild(el);
    this.dots.push(dot);
  }

  _spawnDedupeCheck(now) {
    const pathEl = this.graph.getEdgePath("workers", "processed-ids");
    if (!pathEl || !pathEl.isConnected) return;
    const totalLen = pathEl.getTotalLength();
    if (!totalLen) return;

    const el = document.createElementNS(SVG_NS, "circle");
    el.setAttribute("class", "traffic-dot is-secondary");
    el.setAttribute("r", "4.5");
    el.setAttribute("fill", COLORS.cache);
    el.setAttribute("opacity", "0.95");

    const dot = {
      el,
      fromId: "workers",
      toId: "processed-ids",
      pathEl,
      totalLen,
      progress: 0,
      color: COLORS.cache,
      isWrite: false,
      isRecentWriterRead: false,
      isReplication: false,
      isCacheFill: false,
      isCacheMiss: false,
      isAsyncJob: false,
      isSideCheck: true,
      reverse: false,
      fading: false,
      fadeElapsed: 0
    };
    this._positionDot(dot);
    this.dotsLayer.appendChild(el);
    this.dots.push(dot);
  }

  _spawnPaymentCall(fromAppId, now) {
    const pathEl = this.graph.getEdgePath(fromAppId, "payment-api");
    if (!pathEl || !pathEl.isConnected) return;
    const totalLen = pathEl.getTotalLength();
    if (!totalLen) return;

    const el = document.createElementNS(SVG_NS, "circle");
    el.setAttribute("class", "traffic-dot is-secondary");
    el.setAttribute("r", "4.5");
    el.setAttribute("fill", COLORS.write);
    el.setAttribute("opacity", "0.95");

    const dot = {
      el,
      fromId: fromAppId,
      toId: "payment-api",
      pathEl,
      totalLen,
      progress: 0,
      color: COLORS.write,
      isWrite: true,
      isRecentWriterRead: false,
      isReplication: false,
      isCacheFill: false,
      isCacheMiss: false,
      isAsyncJob: false,
      isSideCheck: true,
      reverse: false,
      fading: false,
      fadeElapsed: 0
    };
    this._syncDotColor(dot, now);
    this._positionDot(dot);
    this.dotsLayer.appendChild(el);
    this.dots.push(dot);
  }

  _spawnReplication(fromId, toId, now) {
    const pathEl = this.graph.getEdgePath(fromId, toId);
    if (!pathEl || !pathEl.isConnected) return;
    const totalLen = pathEl.getTotalLength();
    if (!totalLen) return;

    const el = document.createElementNS(SVG_NS, "circle");
    el.setAttribute("class", "traffic-dot is-secondary");
    el.setAttribute("r", "4.5");
    el.setAttribute("fill", COLORS.write);
    el.setAttribute("opacity", "0.9");

    const dot = {
      el,
      fromId,
      toId,
      pathEl,
      totalLen,
      progress: 0,
      color: COLORS.write,
      isWrite: true,
      isReplication: true,
      fading: false,
      fadeElapsed: 0
    };
    this._positionDot(dot);
    this.dotsLayer.appendChild(el);
    this.dots.push(dot);
  }

  _syncDotColor(dot, now) {
    if (dot.isReplication || dot.isCacheFill || dot.isSideCheck) return;
    const override = this.nodeOverrides.get(dot.toId);
    const load = this._getNodeLoad(dot.toId, now);
    let nextColor = dot.isStaticAsset
      ? COLORS.static
      : dot.isWrite
        ? COLORS.write
        : COLORS.normal;
    if (override?.crashed || load > 1.0) {
      nextColor = COLORS.error;
    } else if (load >= 0.65) {
      nextColor = COLORS.warn;
    }
    if (dot.color !== nextColor) {
      dot.color = nextColor;
      dot.el.setAttribute("fill", nextColor);
    }
  }

  _positionDot(dot) {
    const clamped = Math.min(1, Math.max(0, dot.progress));
    const ratio = dot.reverse ? 1 - clamped : clamped;
    const pt = dot.pathEl.getPointAtLength(ratio * dot.totalLen);
    dot.el.setAttribute("cx", pt.x.toFixed(1));
    dot.el.setAttribute("cy", pt.y.toFixed(1));
  }

  _pickNextNode(nodeId, isWrite = false, isRecentWriterRead = false, isCacheMiss = false) {
    const targets = this.graph.getOutgoingEdges(nodeId);
    if (!targets.length) return null;
    if (targets.length === 1) return targets[0];

    // App servers route writes and recent-writer reads to DB Primary (or Shard Router), reads to Cache or Replicas
    if (nodeId.startsWith("app")) {
      if (targets.includes("db-primary")) {
        if (isWrite || isRecentWriterRead) return "db-primary";
        if (!isCacheMiss && targets.includes("cache")) return "cache";
        const replicas = targets.filter((t) => t.startsWith("replica"));
        if (replicas.length) {
          const idx = this.rrIndex.get(`${nodeId}-reads`) || 0;
          const picked = replicas[idx % replicas.length];
          this.rrIndex.set(`${nodeId}-reads`, (idx + 1) % replicas.length);
          return picked;
        }
      }
      if (targets.includes("shard-router")) {
        if (isWrite || isCacheMiss) return "shard-router";
        if (targets.includes("cache")) return "cache";
        return "shard-router";
      }
    }

    // Shard router picks a shard by hash(key) mod N
    if (nodeId === "shard-router") {
      const hashKey = Math.floor(Math.random() * 10000);
      return targets[hashKey % targets.length];
    }

    // Round-robin for load balancer, cache -> replicas, or multi-target fanout
    const idx = this.rrIndex.get(nodeId) || 0;
    const picked = targets[idx % targets.length];
    this.rrIndex.set(nodeId, (idx + 1) % targets.length);
    return picked;
  }

  _recordArrival(nodeId, now) {
    const list = this.arrivals.get(nodeId) || [];
    list.push(now);
    const cutoff = now - LOAD_WINDOW_MS;
    while (list.length && list[0] < cutoff) list.shift();
    this.arrivals.set(nodeId, list);
  }

  _getNodeLoad(nodeId, now) {
    const override = this.nodeOverrides.get(nodeId);
    if (override && typeof override.load === "number") {
      return override.load;
    }
    const spec = MASTER_NODES[nodeId];
    if (!spec) return 0;
    const list = this.arrivals.get(nodeId) || [];
    const cutoff = now - LOAD_WINDOW_MS;
    const recentCount = list.filter((t) => t >= cutoff).length;
    const rps = (recentCount * 1000) / LOAD_WINDOW_MS;
    return rps / spec.capacity;
  }

  _handleArrival(dot, now) {
    const nodeId = dot.toId;

    // Background replication, cache-fill, or side-check dots complete cleanly
    if (dot.isReplication || dot.isCacheFill || dot.isSideCheck) {
      dot.el.remove();
      return false;
    }

    // CDN Edge serves static assets directly near far-away users; dynamic requests continue to origin
    if (nodeId === "cdn" && dot.isStaticAsset) {
      this._recordArrival(nodeId, now);
      dot.el.setAttribute("fill", COLORS.static);
      dot.fading = true;
      dot.fadeElapsed = 0;
      this.recentOutcomes.push({ t: now, ok: true });
      return true;
    }

    // Rate limiting at API Gateway drops excess burst dots (HTTP 429)
    if (nodeId === "gateway" && this.rateLimitActive && Math.random() < 0.28) {
      this._recordArrival(nodeId, now);
      dot.el.setAttribute("fill", COLORS.error);
      dot.fading = true;
      dot.fadeElapsed = 0;
      this.recentOutcomes.push({ t: now, ok: true });
      return true;
    }

    // CAP partition behavior on partitioned shards (Shard C & Shard D)
    if ((nodeId === "shard-c" || nodeId === "shard-d") && this.capMode) {
      this._recordArrival(nodeId, now);
      if (this.capMode === "cp") {
        dot.el.setAttribute("fill", COLORS.error);
        dot.fading = true;
        dot.fadeElapsed = 0;
        this.recentOutcomes.push({ t: now, ok: false });
        return true;
      }
      if (this.capMode === "ap") {
        dot.el.setAttribute("fill", COLORS.warn);
        dot.fading = true;
        dot.fadeElapsed = 0;
        this.recentOutcomes.push({ t: now, ok: true });
        return true;
      }
    }

    // Async queue jobs flow directly Queue -> Workers without going to Cache/Shards
    if (dot.isAsyncJob && nodeId === "queue") {
      const workerPath = this.graph.getEdgePath("queue", "workers");
      if (!workerPath || !workerPath.isConnected) {
        dot.el.remove();
        return false;
      }
      const totalLen = workerPath.getTotalLength();
      if (!totalLen) {
        dot.el.remove();
        return false;
      }
      this._recordArrival("queue", now);
      dot.fromId = "queue";
      dot.toId = "workers";
      dot.pathEl = workerPath;
      dot.totalLen = totalLen;
      dot.progress = 0;
      this._positionDot(dot);
      return true;
    }

    if (dot.isAsyncJob && nodeId === "workers") {
      this._recordArrival("workers", now);
      if (this.dedupeEnabled && Math.random() < 0.45) {
        this._spawnDedupeCheck(now);
      }
      dot.el.remove();
      return false;
    }

    this._recordArrival(nodeId, now);

    const override = this.nodeOverrides.get(nodeId);
    const load = this._getNodeLoad(nodeId, now);
    const crashed = override?.crashed === true;

    // Check failure/drop when crashed or overloaded above capacity
    if (crashed || (load > 1.0 && Math.random() < Math.min(0.95, load - 0.85))) {
      dot.el.setAttribute("fill", COLORS.error);
      dot.fading = true;
      dot.fadeElapsed = 0;
      this.recentOutcomes.push({ t: now, ok: false });
      return true;
    }

    if (load >= 0.65) {
      dot.el.setAttribute("fill", COLORS.warn);
    }

    // App servers offload slow background work asynchronously to Message Queue
    if (nodeId.startsWith("app") && this.asyncRate > 0 && this.graph.getEdgePath(nodeId, "queue")) {
      if (Math.random() < this.asyncRate) {
        this._spawnAsyncJob(nodeId, now);
      }
    }

    // App servers call Payment API unless Circuit Breaker is Open
    if (
      (nodeId === "app1" || nodeId === "app2") &&
      this.paymentCallRate > 0 &&
      this.graph.getEdgePath(nodeId, "payment-api")
    ) {
      const rate =
        this.circuitBreakerState === "open"
          ? 0
          : this.circuitBreakerState === "half-open"
            ? this.paymentCallRate * 0.35
            : this.paymentCallRate;
      if (Math.random() < rate) {
        this._spawnPaymentCall(nodeId, now);
      }
    }

    // Returning cache-aside miss arrives back at its app server and routes directly to DB replica/shards
    if (dot.isCacheMiss && nodeId.startsWith("app")) {
      dot.reverse = false;
      const nextId = this._pickNextNode(nodeId, false, false, true);
      if (!nextId) {
        dot.el.remove();
        return false;
      }
      const nextPath = this.graph.getEdgePath(nodeId, nextId);
      const totalLen = nextPath?.isConnected ? nextPath.getTotalLength() : 0;
      if (!totalLen) {
        dot.el.remove();
        return false;
      }
      dot.fromId = nodeId;
      dot.toId = nextId;
      dot.pathEl = nextPath;
      dot.totalLen = totalLen;
      dot.progress = 0;
      this._positionDot(dot);
      return true;
    }

    // Cache node: hit stops green at cache; miss returns to app server (cache-aside) to fetch from DB
    if (nodeId === "cache") {
      if (Math.random() < this.hitRate) {
        dot.el.setAttribute("fill", COLORS.cache);
        dot.fading = true;
        dot.fadeElapsed = 0;
        this.recentOutcomes.push({ t: now, ok: true });
        return true;
      }
      const appId = dot.callerAppId || "app2";
      const backPath = this.graph.getEdgePath(appId, "cache");
      const totalLen = backPath?.isConnected ? backPath.getTotalLength() : 0;
      if (!totalLen) {
        dot.el.remove();
        return false;
      }
      dot.isCacheMiss = true;
      dot.reverse = true;
      dot.fromId = "cache";
      dot.toId = appId;
      dot.pathEl = backPath;
      dot.totalLen = totalLen;
      dot.progress = 0;
      this._positionDot(dot);
      return true;
    }

    // When a write hits DB Primary, replicate to connected Read Replicas
    if (nodeId === "db-primary") {
      if (dot.isWrite) {
        const replicas = this.graph.getOutgoingEdges("db-primary");
        for (const repId of replicas) {
          this._spawnReplication("db-primary", repId, now);
        }
      }
      this.recentOutcomes.push({ t: now, ok: true });
      dot.el.remove();
      return false;
    }

    const nextId = this._pickNextNode(nodeId, dot.isWrite, dot.isRecentWriterRead, dot.isCacheMiss);
    if (!nextId) {
      // Cache miss reaching a replica or shard fills the cache via the requesting app server
      if (dot.isCacheMiss && (nodeId.startsWith("replica") || nodeId.startsWith("shard-"))) {
        this._spawnCacheFill(dot.callerAppId || "app2", now);
      }
      this.recentOutcomes.push({ t: now, ok: true });
      dot.el.remove();
      return false;
    }

    const nextPath = this.graph.getEdgePath(nodeId, nextId);
    if (!nextPath || !nextPath.isConnected) {
      dot.el.remove();
      return false;
    }
    const totalLen = nextPath.getTotalLength();
    if (!totalLen) {
      dot.el.remove();
      return false;
    }

    if (nodeId.startsWith("app") && nextId === "cache") {
      dot.callerAppId = nodeId;
    }
    dot.fromId = nodeId;
    dot.toId = nextId;
    dot.pathEl = nextPath;
    dot.totalLen = totalLen;
    dot.progress = 0;
    this._positionDot(dot);
    return true;
  }

  _updateLoadsAndMeters(now) {
    let maxLoad = 0;

    for (const nodeId of this.graph.nodeElements.keys()) {
      const override = this.nodeOverrides.get(nodeId);
      if (override?.crashed) {
        this.graph.setNodeStatus(nodeId, "down", override.statusText || "Down");
        maxLoad = Math.max(maxLoad, 1.5);
        continue;
      }

      if ((nodeId === "clients" || nodeId === "clients-far") && !override?.state) {
        this.graph.setNodeStatus(nodeId, "ok", "Active");
        continue;
      }

      const load = this._getNodeLoad(nodeId, now);
      maxLoad = Math.max(maxLoad, load);

      if (override?.state && override?.statusText) {
        this.graph.setNodeStatus(nodeId, override.state, override.statusText);
      } else if (load >= 0.9) {
        this.graph.setNodeStatus(nodeId, "error", "Overloaded");
      } else if (load >= 0.6) {
        this.graph.setNodeStatus(nodeId, "warn", "Busy");
      } else {
        this.graph.setNodeStatus(nodeId, "ok", "OK");
      }
    }

    const cutoff = now - 1500;
    this.recentOutcomes = this.recentOutcomes.filter((o) => o.t >= cutoff);

    const total = this.recentOutcomes.length;
    const failed = this.recentOutcomes.filter((o) => !o.ok).length;
    const computedErrorPct = total > 0 ? Math.round((failed / total) * 100) : 0;
    const computedLatency = Math.round(BASE_LATENCY_MS / (1 - Math.min(maxLoad, 0.985)));

    this.onMetrics({
      rps: this.rate,
      latencyMs: this.latencyOverride ?? computedLatency,
      errorPct: this.errorOverride ?? computedErrorPct
    });
  }
}
