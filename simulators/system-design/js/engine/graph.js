const SVG_NS = "http://www.w3.org/2000/svg";

const COL_PITCH = 200;
const ROW_PITCH = 100;
const NODE_STD_WIDTH = 136;
const NODE_STD_HEIGHT = 64;
const NODE_CMP_WIDTH = 100;
const NODE_CMP_HEIGHT = 56;
const PORT_STEP = 10;

const APP_FANOUT_SOURCES = new Set(["app1", "app2", "app3"]);
const APP_FANOUT_TARGETS = new Set(["payment-api", "cache", "shard-router", "queue"]);

/**
 * Fixed master layout coordinates.
 * Adding or removing nodes never shifts existing nodes relative to each other;
 * the viewBox frames the active topology cleanly so components stay large and filled.
 */
export const MASTER_NODES = {
  "clients": {
    x: 95,
    y: 300,
    kind: "Entry",
    title: "Clients",
    subtitle: "Web & mobile",
    capacity: 100
  },
  "clients-far": {
    x: 95,
    y: 520,
    kind: "Entry",
    title: "Global Users",
    subtitle: "Far region",
    capacity: 100
  },
  "cdn": {
    x: 295,
    y: 520,
    kind: "Edge",
    title: "CDN Edge",
    subtitle: "Static cache",
    capacity: 60
  },
  "gateway": {
    x: 295,
    y: 300,
    kind: "Edge",
    title: "API Gateway",
    subtitle: "Rate limit (429)",
    capacity: 80
  },
  "lb": {
    x: 495,
    y: 300,
    kind: "Router",
    title: "Load Balancer",
    subtitle: "Round robin",
    capacity: 55
  },
  "server": {
    x: 495,
    y: 300,
    kind: "Monolith",
    title: "Server",
    subtitle: "App + DB",
    capacity: 6
  },
  "app1": {
    x: 695,
    y: 145,
    kind: "Compute",
    title: "App Server 1",
    subtitle: "Stateless",
    capacity: 16
  },
  "app2": {
    x: 695,
    y: 300,
    kind: "Compute",
    title: "App Server 2",
    subtitle: "Stateless",
    capacity: 16
  },
  "app3": {
    x: 695,
    y: 455,
    kind: "Compute",
    title: "App Server 3",
    subtitle: "Stateless",
    capacity: 16
  },
  "payment-api": {
    x: 895,
    y: 25,
    kind: "External",
    title: "Payment API",
    subtitle: "3rd party",
    capacity: 25
  },
  "cache": {
    x: 895,
    y: 145,
    kind: "Memory",
    title: "Cache",
    subtitle: "Redis",
    capacity: 60
  },
  "queue": {
    x: 895,
    y: 465,
    kind: "Broker",
    title: "Message Queue",
    subtitle: "Async jobs",
    capacity: 50
  },
  "processed-ids": {
    x: 895,
    y: 580,
    kind: "Store",
    title: "Processed IDs",
    subtitle: "Idempotency keys",
    capacity: 80
  },
  "workers": {
    x: 1095,
    y: 540,
    compact: true,
    kind: "Compute",
    title: "Workers",
    subtitle: "Consumers",
    capacity: 30
  },
  "db": {
    x: 1095,
    y: 300,
    kind: "Storage",
    title: "Database",
    subtitle: "Shared DB",
    capacity: 11
  },
  "db-primary": {
    x: 1095,
    y: 300,
    kind: "Storage",
    title: "DB Primary",
    subtitle: "Writes",
    capacity: 18
  },
  "replica1": {
    x: 1095,
    y: 145,
    kind: "Storage",
    title: "Read Replica 1",
    subtitle: "Reads",
    capacity: 11
  },
  "replica2": {
    x: 1095,
    y: 455,
    kind: "Storage",
    title: "Read Replica 2",
    subtitle: "Reads",
    capacity: 11
  },
  "shard-router": {
    x: 895,
    y: 295,
    kind: "Router",
    title: "Shard Router",
    subtitle: "hash(key) mod N",
    capacity: 60
  },
  "shard-a": {
    x: 1095,
    y: 115,
    compact: true,
    kind: "Storage",
    title: "Shard A",
    subtitle: "Partition 1",
    capacity: 20
  },
  "shard-b": {
    x: 1095,
    y: 220,
    compact: true,
    kind: "Storage",
    title: "Shard B",
    subtitle: "Partition 2",
    capacity: 20
  },
  "shard-c": {
    x: 1095,
    y: 325,
    compact: true,
    kind: "Storage",
    title: "Shard C",
    subtitle: "Partition 3",
    capacity: 20
  },
  "shard-d": {
    x: 1095,
    y: 430,
    compact: true,
    kind: "Storage",
    title: "Shard D",
    subtitle: "Partition 4",
    capacity: 20
  }
};

export function getNodeSize(id) {
  const n = MASTER_NODES[id];
  if (n?.compact) {
    return { width: NODE_CMP_WIDTH, height: NODE_CMP_HEIGHT };
  }
  return { width: NODE_STD_WIDTH, height: NODE_STD_HEIGHT };
}

export function pos(id) {
  const n = MASTER_NODES[id];
  if (!n) return null;
  return {
    x: 110 + ((n.x - 95) / 200) * COL_PITCH,
    y: 52 + ((n.y - 25) / 105) * ROW_PITCH
  };
}

function edgeKey(fromId, toId) {
  return `${fromId}->${toId}`;
}

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/**
 * Builds the topology before or after applying fixes up to a stage index.
 */
export function buildTopology(stages, stageIndex, includeFix = false) {
  const firstStage = stages[0];
  const nodeSet = new Set(firstStage.initialTopology.nodes);
  const edgeMap = new Map();
  const highlightedEdges = {};
  const nodeUpdates = {};
  let currentFixEdges = [];

  for (const [fromId, toId] of firstStage.initialTopology.edges) {
    edgeMap.set(edgeKey(fromId, toId), [fromId, toId]);
  }

  for (let i = 0; i <= stageIndex; i++) {
    const stage = stages[i];
    if (!stage) continue;

    // Optional setup applied when entering this stage (before its fix)
    if (stage.setup) {
      for (const id of stage.setup.removeNodes || []) nodeSet.delete(id);
      for (const id of stage.setup.addNodes || []) nodeSet.add(id);
      for (const [fromId, toId] of stage.setup.removeEdges || []) {
        edgeMap.delete(edgeKey(fromId, toId));
        delete highlightedEdges[edgeKey(fromId, toId)];
      }
      for (const [fromId, toId] of stage.setup.addEdges || []) {
        edgeMap.set(edgeKey(fromId, toId), [fromId, toId]);
      }
    }

    if (!stage.fix) continue;
    const shouldApply = i < stageIndex || includeFix;
    if (!shouldApply) continue;

    for (const id of stage.fix.removeNodes || []) {
      nodeSet.delete(id);
    }
    for (const id of stage.fix.addNodes || []) {
      nodeSet.add(id);
    }
    for (const [fromId, toId] of stage.fix.removeEdges || []) {
      edgeMap.delete(edgeKey(fromId, toId));
      delete highlightedEdges[edgeKey(fromId, toId)];
    }
    for (const [fromId, toId] of stage.fix.addEdges || []) {
      edgeMap.set(edgeKey(fromId, toId), [fromId, toId]);
    }
    for (const [fromId, toId] of stage.fix.highlightEdges || []) {
      highlightedEdges[edgeKey(fromId, toId)] = stage.fix.edgeLabel || "";
    }
    for (const [id, patch] of Object.entries(stage.fix.updateNodes || {})) {
      nodeUpdates[id] = { ...(nodeUpdates[id] || {}), ...patch };
    }
    if (i === stageIndex && includeFix) {
      currentFixEdges = (stage.fix.addEdges || []).map(([a, b]) => [a, b]);
    }
  }

  return {
    nodes: Array.from(nodeSet),
    edges: Array.from(edgeMap.values()),
    highlightedEdges,
    nodeUpdates,
    currentFixEdges
  };
}

export class ArchitectureGraph {
  constructor(svgEl, { minimapEl = null, onFitAllChange = null } = {}) {
    this.svg = svgEl;
    this.cameraEl = svgEl.querySelector("#camera");
    this.edgesLayer = svgEl.querySelector("#svg-edges");
    this.nodesLayer = svgEl.querySelector("#svg-nodes");
    this.minimapEl = minimapEl;
    this.onFitAllChange = onFitAllChange;

    this.nodeElements = new Map();
    this.edgeElements = new Map();
    this.topology = { nodes: [], edges: [], highlightedEdges: {}, nodeUpdates: {} };
    this._hoveredNode = null;
    this._partitionVisible = false;

    this._lastW = 1000;
    this._lastH = 600;
    this._tx = 0;
    this._ty = 0;
    this._scale = 1;
    this._isFitAll = false;
    this._autoFollow = true;
    this._isDragging = false;
    this._focusIds = null;
    this._miniTransform = null;
    this._minimapDragging = false;

    this._syncViewportSize();

    const resizeTarget = svgEl.parentElement || svgEl;
    if (typeof ResizeObserver !== "undefined" && resizeTarget) {
      this._resizeObserver = new ResizeObserver(() => {
        if (this._rafResize) cancelAnimationFrame(this._rafResize);
        this._rafResize = requestAnimationFrame(() => {
          this._rafResize = null;
          this._handleResize();
        });
      });
      this._resizeObserver.observe(resizeTarget);
    }

    this._wireCameraInteractions();
    this._wireMinimapInteractions();
  }

  _syncViewportSize() {
    const container = this.svg.parentElement || this.svg;
    const W = Math.max(320, Math.round(container.clientWidth || this.svg.getBoundingClientRect().width || 1000));
    const H = Math.max(180, Math.round(container.clientHeight || this.svg.getBoundingClientRect().height || 600));
    this._lastW = W;
    this._lastH = H;

    this.svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const gridBg = this.svg.querySelector("#svg-grid-bg");
    if (gridBg) {
      gridBg.setAttribute("x", "0");
      gridBg.setAttribute("y", "0");
      gridBg.setAttribute("width", String(W));
      gridBg.setAttribute("height", String(H));
    }
    return { W, H };
  }

  _handleResize() {
    const prevW = this._lastW;
    const prevH = this._lastH;
    const { W, H } = this._syncViewportSize();
    if (!this.topology.nodes.length) return;
    if (W === prevW && H === prevH) return;

    this._renderMinimap();
    if (this._isFitAll) {
      this.fitAll({ instant: true });
    } else if (this._autoFollow && this._focusIds) {
      this.setFocus(this._focusIds, { force: true, instant: true });
    } else {
      const clamped = this._clampTransform(this._tx, this._ty, this._scale);
      this._tx = clamped.tx;
      this._ty = clamped.ty;
      this._applyCameraTransform({ instant: true });
    }
  }

  _wireCameraInteractions() {
    let startX = 0;
    let startY = 0;
    let startTx = 0;
    let startTy = 0;
    let moved = false;
    let activePointerId = null;

    this.svg.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      startTx = this._tx;
      startTy = this._ty;
      moved = false;
      this._isDragging = true;
      this.svg.classList.add("is-grabbing");
      this.cameraEl?.classList.add("is-dragging");
      try {
        this.svg.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure
      }
    });

    this.svg.addEventListener("pointermove", (e) => {
      if (!this._isDragging || e.pointerId !== activePointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!moved && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) {
        moved = true;
        this._autoFollow = false;
        if (this._isFitAll) {
          this._exitFitAllStateOnly();
          startTx = this._tx;
          startTy = this._ty;
        }
      }
      if (!moved) return;
      const clamped = this._clampTransform(startTx + dx, startTy + dy, this._scale);
      this._tx = clamped.tx;
      this._ty = clamped.ty;
      this._applyCameraTransform({ instant: true });
    });

    const endDrag = (e) => {
      if (!this._isDragging || e.pointerId !== activePointerId) return;
      this._isDragging = false;
      activePointerId = null;
      this.svg.classList.remove("is-grabbing");
      this.cameraEl?.classList.remove("is-dragging");
      try {
        this.svg.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release failure
      }
    };

    this.svg.addEventListener("pointerup", endDrag);
    this.svg.addEventListener("pointercancel", endDrag);

    this.svg.addEventListener(
      "wheel",
      (e) => {
        if (!this.topology.nodes.length) return;
        const dx = e.deltaX !== 0 ? e.deltaX : e.shiftKey ? e.deltaY : 0;
        const dy = e.shiftKey ? 0 : e.deltaY;
        if (dx === 0 && dy === 0) return;
        e.preventDefault();
        this.panBy(-dx, -dy, { instant: true });
      },
      { passive: false }
    );
  }

  _wireMinimapInteractions() {
    if (!this.minimapEl) return;

    const panToClientPoint = (clientX, clientY) => {
      const mt = this._miniTransform;
      if (!mt) return;
      const rect = this.minimapEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const mx = ((clientX - rect.left) / rect.width) * mt.mw;
      const my = ((clientY - rect.top) / rect.height) * mt.mh;
      const wx = mt.minX + (mx - mt.offsetX) / mt.mScale;
      const wy = mt.minY + (my - mt.offsetY) / mt.mScale;

      if (this._isFitAll) {
        this._exitFitAllStateOnly();
      }
      this._autoFollow = false;
      const targetTx = this._lastW / 2 - wx;
      const targetTy = this._lastH / 2 - wy;
      const clamped = this._clampTransform(targetTx, targetTy, 1);
      this._scale = 1;
      this._tx = clamped.tx;
      this._ty = clamped.ty;
      this._applyCameraTransform({ instant: true });
    };

    this.minimapEl.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      this._minimapDragging = true;
      this.cameraEl?.classList.add("is-dragging");
      panToClientPoint(e.clientX, e.clientY);
      try {
        this.minimapEl.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure
      }
    });

    this.minimapEl.addEventListener("pointermove", (e) => {
      if (!this._minimapDragging) return;
      panToClientPoint(e.clientX, e.clientY);
    });

    const endMini = (e) => {
      if (!this._minimapDragging) return;
      this._minimapDragging = false;
      this.cameraEl?.classList.remove("is-dragging");
      try {
        this.minimapEl.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release failure
      }
    };

    this.minimapEl.addEventListener("pointerup", endMini);
    this.minimapEl.addEventListener("pointercancel", endMini);
  }

  _exitFitAllStateOnly() {
    this._isFitAll = false;
    this._scale = 1;
    this.svg.classList.remove("is-fit-all");
    this.onFitAllChange?.(false);
  }

  enableAutoFollow() {
    this._autoFollow = true;
  }

  isFitAll() {
    return this._isFitAll;
  }

  _getNodesBounds(nodeIds) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let count = 0;

    for (const id of nodeIds) {
      const p = pos(id);
      if (!p) continue;
      const size = getNodeSize(id);
      minX = Math.min(minX, p.x - size.width / 2);
      maxX = Math.max(maxX, p.x + size.width / 2);
      minY = Math.min(minY, p.y - size.height / 2);
      maxY = Math.max(maxY, p.y + size.height / 2);
      count += 1;
    }

    if (!count) return null;
    return {
      minX,
      maxX,
      minY,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2
    };
  }

  _clampTransform(tx, ty, scale = 1) {
    const world = this._getNodesBounds(this.topology.nodes);
    if (!world) return { tx, ty };

    const W = this._lastW;
    const H = this._lastH;
    const padX = 28;
    const padY = 24;
    const scaledW = world.width * scale;
    const scaledH = world.height * scale;

    let clampedTx;
    if (scaledW <= W - padX * 2) {
      const centerTx = (W - scaledW) / 2 - world.minX * scale;
      const looseMin = centerTx - Math.max(40, (W - scaledW) * 0.25);
      const looseMax = centerTx + Math.max(40, (W - scaledW) * 0.25);
      clampedTx = clamp(tx, looseMin, looseMax);
    } else {
      const minTx = W - padX - world.maxX * scale;
      const maxTx = padX - world.minX * scale;
      clampedTx = clamp(tx, minTx, maxTx);
    }

    let clampedTy;
    if (scaledH <= H - padY * 2) {
      const centerTy = (H - scaledH) / 2 - world.minY * scale;
      const looseMin = centerTy - Math.max(24, (H - scaledH) * 0.2);
      const looseMax = centerTy + Math.max(24, (H - scaledH) * 0.2);
      clampedTy = clamp(ty, looseMin, looseMax);
    } else {
      const minTy = H - padY - world.maxY * scale;
      const maxTy = padY - world.minY * scale;
      clampedTy = clamp(ty, minTy, maxTy);
    }

    return { tx: clampedTx, ty: clampedTy };
  }

  _applyCameraTransform({ instant = false } = {}) {
    if (!this.cameraEl) return;
    if (instant || this._isDragging) {
      this.cameraEl.classList.add("instant-camera");
      this.cameraEl.style.transform = `translate(${Math.round(this._tx)}px, ${Math.round(this._ty)}px) scale(${this._scale.toFixed(4)})`;
      void this.cameraEl.getBoundingClientRect();
      this.cameraEl.classList.remove("instant-camera");
    } else {
      this.cameraEl.style.transform = `translate(${Math.round(this._tx)}px, ${Math.round(this._ty)}px) scale(${this._scale.toFixed(4)})`;
    }
    this._updateMinimapViewport();
  }

  setFocus(nodeIds, { force = false, instant = false } = {}) {
    const validIds = (nodeIds || []).filter((id) => this.nodeElements.has(id));
    this._focusIds = validIds.length ? [...validIds] : [...this.topology.nodes];

    if (this._isDragging) return;
    if (!force && !this._autoFollow) return;

    if (this._isFitAll) {
      this.fitAll({ instant });
      return;
    }

    const world = this._getNodesBounds(this.topology.nodes);
    const focus = this._getNodesBounds(this._focusIds) || world;
    if (!focus || !world) return;

    const W = this._lastW;
    const H = this._lastH;
    this._scale = 1;

    let rawTx = W / 2 - focus.cx;
    let rawTy = H / 2 - focus.cy;
    if (world.width <= W - 56) {
      rawTx = (W - world.width) / 2 - world.minX;
    } else {
      rawTx = clamp(rawTx, W - 28 - world.maxX, 28 - world.minX);
    }
    if (world.height <= H - 16) {
      rawTy = (H - world.height) / 2 - world.minY;
    } else {
      rawTy = clamp(rawTy, H - 16 - world.maxY, 16 - world.minY);
    }

    this._tx = rawTx;
    this._ty = rawTy;
    this._applyCameraTransform({ instant });
  }

  fitAll({ instant = false } = {}) {
    const world = this._getNodesBounds(this.topology.nodes);
    if (!world) return;

    this._isFitAll = true;
    this.svg.classList.add("is-fit-all");
    this.onFitAllChange?.(true);

    const W = this._lastW;
    const H = this._lastH;
    const padX = 28;
    const padY = 24;
    const scale = Math.min(1, (W - padX * 2) / world.width, (H - padY * 2) / world.height);
    this._scale = scale;
    this._tx = (W - world.width * scale) / 2 - world.minX * scale;
    this._ty = (H - world.height * scale) / 2 - world.minY * scale;
    this._applyCameraTransform({ instant });
  }

  exitFitAll({ instant = false } = {}) {
    this._exitFitAllStateOnly();
    this.setFocus(this._focusIds || this.topology.nodes, { force: true, instant });
  }

  toggleFitAll() {
    if (this._isFitAll) {
      this.exitFitAll();
    } else {
      this.fitAll();
    }
  }

  panBy(dx, dy = 0, { instant = false } = {}) {
    if (this._isFitAll) {
      this._exitFitAllStateOnly();
    }
    this._autoFollow = false;
    const clamped = this._clampTransform(this._tx + dx, this._ty + dy, 1);
    this._scale = 1;
    this._tx = clamped.tx;
    this._ty = clamped.ty;
    this._applyCameraTransform({ instant });
  }

  _shouldUseAppBus(edges) {
    const hitTargets = new Set();
    for (const [fromId, toId] of edges) {
      if (APP_FANOUT_SOURCES.has(fromId) && APP_FANOUT_TARGETS.has(toId)) {
        hitTargets.add(toId);
      }
    }
    return hitTargets.size >= 3;
  }

  _isBusEdge(fromId, toId, useAppBus) {
    return useAppBus && APP_FANOUT_SOURCES.has(fromId) && APP_FANOUT_TARGETS.has(toId);
  }

  renderTopology(topology, { animateAdded = false, addedNodes = [], addedEdges = [] } = {}) {
    const addedNodeSet = new Set(addedNodes);
    const newFixEdges = addedEdges.length ? addedEdges : topology.currentFixEdges || [];
    const newFixEdgeSet = new Set(newFixEdges.map(([a, b]) => edgeKey(a, b)));
    const addedEdgeSet = new Set(addedEdges.map(([a, b]) => edgeKey(a, b)));
    const highlighted = topology.highlightedEdges || {};
    const nodeUpdates = topology.nodeUpdates || {};

    this.topology = {
      nodes: [...topology.nodes],
      edges: topology.edges.map(([a, b]) => [a, b]),
      highlightedEdges: { ...highlighted },
      nodeUpdates: { ...nodeUpdates },
      currentFixEdges: [...newFixEdges]
    };

    this._syncViewportSize();

    this.edgesLayer.innerHTML = "";
    this.nodesLayer.innerHTML = "";
    this.edgeElements.clear();
    this.nodeElements.clear();
    this._hoveredNode = null;

    const useAppBus = this._shouldUseAppBus(this.topology.edges);
    const { outPorts, inPorts } = this._computeEdgePorts(this.topology.edges, useAppBus);

    // Draw standard/non-highlighted edges first so highlighted paths sit on top of shared bus trunks
    const orderedEdges = [...this.topology.edges].sort(([a1, b1], [a2, b2]) => {
      const k1 = edgeKey(a1, b1);
      const k2 = edgeKey(a2, b2);
      const p1 = k1 in highlighted || newFixEdgeSet.has(k1) ? 1 : 0;
      const p2 = k2 in highlighted || newFixEdgeSet.has(k2) ? 1 : 0;
      return p1 - p2;
    });

    const busJunctionPoints = new Map();
    const pendingLabels = [];

    for (const [fromId, toId] of orderedEdges) {
      const key = edgeKey(fromId, toId);
      const isBus = this._isBusEdge(fromId, toId, useAppBus);
      const path = this._createEdgeElement(
        fromId,
        toId,
        outPorts.get(key) || 0,
        inPorts.get(key) || 0,
        isBus
      );
      if (!path) continue;
      if (isBus) {
        const from = pos(fromId);
        const to = pos(toId);
        const fromSize = getNodeSize(fromId);
        const toSize = getNodeSize(toId);
        const x1 = from.x + fromSize.width / 2;
        const x2 = to.x - toSize.width / 2;
        const busX = Math.round((x1 + x2) / 2);
        busJunctionPoints.set(`${busX},${from.y}`, { x: busX, y: from.y });
        busJunctionPoints.set(`${busX},${to.y}`, { x: busX, y: to.y });
      }
      if (key in highlighted) {
        path.classList.add("is-highlighted");
        path.setAttribute("marker-end", "url(#arrow-active)");
      }
      if (newFixEdgeSet.has(key)) {
        path.classList.add("is-new-fix");
        path.setAttribute("marker-end", "url(#arrow-active)");
      }
      if (animateAdded && addedEdgeSet.has(key)) {
        path.classList.add("is-entering");
      }
      this.edgesLayer.appendChild(path);
      this.edgeElements.set(key, path);

      if (highlighted[key]) {
        const labelGroup = this._createEdgeLabel(path, highlighted[key]);
        if (labelGroup) pendingLabels.push(labelGroup);
      }
    }

    for (const pt of busJunctionPoints.values()) {
      this.edgesLayer.appendChild(
        createSvgEl("circle", {
          class: "arch-bus-junction",
          cx: pt.x,
          cy: pt.y,
          r: 3
        })
      );
    }

    for (const labelGroup of pendingLabels) {
      this.edgesLayer.appendChild(labelGroup);
    }

    for (const nodeId of this.topology.nodes) {
      const nodeGroup = this._createNodeElement(nodeId, nodeUpdates[nodeId]);
      if (!nodeGroup) continue;
      if (animateAdded && addedNodeSet.has(nodeId)) {
        nodeGroup.classList.add("is-entering", "is-pulsing");
        setTimeout(() => nodeGroup.classList.remove("is-pulsing"), 2000);
      }
      nodeGroup.addEventListener("mouseenter", () => this._setHoverFocus(nodeId));
      nodeGroup.addEventListener("mouseleave", () => this._setHoverFocus(null));
      this.nodesLayer.appendChild(nodeGroup);
      this.nodeElements.set(nodeId, nodeGroup);
    }

    this._layoutDynamicText();
    this._renderMinimap();
    if (this._isFitAll) {
      this.fitAll({ instant: true });
    } else {
      const clamped = this._clampTransform(this._tx, this._ty, this._scale);
      this._tx = clamped.tx;
      this._ty = clamped.ty;
      this._applyCameraTransform({ instant: true });
    }
  }

  _computeEdgePorts(edges, useAppBus = false) {
    const outPorts = new Map();
    const inPorts = new Map();
    const outgoingByNode = new Map();
    const incomingByNode = new Map();

    for (const [fromId, toId] of edges) {
      if (this._isBusEdge(fromId, toId, useAppBus)) continue;
      const pFrom = pos(fromId);
      const pTo = pos(toId);
      if (!pFrom || !pTo || pFrom.x >= pTo.x) continue;

      if (!outgoingByNode.has(fromId)) outgoingByNode.set(fromId, []);
      outgoingByNode.get(fromId).push(toId);

      if (!incomingByNode.has(toId)) incomingByNode.set(toId, []);
      incomingByNode.get(toId).push(fromId);
    }

    for (const [fromId, targets] of outgoingByNode.entries()) {
      targets.sort((a, b) => pos(a).y - pos(b).y || pos(a).x - pos(b).x);
      const n = targets.length;
      targets.forEach((toId, i) => {
        outPorts.set(edgeKey(fromId, toId), (i - (n - 1) / 2) * PORT_STEP);
      });
    }

    for (const [toId, sources] of incomingByNode.entries()) {
      sources.sort((a, b) => pos(a).y - pos(b).y || pos(a).x - pos(b).x);
      const n = sources.length;
      sources.forEach((fromId, i) => {
        inPorts.set(edgeKey(fromId, toId), (i - (n - 1) / 2) * PORT_STEP);
      });
    }

    return { outPorts, inPorts };
  }

  _setHoverFocus(nodeId) {
    this._hoveredNode = nodeId;
    for (const [key, pathEl] of this.edgeElements.entries()) {
      if (!nodeId) {
        pathEl.classList.remove("is-dimmed", "is-connected");
        continue;
      }
      const fromId = pathEl.dataset.from;
      const toId = pathEl.dataset.to;
      const connected = fromId === nodeId || toId === nodeId;
      pathEl.classList.toggle("is-dimmed", !connected);
      pathEl.classList.toggle("is-connected", connected);
    }
  }

  _measureSvgTextLength(el) {
    if (!el) return 0;
    const raw = el.textContent;
    if (raw) {
      el.textContent = "";
      el.textContent = raw;
    }
    return el.getComputedTextLength ? el.getComputedTextLength() : (raw ? raw.length * 7 : 0);
  }

  _layoutDynamicText() {
    for (const group of this.nodeElements.values()) {
      this._layoutNodeContent(group);
    }

    for (const labelGroup of this.edgesLayer.querySelectorAll(".arch-edge-label")) {
      const rect = labelGroup.querySelector(".arch-edge-label-bg");
      const text = labelGroup.querySelector(".arch-edge-label-text");
      if (!rect || !text) continue;
      const cx = parseFloat(text.getAttribute("data-cx"));
      const cy = parseFloat(text.getAttribute("data-cy"));
      if (Number.isNaN(cx) || Number.isNaN(cy)) continue;
      const textLen = this._measureSvgTextLength(text) || 72;
      const w = Math.max(78, Math.round(textLen + 18));
      const h = 22;
      const rx = Math.round(cx - w / 2);
      rect.setAttribute("x", String(rx));
      rect.setAttribute("y", String(Math.round(cy - h / 2)));
      rect.setAttribute("width", String(w));
      rect.setAttribute("height", String(h));
      rect.setAttribute("rx", String(h / 2));
      text.setAttribute("x", String(Math.round(cx)));
      text.setAttribute("y", String(Math.round(cy + 4)));
    }

    const pOverlay = this.edgesLayer.querySelector(".partition-overlay");
    if (pOverlay) {
      const rect = pOverlay.querySelector(".partition-label-bg");
      const text = pOverlay.querySelector(".partition-label-text");
      if (rect && text) {
        const cx = parseFloat(text.getAttribute("data-cx"));
        const cy = parseFloat(text.getAttribute("data-cy"));
        if (!Number.isNaN(cx) && !Number.isNaN(cy)) {
          const textLen = this._measureSvgTextLength(text) || 96;
          const w = Math.max(100, Math.round(textLen + 18));
          const h = 22;
          const rx = Math.round(cx - w / 2);
          rect.setAttribute("x", String(rx));
          rect.setAttribute("y", String(Math.round(cy - h / 2)));
          rect.setAttribute("width", String(w));
          rect.setAttribute("height", String(h));
          rect.setAttribute("rx", String(h / 2));
          text.setAttribute("x", String(Math.round(cx)));
          text.setAttribute("y", String(Math.round(cy + 4)));
        }
      }
    }
  }

  _layoutNodeContent(group) {
    const nodeId = group.dataset.node;
    const { width: nodeW, height: nodeH } = getNodeSize(nodeId);
    const padX = 6;
    const maxTextW = Math.max(56, nodeW - padX * 2);
    const headerH = clamp(Math.round(nodeH * 0.30), 17, 21);

    const headerBand = group.querySelector(".arch-node-header");
    if (headerBand) {
      headerBand.setAttribute("height", String(headerH));
    }

    const chipBg = group.querySelector(".arch-chip-bg");
    const chipText = group.querySelector(".arch-chip-text");
    const kindText = group.querySelector(".arch-node-kind");

    let chipW = 34;
    let chipX = nodeW - chipW - padX;
    if (chipBg && chipText) {
      const chipTextLen = this._measureSvgTextLength(chipText) || 22;
      chipW = Math.max(24, Math.round(chipTextLen + 10));
      const chipH = Math.max(14, Math.round(headerH * 0.72));
      const chipY = Math.round((headerH - chipH) / 2);
      chipX = Math.max(4, nodeW - chipW - padX);
      chipBg.setAttribute("x", String(chipX));
      chipBg.setAttribute("y", String(chipY));
      chipBg.setAttribute("width", String(chipW));
      chipBg.setAttribute("height", String(chipH));
      chipBg.setAttribute("rx", String(Math.round(chipH / 2)));
      chipText.setAttribute("x", String(Math.round(chipX + chipW / 2)));
      chipText.setAttribute("y", String(Math.round(chipY + chipH / 2 + 3.5)));
    }

    if (kindText) {
      kindText.style.display = "";
      kindText.setAttribute("x", String(padX));
      kindText.setAttribute("y", String(Math.round(headerH / 2 + 3.5)));
      const kindLen = this._measureSvgTextLength(kindText);
      const availableForKind = chipX - padX - 5;
      kindText.style.display = kindLen > availableForKind ? "none" : "";
    }

    const titleEl = group.querySelector(".arch-node-title");
    const subEl = group.querySelector(".arch-node-subtitle");
    const bodyTop = headerH;
    const bodyH = nodeH - headerH;

    const rawTitle = titleEl ? titleEl.dataset.rawText || titleEl.textContent || "" : "";
    const titleLinesCount = titleEl
      ? this._measureWrapLineCount(titleEl, rawTitle, maxTextW, 2)
      : 0;
    const rawSub = subEl ? subEl.dataset.rawText || subEl.textContent || "" : "";
    const subLinesCount = subEl
      ? this._measureWrapLineCount(subEl, rawSub, maxTextW, 2)
      : 0;

    const hasMultiLine = titleLinesCount >= 2 || subLinesCount >= 2;
    const titleLineH = hasMultiLine ? 14 : 15;
    const titleToSubGap = hasMultiLine ? 16 : 16.5;
    const subLineH = hasMultiLine ? 13 : 14;

    const spanBaselines =
      (titleLinesCount > 0 ? (titleLinesCount - 1) * titleLineH : 0) +
      (subLinesCount > 0 ? titleToSubGap + (subLinesCount - 1) * subLineH : 0);
    const visualBlockH = spanBaselines + 13;
    const titleStartY = Math.max(
      bodyTop + 12.5,
      Math.round(bodyTop + (bodyH - visualBlockH) / 2 + 10.5)
    );

    if (titleEl) {
      this._wrapSvgText(titleEl, rawTitle, maxTextW, padX, titleStartY, titleLineH, 2);
    }

    if (subEl) {
      const subStartY = Math.round(
        titleStartY + Math.max(0, titleLinesCount - 1) * titleLineH + titleToSubGap
      );
      this._wrapSvgText(subEl, rawSub, maxTextW, padX, subStartY, subLineH, 2);
    }
  }

  _buildWrappedLines(el, rawText, maxW, maxLines) {
    if (!rawText) return [""];
    el.textContent = rawText;
    if (!el.getComputedTextLength || el.getComputedTextLength() <= maxW) {
      return [rawText];
    }
    const words = rawText.split(/\s+/).filter(Boolean);
    if (words.length <= 1) return [rawText];

    const lines = [];
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = `${current} ${words[i]}`;
      el.textContent = next;
      if (el.getComputedTextLength() <= maxW || lines.length >= maxLines - 1) {
        current = next;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
    return lines;
  }

  _measureWrapLineCount(el, rawText, maxW, maxLines) {
    const lines = this._buildWrappedLines(el, rawText, maxW, maxLines);
    return lines.length;
  }

  _wrapSvgText(el, rawText, maxW, x, startY, lineH, maxLines) {
    const lines = this._buildWrappedLines(el, rawText, maxW, maxLines);
    el.textContent = "";
    el.setAttribute("x", String(x));
    el.setAttribute("y", String(startY));
    lines.forEach((line, idx) => {
      const tspan = createSvgEl("tspan", {
        x: String(x),
        y: String(Math.round(startY + idx * lineH))
      });
      tspan.textContent = line;
      el.appendChild(tspan);
    });
    return lines.length;
  }

  applyFix(fix) {
    const prevNodes = new Set(this.topology.nodes);
    const prevEdges = new Set(this.topology.edges.map(([a, b]) => edgeKey(a, b)));

    const nextNodes = new Set(this.topology.nodes);
    const nextEdgeMap = new Map(
      this.topology.edges.map(([a, b]) => [edgeKey(a, b), [a, b]])
    );
    const nextHighlighted = { ...(this.topology.highlightedEdges || {}) };
    const nextUpdates = { ...(this.topology.nodeUpdates || {}) };

    for (const id of fix.removeNodes || []) nextNodes.delete(id);
    for (const id of fix.addNodes || []) nextNodes.add(id);
    for (const [a, b] of fix.removeEdges || []) {
      nextEdgeMap.delete(edgeKey(a, b));
      delete nextHighlighted[edgeKey(a, b)];
    }
    for (const [a, b] of fix.addEdges || []) nextEdgeMap.set(edgeKey(a, b), [a, b]);
    for (const [a, b] of fix.highlightEdges || []) {
      nextHighlighted[edgeKey(a, b)] = fix.edgeLabel || "";
    }
    for (const [id, patch] of Object.entries(fix.updateNodes || {})) {
      nextUpdates[id] = { ...(nextUpdates[id] || {}), ...patch };
    }

    const addedNodes = Array.from(nextNodes).filter((id) => !prevNodes.has(id));
    const addedEdges = Array.from(nextEdgeMap.values()).filter(
      ([a, b]) => !prevEdges.has(edgeKey(a, b))
    );

    this.renderTopology(
      {
        nodes: Array.from(nextNodes),
        edges: Array.from(nextEdgeMap.values()),
        highlightedEdges: nextHighlighted,
        nodeUpdates: nextUpdates
      },
      { animateAdded: true, addedNodes, addedEdges }
    );
  }

  getEdgePath(fromId, toId) {
    return this.edgeElements.get(edgeKey(fromId, toId)) || null;
  }

  getOutgoingEdges(nodeId) {
    return this.topology.edges
      .filter(([from]) => from === nodeId)
      .map(([, to]) => to);
  }

  setNodeStatus(nodeId, state, label) {
    const group = this.nodeElements.get(nodeId);
    if (!group) return;

    group.classList.remove(
      "state-idle",
      "state-ok",
      "state-warn",
      "state-error",
      "state-down",
      "state-promoted"
    );
    group.classList.add(`state-${state}`);

    const chipText = group.querySelector(".arch-chip-text");
    if (chipText) {
      chipText.textContent = label;
      this._layoutNodeContent(group);
    }

    if (this.minimapEl) {
      const miniNode = this.minimapEl.querySelector(`[data-minimap-node="${nodeId}"]`);
      if (miniNode) {
        miniNode.classList.remove("state-ok", "state-warn", "state-error", "state-down", "state-promoted");
        miniNode.classList.add(`state-${state}`);
      }
    }
  }

  _createEdgeLabel(pathEl, text) {
    if (!text) return null;
    const len = pathEl.getTotalLength();
    const pt = pathEl.getPointAtLength(len * 0.5);
    const width = Math.max(92, text.length * 7.2 + 20);
    const height = 24;

    const g = createSvgEl("g", { class: "arch-edge-label" });
    g.appendChild(
      createSvgEl("rect", {
        class: "arch-edge-label-bg",
        x: Math.round(pt.x - width / 2),
        y: Math.round(pt.y - height / 2),
        width: Math.round(width),
        height,
        rx: height / 2
      })
    );
    const label = createSvgEl("text", {
      class: "arch-edge-label-text",
      x: Math.round(pt.x),
      y: Math.round(pt.y + 4),
      "data-cx": String(pt.x),
      "data-cy": String(pt.y),
      "text-anchor": "middle"
    });
    label.textContent = text;
    g.appendChild(label);
    return g;
  }

  resetAllStatuses(state = "ok", label = "OK") {
    for (const nodeId of this.nodeElements.keys()) {
      if (nodeId === "clients" || nodeId === "clients-far") {
        this.setNodeStatus(nodeId, "ok", "Active");
      } else {
        this.setNodeStatus(nodeId, state, label);
      }
    }
  }

  setPartitionOverlay(visible) {
    this._partitionVisible = Boolean(visible);
    const existing = this.edgesLayer.querySelector(".partition-overlay");
    if (existing) existing.remove();
    if (!visible) return;

    const routerPos = pos("shard-router");
    const primaryPos = pos("db-primary");
    const rep2Pos = pos("replica2");
    const shardBPos = pos("shard-b");
    const shardCPos = pos("shard-c");

    const hasShards = this.nodeElements.has("shard-b") && this.nodeElements.has("shard-c");
    const splitY = hasShards
      ? (shardBPos.y + shardCPos.y) / 2
      : (primaryPos.y + rep2Pos.y) / 2;

    const rightId = hasShards ? "shard-b" : "db-primary";
    const rightPos = hasShards ? shardBPos : primaryPos;
    const rightSize = getNodeSize(rightId);

    const x1 = (routerPos.x + rightPos.x) / 2;
    const x2 = rightPos.x + rightSize.width / 2 + 8;
    const labelX = rightPos.x;
    const labelW = 114;
    const labelH = 22;

    const g = createSvgEl("g", { class: "partition-overlay" });
    g.appendChild(
      createSvgEl("line", {
        class: "partition-line",
        x1: Math.round(x1),
        y1: Math.round(splitY),
        x2: Math.round(x2),
        y2: Math.round(splitY),
        stroke: "var(--error, #DC2626)",
        "stroke-width": 2.5,
        "stroke-dasharray": "6 5"
      })
    );
    g.appendChild(
      createSvgEl("rect", {
        class: "partition-label-bg",
        x: Math.round(labelX - labelW / 2),
        y: Math.round(splitY - labelH / 2),
        width: labelW,
        height: labelH,
        rx: labelH / 2
      })
    );
    const label = createSvgEl("text", {
      class: "partition-label-text",
      x: Math.round(labelX),
      y: Math.round(splitY + 4),
      "data-cx": String(Math.round(labelX)),
      "data-cy": String(Math.round(splitY)),
      "text-anchor": "middle"
    });
    label.textContent = "Network Partition";
    g.appendChild(label);
    this.edgesLayer.appendChild(g);
    this._layoutDynamicText();
  }

  _renderMinimap() {
    if (!this.minimapEl) return;
    this.minimapEl.innerHTML = "";
    const world = this._getNodesBounds(this.topology.nodes);
    if (!world) {
      this._miniTransform = null;
      return;
    }

    const mw = Math.max(200, Math.round(this.minimapEl.clientWidth || this._lastW || 780));
    const mh = Math.max(36, Math.round(this.minimapEl.clientHeight || 40));
    this.minimapEl.setAttribute("viewBox", `0 0 ${mw} ${mh}`);

    const padW = 20;
    const minX = world.minX - padW;
    const minY = world.minY - padW;
    const worldW = world.width + padW * 2;
    const worldH = world.height + padW * 2;
    const mScale = Math.min((mw - 16) / worldW, (mh - 6) / worldH);
    const offsetX = (mw - worldW * mScale) / 2;
    const offsetY = (mh - worldH * mScale) / 2;

    this._miniTransform = { minX, minY, worldW, worldH, mScale, offsetX, offsetY, mw, mh };

    const mapX = (x) => offsetX + (x - minX) * mScale;
    const mapY = (y) => offsetY + (y - minY) * mScale;

    const edgesG = createSvgEl("g", { class: "minimap-edges" });
    for (const [fromId, toId] of this.topology.edges) {
      const p1 = pos(fromId);
      const p2 = pos(toId);
      if (!p1 || !p2) continue;
      edgesG.appendChild(
        createSvgEl("line", {
          class: "minimap-edge",
          x1: mapX(p1.x).toFixed(1),
          y1: mapY(p1.y).toFixed(1),
          x2: mapX(p2.x).toFixed(1),
          y2: mapY(p2.y).toFixed(1)
        })
      );
    }
    this.minimapEl.appendChild(edgesG);

    const nodesG = createSvgEl("g", { class: "minimap-nodes" });
    for (const nodeId of this.topology.nodes) {
      const p = pos(nodeId);
      if (!p) continue;
      const spec = MASTER_NODES[nodeId];
      const w = Math.max(5, getNodeSize(nodeId).width * mScale);
      const h = Math.max(4, getNodeSize(nodeId).height * mScale);
      const liveGroup = this.nodeElements.get(nodeId);
      const stateClass = liveGroup
        ? Array.from(liveGroup.classList).find((c) => c.startsWith("state-")) || "state-ok"
        : "state-ok";
      nodesG.appendChild(
        createSvgEl("rect", {
          class: `minimap-node ${stateClass}`,
          "data-minimap-node": nodeId,
          "data-category": spec ? spec.kind.toLowerCase() : "compute",
          x: (mapX(p.x) - w / 2).toFixed(1),
          y: (mapY(p.y) - h / 2).toFixed(1),
          width: w.toFixed(1),
          height: h.toFixed(1),
          rx: "1.5"
        })
      );
    }
    this.minimapEl.appendChild(nodesG);

    this.minimapEl.appendChild(
      createSvgEl("rect", {
        class: "minimap-viewport",
        x: "1",
        y: "1",
        width: "20",
        height: String(mh - 2),
        rx: "3"
      })
    );
    this._updateMinimapViewport();
  }

  _updateMinimapViewport() {
    if (!this.minimapEl || !this._miniTransform) return;
    const vp = this.minimapEl.querySelector(".minimap-viewport");
    if (!vp) return;

    const mt = this._miniTransform;
    const vxWorld = -this._tx / this._scale;
    const vyWorld = -this._ty / this._scale;
    const vwWorld = this._lastW / this._scale;
    const vhWorld = this._lastH / this._scale;

    let rx = mt.offsetX + (vxWorld - mt.minX) * mt.mScale;
    let ry = mt.offsetY + (vyWorld - mt.minY) * mt.mScale;
    let rw = vwWorld * mt.mScale;
    let rh = vhWorld * mt.mScale;

    if (rx < 1) {
      rw -= 1 - rx;
      rx = 1;
    }
    if (ry < 1) {
      rh -= 1 - ry;
      ry = 1;
    }
    rw = clamp(rw, 10, mt.mw - rx - 1);
    rh = clamp(rh, 8, mt.mh - ry - 1);

    vp.setAttribute("x", rx.toFixed(1));
    vp.setAttribute("y", ry.toFixed(1));
    vp.setAttribute("width", rw.toFixed(1));
    vp.setAttribute("height", rh.toFixed(1));
  }

  _createEdgeElement(fromId, toId, outOffset = 0, inOffset = 0, isBus = false) {
    const from = pos(fromId);
    const to = pos(toId);
    if (!from || !to) return null;
    const fromSize = getNodeSize(fromId);
    const toSize = getNodeSize(toId);

    // Vertical connections (dashed teal for DB replication; solid for Cache -> Shard Router / CDN -> Gateway)
    if (from.x === to.x) {
      const goingUp = to.y < from.y;
      const x = from.x;
      const y1 = goingUp ? from.y - fromSize.height / 2 : from.y + fromSize.height / 2;
      const y2 = goingUp ? to.y + toSize.height / 2 : to.y - toSize.height / 2;
      const d = `M ${x} ${y1} L ${x} ${y2}`;
      const isRepl = fromId === "db-primary";
      return createSvgEl("path", {
        class: isRepl ? "arch-edge is-replication" : "arch-edge",
        d,
        "marker-end": "url(#arrow-default)",
        "data-edge": edgeKey(fromId, toId),
        "data-from": fromId,
        "data-to": toId
      });
    }

    // Leftward connections (e.g., Workers -> Processed IDs)
    if (from.x > to.x) {
      const x1 = from.x - fromSize.width / 2;
      const y1 = from.y;
      const x2 = to.x + toSize.width / 2;
      const y2 = to.y;
      const dx = clamp((x1 - x2) * 0.5, 40, 100);
      const d = `M ${x1} ${y1} C ${x1 - dx} ${y1}, ${x2 + dx} ${y2}, ${x2} ${y2}`;
      return createSvgEl("path", {
        class: "arch-edge",
        d,
        "marker-end": "url(#arrow-default)",
        "data-edge": edgeKey(fromId, toId),
        "data-from": fromId,
        "data-to": toId
      });
    }

    // Junction bus for app-server fan-out (clean vertical spine between col 3 & col 4)
    if (isBus) {
      const x1 = from.x + fromSize.width / 2;
      const y1 = from.y;
      const x2 = to.x - toSize.width / 2;
      const y2 = to.y;
      const busX = Math.round((x1 + x2) / 2);
      const dy = y2 - y1;
      let d;
      if (Math.abs(dy) < 2) {
        d = `M ${x1} ${y1} L ${x2} ${y2}`;
      } else {
        const sign = dy > 0 ? 1 : -1;
        const r = Math.min(10, Math.abs(dy) / 2, (x2 - x1) / 4);
        d = `M ${x1} ${y1} L ${busX - r} ${y1} Q ${busX} ${y1} ${busX} ${y1 + sign * r} L ${busX} ${y2 - sign * r} Q ${busX} ${y2} ${busX + r} ${y2} L ${x2} ${y2}`;
      }
      return createSvgEl("path", {
        class: "arch-edge is-bus-edge",
        d,
        "marker-end": "url(#arrow-default)",
        "data-edge": edgeKey(fromId, toId),
        "data-from": fromId,
        "data-to": toId
      });
    }

    const x1 = from.x + fromSize.width / 2;
    const y1 = from.y + outOffset;
    const x2 = to.x - toSize.width / 2;
    const y2 = to.y + inOffset;
    const dx = clamp((x2 - x1) * 0.5, 40, 100);

    const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
    return createSvgEl("path", {
      class: "arch-edge",
      d,
      "marker-end": "url(#arrow-default)",
      "data-edge": edgeKey(fromId, toId),
      "data-from": fromId,
      "data-to": toId
    });
  }

  _createNodeElement(nodeId, override = null) {
    const baseSpec = MASTER_NODES[nodeId];
    const p = pos(nodeId);
    if (!baseSpec || !p) return null;
    const spec = override ? { ...baseSpec, ...override } : baseSpec;
    const { width: nodeW, height: nodeH } = getNodeSize(nodeId);

    const left = p.x - nodeW / 2;
    const top = p.y - nodeH / 2;
    const clipId = `clip-${nodeId}`;

    const headerH = clamp(Math.round(nodeH * 0.30), 17, 21);
    const kindY = Math.round(headerH * 0.68);
    const chipW = 36;
    const chipH = Math.round(headerH * 0.72);
    const chipY = Math.round((headerH - chipH) / 2);
    const chipTextY = Math.round(chipY + chipH * 0.72);
    const titleY = Math.round(nodeH * 0.61);
    const subtitleY = Math.round(nodeH * 0.86);

    const g = createSvgEl("g", {
      class: "arch-node state-ok",
      "data-node": nodeId,
      "data-category": spec.kind.toLowerCase(),
      transform: `translate(${left}, ${top})`
    });

    const defs = createSvgEl("defs");
    const clipPath = createSvgEl("clipPath", { id: clipId });
    clipPath.appendChild(
      createSvgEl("rect", {
        width: nodeW,
        height: nodeH,
        rx: 9,
        ry: 9
      })
    );
    defs.appendChild(clipPath);
    g.appendChild(defs);

    // Outer node card
    g.appendChild(
      createSvgEl("rect", {
        class: "arch-node-box",
        width: nodeW,
        height: nodeH,
        rx: 9,
        ry: 9
      })
    );

    // Subtle header band clipped to rounded corners
    const headerBand = createSvgEl("rect", {
      class: "arch-node-header",
      x: 1,
      y: 1,
      width: nodeW - 2,
      height: headerH,
      "clip-path": `url(#${clipId})`
    });
    g.appendChild(headerBand);

    const kindText = createSvgEl("text", {
      class: "arch-node-kind",
      x: 6,
      y: kindY
    });
    kindText.textContent = spec.kind;
    g.appendChild(kindText);

    // Status chip on top-right
    const chipBg = createSvgEl("rect", {
      class: "arch-chip-bg",
      x: nodeW - chipW - 6,
      y: chipY,
      width: chipW,
      height: chipH,
      rx: chipH / 2
    });
    g.appendChild(chipBg);

    const chipText = createSvgEl("text", {
      class: "arch-chip-text",
      x: nodeW - chipW / 2 - 6,
      y: chipTextY,
      "text-anchor": "middle"
    });
    chipText.textContent = nodeId === "clients" || nodeId === "clients-far" ? "Active" : "OK";
    g.appendChild(chipText);

    const titleText = createSvgEl("text", {
      class: "arch-node-title",
      x: 6,
      y: titleY,
      "data-raw-text": spec.title
    });
    titleText.textContent = spec.title;
    g.appendChild(titleText);

    const subText = createSvgEl("text", {
      class: "arch-node-subtitle",
      x: 6,
      y: subtitleY,
      "data-raw-text": spec.subtitle
    });
    subText.textContent = spec.subtitle;
    g.appendChild(subText);

    return g;
  }
}
