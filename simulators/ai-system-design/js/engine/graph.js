import { normalizeEdgeSpec } from "./flows.js?v=4";

const SVG_NS = "http://www.w3.org/2000/svg";

const COL_PITCH = 234;
const ROW_PITCH = 110;
const NODE_STD_WIDTH = 136;
const NODE_STD_HEIGHT = 64;
const NODE_CMP_HEIGHT = 56;
const NODE_MIN_WIDTH = 100;
const NODE_MAX_WIDTH = 150;
const PORT_STEP = 10;
const ANCHOR_X = 110;
const ANCHOR_Y = 300;
const MAIN_ROW = 2;
const FOCUS_PAD = 16;
const SLIDE_DURATION_MS = 400;

const ENDPOINT_NODES = new Set(["user", "answer"]);

let _measureCtx = null;
let _cachedFontFamily = null;
let _svgMeasureEls = null;

function getUiFontFamily() {
  if (_cachedFontFamily) return _cachedFontFamily;
  if (typeof document !== "undefined" && typeof getComputedStyle === "function" && document.body) {
    const fam = getComputedStyle(document.body).fontFamily;
    if (fam) {
      _cachedFontFamily = fam;
      return fam;
    }
  }
  return 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
}

function getSvgMeasureEls() {
  if (typeof document === "undefined" || !document.body) return null;
  if (_svgMeasureEls && _svgMeasureEls.svg.isConnected) return _svgMeasureEls;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText = "position:absolute;left:-9999px;top:-9999px;width:0;height:0;visibility:hidden;pointer-events:none;overflow:visible";
  const titleEl = document.createElementNS(SVG_NS, "text");
  titleEl.setAttribute("class", "arch-node-title");
  const subEl = document.createElementNS(SVG_NS, "text");
  subEl.setAttribute("class", "arch-node-subtitle");
  const edgeEl = document.createElementNS(SVG_NS, "text");
  edgeEl.setAttribute("class", "arch-edge-label-text");
  svg.appendChild(titleEl);
  svg.appendChild(subEl);
  svg.appendChild(edgeEl);
  document.body.appendChild(svg);
  _svgMeasureEls = { svg, titleEl, subEl, edgeEl };
  return _svgMeasureEls;
}

function measureTextWidth(text, weight, sizePx, kind = null) {
  if (!text) return 0;
  const svgEls = getSvgMeasureEls();
  if (svgEls) {
    const el = kind === "title" ? svgEls.titleEl : kind === "sub" ? svgEls.subEl : kind === "edge" ? svgEls.edgeEl : null;
    if (el && el.getComputedTextLength) {
      el.textContent = text;
      const w = el.getComputedTextLength();
      if (w > 0) return w;
    }
  }
  if (typeof document !== "undefined") {
    if (!_measureCtx) {
      const canvas = document.createElement("canvas");
      _measureCtx = canvas.getContext ? canvas.getContext("2d") : null;
    }
    if (_measureCtx) {
      _measureCtx.font = `${weight} ${sizePx}px ${getUiFontFamily()}`;
      return _measureCtx.measureText(text).width;
    }
  }
  return text.length * sizePx * (weight >= 700 ? 0.58 : 0.52);
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Fixed 5-row master layout for AI System Design (Section 6).
 * Rows: R0 ingestion, R1 retrieval, R2 main lane, R3 memory and tools, R4 quality.
 */
export const MASTER_NODES = {
  "user":       { col: 0,  row: 2, kind: "Entry",    title: "Users",          subtitle: "Questions" },
  "llm-bare":   { col: 3,  row: 2, kind: "Model",    title: "LLM API",        subtitle: "Hosted model" },
  "app":        { col: 1,  row: 2, kind: "Compute",  title: "App server",     subtitle: "Auth + limits" },
  "orch":       { col: 3,  row: 2, kind: "Compute",  title: "Orchestrator",   subtitle: "Builds prompts" },
  "llm":        { col: 8,  row: 2, kind: "Model",    title: "LLM",            subtitle: "Hosted model" },
  "answer":     { col: 10, row: 2, kind: "Output",   title: "Answer",         subtitle: "To the user" },
  "prompt":     { col: 6,  row: 2, kind: "Compute",  title: "Prompt builder", subtitle: "Rules + format" },
  "docs":       { col: 2,  row: 0, kind: "Source",   title: "Documents",      subtitle: "Policies, help" },
  "embedder":   { col: 4,  row: 0, kind: "Model",    title: "Embedder",       subtitle: "Text to vectors" },
  "vdb":        { col: 5,  row: 0, kind: "Storage",  title: "Vector DB",      subtitle: "Nearest chunks" },
  "retriever":  { col: 5,  row: 1, kind: "Compute",  title: "Retriever",      subtitle: "Top-k search" },
  "chunker":    { col: 3,  row: 0, kind: "Compute",  title: "Chunker",        subtitle: "Split + overlap" },
  "bm25":       { col: 6,  row: 0, kind: "Storage",  title: "Keyword index",  subtitle: "BM25" },
  "reranker":   { col: 6,  row: 1, kind: "Model",    title: "Reranker",       subtitle: "Best 3 to 5" },
  "rewriter":   { col: 4,  row: 1, kind: "Model",    title: "Query rewriter", subtitle: "Clear search" },
  "session":    { col: 3,  row: 3, kind: "Storage",  title: "Session store",  subtitle: "Chat history" },
  "summarizer": { col: 2,  row: 3, kind: "Model",    title: "Summarizer",     subtitle: "Older turns" },
  "ltm":        { col: 4,  row: 3, kind: "Storage",  title: "Long-term mem",  subtitle: "Saved facts" },
  "tools":      { col: 6,  row: 3, kind: "External", title: "Tools / APIs",   subtitle: "Orders, refunds" },
  "human":      { col: 7,  row: 3, kind: "Human",    title: "Human approval", subtitle: "Risky actions" },
  "guard-in":   { col: 2,  row: 2, kind: "Safety",   title: "Input guard",    subtitle: "Checks input" },
  "guard-out":  { col: 9,  row: 2, kind: "Safety",   title: "Output guard",   subtitle: "Checks answer" },
  "cache":      { col: 1,  row: 3, kind: "Memory",   title: "Cache",          subtitle: "Exact + semantic" },
  "router":     { col: 7,  row: 2, kind: "Router",   title: "Router",         subtitle: "Easy vs hard" },
  "llm-small":  { col: 8,  row: 3, kind: "Model",    title: "Small model",    subtitle: "Cheap, fast" },
  "llm-backup": { col: 8,  row: 1, kind: "Model",    title: "Fallback model", subtitle: "Second provider" },
  "evalset":    { col: 1,  row: 4, kind: "Quality",  title: "Test set",       subtitle: "Real questions" },
  "judge":      { col: 2,  row: 4, kind: "Quality",  title: "Eval runner",    subtitle: "Metrics, judge" },
  "traces":     { col: 6,  row: 4, kind: "Quality",  title: "Logs & traces",  subtitle: "Prompts, calls" },
  "dash":       { col: 7,  row: 4, kind: "Quality",  title: "Dashboard",      subtitle: "Cost, latency" }
};

export function getNodeSize(id, override = null) {
  const base = MASTER_NODES[id];
  if (!base) {
    return { width: NODE_STD_WIDTH, height: NODE_STD_HEIGHT };
  }
  const spec = override ? { ...base, ...override } : base;
  const titleW = measureTextWidth(spec.title || "", 700, 14, "title");
  const subW = measureTextWidth(spec.subtitle || "", 500, 12, "sub");
  const longest = Math.max(titleW, subW);
  const width = clamp(Math.ceil(longest + 24), NODE_MIN_WIDTH, NODE_MAX_WIDTH);
  const height = ENDPOINT_NODES.has(id) ? NODE_CMP_HEIGHT : NODE_STD_HEIGHT;
  return { width, height };
}

export function computeCompactPositions(visibleNodes) {
  const ids = Array.from(visibleNodes || []).filter((id) => Boolean(MASTER_NODES[id]));
  const cols = Array.from(new Set(ids.map((id) => MASTER_NODES[id].col))).sort((a, b) => a - b);
  const rows = Array.from(new Set(ids.map((id) => MASTER_NODES[id].row))).sort((a, b) => a - b);

  const colRankMap = new Map(cols.map((c, idx) => [c, idx]));
  const rowRankMap = new Map(rows.map((r, idx) => [r, idx]));
  const mainRowIdx = rows.indexOf(MAIN_ROW);
  const anchorRank = mainRowIdx >= 0 ? mainRowIdx : 0;

  const positions = new Map();
  for (const id of ids) {
    const n = MASTER_NODES[id];
    const colRank = colRankMap.get(n.col) ?? 0;
    const rowRank = rowRankMap.get(n.row) ?? 0;
    positions.set(id, {
      x: ANCHOR_X + colRank * COL_PITCH,
      y: ANCHOR_Y + (rowRank - anchorRank) * ROW_PITCH
    });
  }
  return positions;
}

export function pos(id, visibleNodes = null) {
  if (visibleNodes) {
    return computeCompactPositions(visibleNodes).get(id) || null;
  }
  const n = MASTER_NODES[id];
  if (!n) return null;
  return {
    x: ANCHOR_X + n.col * COL_PITCH,
    y: ANCHOR_Y + (n.row - MAIN_ROW) * ROW_PITCH
  };
}

function edgeKey(fromId, toId) {
  if (Array.isArray(fromId)) return `${fromId[0]}->${fromId[1]}`;
  if (fromId && typeof fromId === "object") return `${fromId.from}->${fromId.to}`;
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
  const currentFixLabels = {};

  for (const raw of firstStage.initialTopology.edges) {
    const spec = normalizeEdgeSpec(raw);
    edgeMap.set(edgeKey(spec), spec);
  }

  for (let i = 0; i <= stageIndex; i++) {
    const stage = stages[i];
    if (!stage) continue;

    if (stage.setup) {
      for (const id of stage.setup.removeNodes || []) nodeSet.delete(id);
      for (const id of stage.setup.addNodes || []) nodeSet.add(id);
      for (const raw of stage.setup.removeEdges || []) {
        const spec = normalizeEdgeSpec(raw);
        const key = edgeKey(spec);
        edgeMap.delete(key);
        delete highlightedEdges[key];
      }
      for (const raw of stage.setup.addEdges || []) {
        const spec = normalizeEdgeSpec(raw);
        edgeMap.set(edgeKey(spec), spec);
      }
    }

    if (!stage.fix) continue;
    const shouldApply = i < stageIndex || includeFix;
    if (!shouldApply) continue;

    for (const id of stage.fix.removeNodes || []) nodeSet.delete(id);
    for (const id of stage.fix.addNodes || []) nodeSet.add(id);
    for (const raw of stage.fix.removeEdges || []) {
      const spec = normalizeEdgeSpec(raw);
      const key = edgeKey(spec);
      edgeMap.delete(key);
      delete highlightedEdges[key];
    }
    for (const raw of stage.fix.addEdges || []) {
      const spec = normalizeEdgeSpec(raw);
      const key = edgeKey(spec);
      edgeMap.set(key, spec);
      if (i === stageIndex && includeFix && (spec.label || spec.kind === "return")) {
        currentFixLabels[key] = spec.label || "tool call";
      }
    }
    for (const raw of stage.fix.highlightEdges || []) {
      const spec = normalizeEdgeSpec(raw);
      const key = edgeKey(spec);
      const lbl = stage.fix.edgeLabel || spec.label || "";
      highlightedEdges[key] = lbl;
      if (i === stageIndex && includeFix && lbl) {
        currentFixLabels[key] = lbl;
      }
    }
    for (const [id, patch] of Object.entries(stage.fix.updateNodes || {})) {
      nodeUpdates[id] = { ...(nodeUpdates[id] || {}), ...patch };
    }
    if (i === stageIndex && includeFix) {
      currentFixEdges = (stage.fix.addEdges || []).map((raw) => {
        const spec = normalizeEdgeSpec(raw);
        return [spec.from, spec.to];
      });
    }
  }

  return {
    nodes: Array.from(nodeSet),
    edges: Array.from(edgeMap.values()),
    highlightedEdges,
    nodeUpdates,
    currentFixEdges,
    currentFixLabels
  };
}

export class ArchitectureGraph {
  constructor(svgEl, { minimapEl = null, onFitAllChange = null, onGeometryFrame = null } = {}) {
    this.svg = svgEl;
    this.cameraEl = svgEl.querySelector("#camera");
    this.edgesLayer = svgEl.querySelector("#svg-edges");
    this.nodesLayer = svgEl.querySelector("#svg-nodes");
    this.minimapEl = minimapEl;
    this.onFitAllChange = onFitAllChange;
    this.onGeometryFrame = onGeometryFrame;

    this.nodeElements = new Map();
    this.edgeElements = new Map();
    this.edgeSpecsByKey = new Map();
    this.edgeLabelData = new Map();
    this._laneCaptions = { offEl: null, onEl: null };
    this._positions = new Map();
    this._targetPositions = null;
    this._slideRafId = null;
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

  _getPos(id, useTarget = false) {
    if (useTarget && this._targetPositions?.has(id)) {
      return this._targetPositions.get(id);
    }
    if (this._positions.has(id)) {
      return this._positions.get(id);
    }
    return pos(id, this.topology.nodes);
  }

  _cancelSlideAnimation() {
    if (this._slideRafId !== null) {
      cancelAnimationFrame(this._slideRafId);
      this._slideRafId = null;
    }
  }

  _getNodeSize(id) {
    return getNodeSize(id, this.topology?.nodeUpdates?.[id]);
  }

  _getNodesBounds(nodeIds, useTarget = false) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let count = 0;

    for (const id of nodeIds) {
      const p = this._getPos(id, useTarget);
      if (!p) continue;
      const size = this._getNodeSize(id);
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
    const world = this._getNodesBounds(this.topology.nodes, true);
    if (!world) return { tx, ty };

    const W = this._lastW;
    const H = this._lastH;
    const padX = 28;
    const padY = 28;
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

    const world = this._getNodesBounds(this.topology.nodes, true);
    const focus = this._getNodesBounds(this._focusIds, true) || world;
    if (!focus || !world) return;

    const W = this._lastW;
    const H = this._lastH;
    const focusW = focus.width + FOCUS_PAD * 2;
    const focusH = focus.height + FOCUS_PAD * 2;
    const scale = Math.min(1, W / focusW, H / focusH);
    this._scale = scale;

    let rawTx = W / 2 - focus.cx * scale;
    let rawTy = H / 2 - focus.cy * scale;

    if (world.width * scale <= W - FOCUS_PAD * 2) {
      rawTx = (W - world.width * scale) / 2 - world.minX * scale;
    } else {
      rawTx = clamp(rawTx, W - FOCUS_PAD - world.maxX * scale, FOCUS_PAD - world.minX * scale);

      // Avoid slicing a trailing/leading boundary node right on the canvas edge when focus has slack
      const worldRightScreen = world.maxX * scale + rawTx;
      const worldLeftScreen = world.minX * scale + rawTx;
      const focusLeftScreen = (focus.minX - FOCUS_PAD) * scale + rawTx;
      const focusRightScreen = (focus.maxX + FOCUS_PAD) * scale + rawTx;

      if (worldRightScreen > W - FOCUS_PAD && worldRightScreen < W + 140 && focusLeftScreen > FOCUS_PAD) {
        const shiftLeft = Math.min(worldRightScreen - (W - FOCUS_PAD), focusLeftScreen - FOCUS_PAD);
        rawTx -= shiftLeft;
      } else if (worldLeftScreen < FOCUS_PAD && worldLeftScreen > -140 && focusRightScreen < W - FOCUS_PAD) {
        const shiftRight = Math.min(FOCUS_PAD - worldLeftScreen, W - FOCUS_PAD - focusRightScreen);
        rawTx += shiftRight;
      }

      const minFocusTx = W - (focus.maxX + FOCUS_PAD) * scale;
      const maxFocusTx = FOCUS_PAD - focus.minX * scale;
      if (minFocusTx <= maxFocusTx) {
        rawTx = clamp(rawTx, minFocusTx, maxFocusTx);
      }
    }

    if (world.height * scale <= H - FOCUS_PAD * 2) {
      rawTy = (H - world.height * scale) / 2 - world.minY * scale;
    } else {
      rawTy = clamp(rawTy, H - FOCUS_PAD - world.maxY * scale, FOCUS_PAD - world.minY * scale);
      const minFocusTy = H - (focus.maxY + FOCUS_PAD) * scale;
      const maxFocusTy = FOCUS_PAD - focus.minY * scale;
      if (minFocusTy <= maxFocusTy) {
        rawTy = clamp(rawTy, minFocusTy, maxFocusTy);
      }
    }

    this._tx = rawTx;
    this._ty = rawTy;
    this._applyCameraTransform({ instant });
  }

  fitAll({ instant = false } = {}) {
    const world = this._getNodesBounds(this.topology.nodes, true);
    if (!world) return;

    this._isFitAll = true;
    this.svg.classList.add("is-fit-all");
    this.onFitAllChange?.(true);

    const W = this._lastW;
    const H = this._lastH;
    const padX = 28;
    const padY = 28;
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

  renderTopology(
    topology,
    { animateAdded = false, addedNodes = [], addedEdges = [], customPositions = null, targetPositions = null } = {}
  ) {
    this._cancelSlideAnimation();

    const addedNodeSet = new Set(addedNodes);
    const newFixEdges = (addedEdges.length ? addedEdges : topology.currentFixEdges || []).map((e) =>
      normalizeEdgeSpec(e)
    );
    const newFixEdgeSet = new Set(newFixEdges.map((e) => edgeKey(e)));
    const addedEdgeSet = new Set(addedEdges.map((e) => edgeKey(normalizeEdgeSpec(e))));
    const highlighted = topology.highlightedEdges || {};
    const currentFixLabels = topology.currentFixLabels || {};
    const nodeUpdates = topology.nodeUpdates || {};
    const normalizedEdges = (topology.edges || []).map((e) => normalizeEdgeSpec(e));

    this.topology = {
      nodes: [...topology.nodes],
      edges: normalizedEdges,
      highlightedEdges: { ...highlighted },
      nodeUpdates: { ...nodeUpdates },
      currentFixEdges: newFixEdges,
      currentFixLabels: { ...currentFixLabels }
    };

    const computedTargets = targetPositions ? new Map(targetPositions) : computeCompactPositions(this.topology.nodes);
    this._targetPositions = computedTargets;
    this._positions = customPositions ? new Map(customPositions) : new Map(computedTargets);

    this._syncViewportSize();

    this.edgesLayer.innerHTML = "";
    this.nodesLayer.innerHTML = "";
    this.edgeElements.clear();
    this.edgeSpecsByKey.clear();
    this.edgeLabelData.clear();
    this.nodeElements.clear();
    this._hoveredNode = null;

    this._renderLaneCaptions();

    const { outPorts, inPorts } = this._computeEdgePorts(this.topology.edges);

    // Draw standard edges before highlighted / new-fix / return edges
    const orderedEdges = [...this.topology.edges].sort((e1, e2) => {
      const k1 = edgeKey(e1);
      const k2 = edgeKey(e2);
      const p1 = k1 in highlighted || newFixEdgeSet.has(k1) || e1.kind === "return" ? 1 : 0;
      const p2 = k2 in highlighted || newFixEdgeSet.has(k2) || e2.kind === "return" ? 1 : 0;
      return p1 - p2;
    });

    const pendingLabels = [];

    for (const edgeSpec of orderedEdges) {
      const key = edgeKey(edgeSpec);
      const created = this._createEdgeElement(
        edgeSpec,
        outPorts.get(key) || 0,
        inPorts.get(key) || 0
      );
      if (!created) continue;
      const { path, labelPos, dotPos, gapWidth } = created;
      if (key in highlighted) {
        path.classList.add("is-highlighted");
        path.setAttribute("marker-end", "url(#arrow-active)");
        if (edgeSpec.kind === "spoke") {
          path.setAttribute("marker-start", "url(#arrow-active)");
        }
      }
      if (newFixEdgeSet.has(key)) {
        path.classList.add("is-new-fix");
        path.setAttribute("marker-end", "url(#arrow-active)");
        if (edgeSpec.kind === "spoke") {
          path.setAttribute("marker-start", "url(#arrow-active)");
        }
      }
      if (animateAdded && addedEdgeSet.has(key)) {
        path.classList.add("is-entering");
      }
      const streamTag = highlighted[key] || edgeSpec.label || "";
      if (streamTag === "stream" || streamTag === "streaming") {
        path.classList.add("is-streaming");
      }
      this.edgesLayer.appendChild(path);
      this.edgeElements.set(key, path);
      this.edgeSpecsByKey.set(key, edgeSpec);

      const labelText = currentFixLabels[key] || "";
      if (labelText) {
        const estimatedPillW = Math.max(46, Math.round(measureTextWidth(labelText, 700, 12, "edge") + 14));
        const fitsInGap = Number.isFinite(gapWidth) && estimatedPillW <= gapWidth - 8;
        if (fitsInGap && labelPos) {
          const labelGroup = this._createEdgeLabel(path, labelText, labelPos);
          if (labelGroup) {
            pendingLabels.push(labelGroup);
            this.edgeLabelData.set(key, { kind: "pill", labelGroup, edgeSpec, labelText });
          }
        } else {
          const dotGroup = this._createEdgeDotMarker(path, labelText, dotPos || labelPos);
          if (dotGroup) {
            pendingLabels.push(dotGroup);
            this.edgeLabelData.set(key, { kind: "dot", dotGroup, edgeSpec, labelText });
          }
        }
      }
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

  _getLaneBounds(rowNum) {
    let minLeft = Infinity;
    let rowY = null;
    for (const id of this.topology.nodes) {
      if (MASTER_NODES[id]?.row !== rowNum) continue;
      const p = this._getPos(id);
      if (!p) continue;
      const { width } = this._getNodeSize(id);
      minLeft = Math.min(minLeft, p.x - width / 2);
      rowY = p.y;
    }
    if (!Number.isFinite(minLeft) || rowY === null) return null;
    return { x: Math.round(minLeft), y: Math.round(rowY - NODE_STD_HEIGHT / 2 - 12) };
  }

  _renderLaneCaptions() {
    this._laneCaptions = { offEl: null, onEl: null };

    const offBounds = this._getLaneBounds(0);
    if (offBounds) {
      const offLabel = createSvgEl("text", {
        class: "arch-lane-caption",
        x: offBounds.x,
        y: offBounds.y
      });
      offLabel.textContent = "Offline: prepare documents";
      this.edgesLayer.appendChild(offLabel);
      this._laneCaptions.offEl = offLabel;
    }

    const onBounds = this._getLaneBounds(2);
    if (onBounds) {
      const onLabel = createSvgEl("text", {
        class: "arch-lane-caption",
        x: onBounds.x,
        y: onBounds.y
      });
      onLabel.textContent = "Online: answer a question";
      this.edgesLayer.appendChild(onLabel);
      this._laneCaptions.onEl = onLabel;
    }
  }

  _updateLaneCaptions() {
    const offBounds = this._getLaneBounds(0);
    if (offBounds && this._laneCaptions.offEl) {
      this._laneCaptions.offEl.setAttribute("x", String(offBounds.x));
      this._laneCaptions.offEl.setAttribute("y", String(offBounds.y));
    }
    const onBounds = this._getLaneBounds(2);
    if (onBounds && this._laneCaptions.onEl) {
      this._laneCaptions.onEl.setAttribute("x", String(onBounds.x));
      this._laneCaptions.onEl.setAttribute("y", String(onBounds.y));
    }
  }

  _computeEdgePorts(edges) {
    const outPorts = new Map();
    const inPorts = new Map();
    const outgoingByNode = new Map();
    const incomingByNode = new Map();

    for (const edge of edges) {
      if (edge.kind === "spoke" || edge.kind === "return") continue;
      const pFrom = this._getPos(edge.from);
      const pTo = this._getPos(edge.to);
      if (!pFrom || !pTo || pFrom.x >= pTo.x) continue;

      if (!outgoingByNode.has(edge.from)) outgoingByNode.set(edge.from, []);
      outgoingByNode.get(edge.from).push(edge.to);

      if (!incomingByNode.has(edge.to)) incomingByNode.set(edge.to, []);
      incomingByNode.get(edge.to).push(edge.from);
    }

    for (const [fromId, targets] of outgoingByNode.entries()) {
      targets.sort((a, b) => this._getPos(a).y - this._getPos(b).y || this._getPos(a).x - this._getPos(b).x);
      const n = targets.length;
      targets.forEach((toId, i) => {
        outPorts.set(edgeKey(fromId, toId), (i - (n - 1) / 2) * PORT_STEP);
      });
    }

    for (const [toId, sources] of incomingByNode.entries()) {
      sources.sort((a, b) => this._getPos(a).y - this._getPos(b).y || this._getPos(a).x - this._getPos(b).x);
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
      const labelTextEl = labelGroup.querySelector(".arch-edge-label-text");
      if (!rect || !labelTextEl) continue;
      const cx = parseFloat(labelTextEl.getAttribute("data-cx"));
      const cy = parseFloat(labelTextEl.getAttribute("data-cy"));
      if (Number.isNaN(cx) || Number.isNaN(cy)) continue;
      const textLen = this._measureSvgTextLength(labelTextEl) || 56;
      const compactText = labelTextEl.classList.contains("is-compact");
      const w = Math.max(compactText ? 46 : 56, Math.round(textLen + (compactText ? 10 : 14)));
      const h = 22;
      const rx = Math.round(cx - w / 2);
      rect.setAttribute("x", String(rx));
      rect.setAttribute("y", String(Math.round(cy - h / 2)));
      rect.setAttribute("width", String(w));
      rect.setAttribute("height", String(h));
      rect.setAttribute("rx", String(h / 2));
      labelTextEl.setAttribute("x", String(Math.round(cx)));
      labelTextEl.setAttribute("y", String(Math.round(cy + 4)));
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
    const { width: nodeW, height: nodeH } = this._getNodeSize(nodeId);
    const padXHeader = 6;
    const padXBody = 8;
    const maxTextW = Math.max(56, nodeW - padXBody * 2);
    const headerH = clamp(Math.round(nodeH * 0.30), 17, 21);

    const headerBand = group.querySelector(".arch-node-header");
    if (headerBand) {
      headerBand.setAttribute("height", String(headerH));
    }

    const chipBg = group.querySelector(".arch-chip-bg");
    const chipText = group.querySelector(".arch-chip-text");
    const kindText = group.querySelector(".arch-node-kind");

    let chipW = 34;
    let chipX = nodeW - chipW - padXHeader;
    if (chipBg && chipText) {
      const chipTextLen = this._measureSvgTextLength(chipText) || 22;
      chipW = Math.max(24, Math.round(chipTextLen + 10));
      const chipH = Math.max(14, Math.round(headerH * 0.72));
      const chipY = Math.round((headerH - chipH) / 2);
      chipX = Math.max(4, nodeW - chipW - padXHeader);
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
      kindText.setAttribute("x", String(padXHeader));
      kindText.setAttribute("y", String(Math.round(headerH / 2 + 3.5)));
      const kindLen = this._measureSvgTextLength(kindText);
      const availableForKind = chipX - padXHeader - 5;
      kindText.style.display = kindLen > availableForKind ? "none" : "";
    }

    const titleEl = group.querySelector(".arch-node-title");
    const subEl = group.querySelector(".arch-node-subtitle");
    const bodyTop = headerH;
    const bodyH = nodeH - headerH;

    const rawTitle = titleEl ? titleEl.dataset.rawText || titleEl.textContent || "" : "";
    const rawSub = subEl ? subEl.dataset.rawText || subEl.textContent || "" : "";

    const titleLineH = 15;
    const titleToSubGap = 16.5;
    const subLineH = 14;

    const visualBlockH = (rawSub ? titleToSubGap : 0) + 13;
    const titleStartY = Math.max(
      bodyTop + 12.5,
      Math.round(bodyTop + (bodyH - visualBlockH) / 2 + 10.5)
    );

    if (titleEl) {
      this._wrapSvgText(titleEl, rawTitle, maxTextW, padXBody, titleStartY, titleLineH, 1);
    }

    if (subEl) {
      const subStartY = Math.round(titleStartY + titleToSubGap);
      this._wrapSvgText(subEl, rawSub, maxTextW, padXBody, subStartY, subLineH, 1);
    }
  }

  _truncateWithEllipsis(el, line, maxW) {
    if (!line || !el.getComputedTextLength) return line;
    el.textContent = line;
    if (el.getComputedTextLength() <= maxW) return line;
    let trimmed = line;
    while (trimmed.length > 1) {
      trimmed = trimmed.slice(0, -1).trimEnd();
      const candidate = `${trimmed}...`;
      el.textContent = candidate;
      if (el.getComputedTextLength() <= maxW) return candidate;
    }
    return "...";
  }

  _buildWrappedLines(el, rawText, maxW, maxLines) {
    if (!rawText) return [""];
    el.textContent = rawText;
    if (!el.getComputedTextLength || el.getComputedTextLength() <= maxW) {
      return [rawText];
    }
    if (maxLines <= 1) {
      return [this._truncateWithEllipsis(el, rawText, maxW)];
    }
    const words = rawText.split(/\s+/).filter(Boolean);
    if (words.length <= 1) {
      return [this._truncateWithEllipsis(el, rawText, maxW)];
    }

    const lines = [];
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = `${current} ${words[i]}`;
      el.textContent = next;
      if (el.getComputedTextLength() <= maxW) {
        current = next;
      } else if (lines.length < maxLines - 1) {
        lines.push(current);
        current = words[i];
      } else {
        current = this._truncateWithEllipsis(el, next, maxW);
        break;
      }
    }
    lines.push(this._truncateWithEllipsis(el, current, maxW));
    return lines.slice(0, maxLines);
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
    this._cancelSlideAnimation();
    const prevPositions = new Map(this._positions);
    const prevNodes = new Set(this.topology.nodes);
    const prevEdges = new Set(this.topology.edges.map((e) => edgeKey(e)));

    const nextNodes = new Set(this.topology.nodes);
    const nextEdgeMap = new Map(
      this.topology.edges.map((e) => [edgeKey(e), e])
    );
    const nextHighlighted = { ...(this.topology.highlightedEdges || {}) };
    const nextUpdates = { ...(this.topology.nodeUpdates || {}) };
    const nextCurrentFixLabels = {};

    for (const id of fix.removeNodes || []) nextNodes.delete(id);
    for (const id of fix.addNodes || []) nextNodes.add(id);
    for (const raw of fix.removeEdges || []) {
      const key = edgeKey(normalizeEdgeSpec(raw));
      nextEdgeMap.delete(key);
      delete nextHighlighted[key];
    }
    for (const raw of fix.addEdges || []) {
      const spec = normalizeEdgeSpec(raw);
      const key = edgeKey(spec);
      nextEdgeMap.set(key, spec);
      if (spec.label || spec.kind === "return") {
        nextCurrentFixLabels[key] = spec.label || "tool call";
      }
    }
    for (const raw of fix.highlightEdges || []) {
      const spec = normalizeEdgeSpec(raw);
      const key = edgeKey(spec);
      const lbl = fix.edgeLabel || spec.label || "";
      nextHighlighted[key] = lbl;
      if (lbl) {
        nextCurrentFixLabels[key] = lbl;
      }
    }
    for (const [id, patch] of Object.entries(fix.updateNodes || {})) {
      nextUpdates[id] = { ...(nextUpdates[id] || {}), ...patch };
    }

    const addedNodes = Array.from(nextNodes).filter((id) => !prevNodes.has(id));
    const addedEdges = Array.from(nextEdgeMap.values()).filter(
      (e) => !prevEdges.has(edgeKey(e))
    );

    const nextNodeList = Array.from(nextNodes);
    const targetPositions = computeCompactPositions(nextNodeList);
    const nextTopo = {
      nodes: nextNodeList,
      edges: Array.from(nextEdgeMap.values()),
      highlightedEdges: nextHighlighted,
      nodeUpdates: nextUpdates,
      currentFixLabels: nextCurrentFixLabels
    };

    const movedIds = nextNodeList.filter((id) => {
      if (!prevNodes.has(id)) return false;
      const from = prevPositions.get(id);
      const to = targetPositions.get(id);
      return from && to && (Math.abs(to.x - from.x) > 0.5 || Math.abs(to.y - from.y) > 0.5);
    });

    if (!movedIds.length || prefersReducedMotion()) {
      this.renderTopology(nextTopo, { animateAdded: true, addedNodes, addedEdges, targetPositions });
      return;
    }

    const startPositions = new Map();
    for (const id of nextNodeList) {
      startPositions.set(id, prevNodes.has(id) && prevPositions.has(id) ? prevPositions.get(id) : targetPositions.get(id));
    }

    this.renderTopology(nextTopo, {
      animateAdded: true,
      addedNodes,
      addedEdges,
      customPositions: startPositions,
      targetPositions
    });

    const startTime = performance.now();
    const tick = (now) => {
      const rawT = Math.min(1, (now - startTime) / SLIDE_DURATION_MS);
      const ease = easeOutCubic(rawT);

      const framePositions = new Map();
      for (const id of nextNodeList) {
        const s = startPositions.get(id);
        const e = targetPositions.get(id);
        if (!s || !e) continue;
        framePositions.set(id, {
          x: s.x + (e.x - s.x) * ease,
          y: s.y + (e.y - s.y) * ease
        });
      }
      this._positions = framePositions;
      this._repositionLiveGeometry();
      this.onGeometryFrame?.();

      if (rawT < 1) {
        this._slideRafId = requestAnimationFrame(tick);
      } else {
        this._slideRafId = null;
        this._positions = new Map(targetPositions);
        this._repositionLiveGeometry();
        this._renderMinimap();
        this.onGeometryFrame?.();
      }
    };

    this._slideRafId = requestAnimationFrame(tick);
  }

  _repositionLiveGeometry() {
    for (const [nodeId, group] of this.nodeElements.entries()) {
      const p = this._getPos(nodeId);
      if (!p) continue;
      const { width, height } = this._getNodeSize(nodeId);
      const left = p.x - width / 2;
      const top = p.y - height / 2;
      group.setAttribute("transform", `translate(${left.toFixed(2)}, ${top.toFixed(2)})`);
    }

    const { outPorts, inPorts } = this._computeEdgePorts(this.topology.edges);
    for (const [key, pathEl] of this.edgeElements.entries()) {
      const edgeSpec = this.edgeSpecsByKey.get(key);
      if (!edgeSpec) continue;
      const geom = this._computeEdgeGeometry(edgeSpec, outPorts.get(key) || 0, inPorts.get(key) || 0);
      if (!geom) continue;
      pathEl.setAttribute("d", geom.d);

      const labelEntry = this.edgeLabelData.get(key);
      if (labelEntry?.kind === "pill" && labelEntry.labelGroup) {
        const pt = geom.labelPos || pathEl.getPointAtLength(pathEl.getTotalLength() * 0.5);
        const rect = labelEntry.labelGroup.querySelector(".arch-edge-label-bg");
        const text = labelEntry.labelGroup.querySelector(".arch-edge-label-text");
        if (text) {
          text.setAttribute("data-cx", String(pt.x));
          text.setAttribute("data-cy", String(pt.y));
          text.setAttribute("x", String(Math.round(pt.x)));
          text.setAttribute("y", String(Math.round(pt.y + 4)));
        }
        if (rect) {
          const w = parseFloat(rect.getAttribute("width")) || 56;
          const h = parseFloat(rect.getAttribute("height")) || 22;
          rect.setAttribute("x", String(Math.round(pt.x - w / 2)));
          rect.setAttribute("y", String(Math.round(pt.y - h / 2)));
        }
      } else if (labelEntry?.kind === "dot" && labelEntry.dotGroup) {
        const pt = geom.dotPos || geom.labelPos || pathEl.getPointAtLength(pathEl.getTotalLength() * 0.5);
        const circle = labelEntry.dotGroup.querySelector(".arch-edge-label-dot");
        if (circle) {
          circle.setAttribute("cx", String(Math.round(pt.x)));
          circle.setAttribute("cy", String(Math.round(pt.y)));
        }
      }
    }

    this._updateLaneCaptions();
    this._renderMinimap();
  }

  getTopologyEdges() {
    return this.topology.edges;
  }

  getEdgePath(fromId, toId) {
    return this.edgeElements.get(edgeKey(fromId, toId)) || this.edgeElements.get(edgeKey(toId, fromId)) || null;
  }

  getOutgoingEdges(nodeId) {
    const out = [];
    for (const e of this.topology.edges) {
      if (e.from === nodeId) out.push(e.to);
      else if (e.kind === "spoke" && e.to === nodeId) out.push(e.from);
    }
    return out;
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

  _createEdgeLabel(pathEl, text, overridePos = null) {
    if (!text) return null;
    const len = pathEl.getTotalLength();
    const pt = overridePos || pathEl.getPointAtLength(len * 0.5);
    const width = Math.max(56, text.length * 7.2 + 14);
    const height = 22;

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

  _createEdgeDotMarker(pathEl, text, overridePos = null) {
    if (!text) return null;
    const len = pathEl.getTotalLength();
    const pt = overridePos || pathEl.getPointAtLength(len * 0.5);

    pathEl.classList.add("has-label-tooltip");
    pathEl.setAttribute("tabindex", "0");
    pathEl.setAttribute("aria-label", text);
    if (!pathEl.querySelector("title")) {
      const pathTitle = createSvgEl("title");
      pathTitle.textContent = text;
      pathEl.appendChild(pathTitle);
    }

    const g = createSvgEl("g", {
      class: "arch-edge-dot-group",
      tabindex: "0",
      role: "img",
      "aria-label": text
    });
    const dotTitle = createSvgEl("title");
    dotTitle.textContent = text;
    g.appendChild(dotTitle);
    g.appendChild(
      createSvgEl("circle", {
        class: "arch-edge-label-dot",
        cx: Math.round(pt.x),
        cy: Math.round(pt.y),
        r: "4.5"
      })
    );
    return g;
  }

  resetAllStatuses(state = "ok", label = "OK") {
    for (const nodeId of this.nodeElements.keys()) {
      if (nodeId === "user") {
        this.setNodeStatus(nodeId, "ok", "Active");
      } else {
        this.setNodeStatus(nodeId, state, label);
      }
    }
  }

  setPartitionOverlay() {
    // Unused in AI simulator; retained as no-op for caller compatibility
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
    for (const edgeSpec of this.topology.edges) {
      const p1 = this._getPos(edgeSpec.from);
      const p2 = this._getPos(edgeSpec.to);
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
      const p = this._getPos(nodeId);
      if (!p) continue;
      const spec = MASTER_NODES[nodeId];
      const size = this._getNodeSize(nodeId);
      const w = Math.max(5, size.width * mScale);
      const h = Math.max(4, size.height * mScale);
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

  _computeEdgeGeometry(edgeSpec, outOffset = 0, inOffset = 0) {
    const { from: fromId, to: toId, kind } = edgeSpec;
    const from = this._getPos(fromId);
    const to = this._getPos(toId);
    if (!from || !to) return null;
    const fromSize = this._getNodeSize(fromId);
    const toSize = this._getNodeSize(toId);

    // Return arc (section 7.2): dashed arc along the gap between Row 2 and Row 3 (never crosses nodes)
    if (kind === "return") {
      const x1 = from.x - 18;
      const y1 = from.y + fromSize.height / 2;
      const x2 = to.x + 48;
      const y2 = to.y + toSize.height / 2;
      const gapY = Math.round(from.y + 58);
      const r = 8;
      const d = `M ${x1} ${y1} L ${x1} ${gapY - r} Q ${x1} ${gapY} ${x1 - r} ${gapY} L ${x2 + r} ${gapY} Q ${x2} ${gapY} ${x2} ${gapY - r} L ${x2} ${y2}`;
      const cx = Math.round((x1 - r + x2 + r) / 2);
      const straightLen = Math.abs((x1 - r) - (x2 + r));
      return {
        d,
        cls: "arch-edge is-return",
        markerEnd: "url(#arrow-default)",
        markerStart: null,
        labelPos: { x: cx, y: gapY - 14 },
        dotPos: { x: cx, y: gapY },
        gapWidth: straightLen
      };
    }

    // Two-way spoke edge (section 7.1): arrowheads at both ends
    if (kind === "spoke") {
      let d;
      let labelPos = null;
      let dotPos = null;
      let gapWidth = 0;
      if (Math.abs(from.x - to.x) < 1) {
        const goingUp = to.y < from.y;
        const x = from.x;
        const y1 = goingUp ? from.y - fromSize.height / 2 : from.y + fromSize.height / 2;
        const y2 = goingUp ? to.y + toSize.height / 2 : to.y - toSize.height / 2;
        const midY = Math.round((y1 + y2) / 2);
        d = `M ${x} ${y1} L ${x} ${y2}`;
        gapWidth = Math.abs(y2 - y1);
        dotPos = { x, y: midY };
        labelPos = { x, y: midY - 14 };
      } else if (Math.abs(from.y - to.y) < 1) {
        const goingRight = to.x > from.x;
        const x1 = goingRight ? from.x + fromSize.width / 2 : from.x - fromSize.width / 2;
        const x2 = goingRight ? to.x - toSize.width / 2 : to.x + toSize.width / 2;
        const midX = Math.round((x1 + x2) / 2);
        d = `M ${x1} ${from.y} L ${x2} ${to.y}`;
        gapWidth = Math.abs(x2 - x1);
        dotPos = { x: midX, y: from.y };
        labelPos = { x: midX, y: from.y - 14 };
      } else if (from.y > to.y) {
        if (fromId === "retriever" && toId === "bm25") {
          const x1 = from.x + fromSize.width / 2;
          const y1 = from.y - 12;
          const x2 = to.x - toSize.width / 2;
          const y2 = to.y + 8;
          d = `M ${x1} ${y1} C ${x1 + 36} ${y1}, ${x2 - 36} ${y2}, ${x2} ${y2}`;
          gapWidth = Math.max(0, x2 - x1);
          dotPos = { x: Math.round((x1 + x2) / 2), y: Math.round((y1 + y2) / 2) };
          labelPos = { x: dotPos.x, y: dotPos.y - 14 };
        } else {
          const x1 = from.x + 22;
          const y1 = from.y - fromSize.height / 2;
          const x2 = to.x - toSize.width / 2;
          const y2 = to.y + 8;
          d = `M ${x1} ${y1} C ${x1} ${y2}, ${x2 - 28} ${y2}, ${x2} ${y2}`;
        }
      } else if (to.x - from.x > COL_PITCH * 1.5) {
        const x1 = from.x + fromSize.width / 2;
        const y1 = from.y + 22;
        const x2 = to.x - toSize.width / 2;
        const y2 = to.y;
        const laneY = Math.round(from.y + 65);
        d = `M ${x1} ${y1} C ${x1 + 28} ${y1}, ${x1 + 18} ${laneY}, ${x1 + 48} ${laneY} L ${x2 - 62} ${laneY} C ${x2 - 30} ${laneY}, ${x2 - 32} ${y2}, ${x2} ${y2}`;
      } else {
        const x1 = from.x + 26;
        const y1 = from.y + fromSize.height / 2;
        const x2 = to.x - toSize.width / 2;
        const y2 = to.y;
        d = `M ${x1} ${y1} C ${x1 + 2} ${y1 + 38}, ${x1 + 64} ${y1 + 32}, ${x2} ${y2}`;
      }
      return {
        d,
        cls: "arch-edge is-spoke",
        markerEnd: "url(#arrow-default)",
        markerStart: "url(#arrow-default)",
        labelPos,
        dotPos,
        gapWidth
      };
    }

    const baseClass = kind === "dashed" ? "arch-edge is-dashed" : "arch-edge";

    if (toId === "traces" && Math.abs(to.y - from.y) >= ROW_PITCH * 1.5) {
      const y1 = from.y + fromSize.height / 2;
      const y2 = to.y - toSize.height / 2;
      const r = 12;
      let d;
      let labelPos = null;
      let dotPos = null;
      let gapWidth = 0;
      if (fromId === "orch") {
        const x1 = from.x - 50;
        const laneX = from.x - 90;
        const gapY = Math.round(to.y - 50);
        const x2 = to.x - 16;
        d = `M ${x1} ${y1} L ${x1} ${y1 + 14} Q ${x1} ${y1 + 26} ${x1 - 12} ${y1 + 26} L ${laneX + r} ${y1 + 26} Q ${laneX} ${y1 + 26} ${laneX} ${y1 + 38} L ${laneX} ${gapY - r} Q ${laneX} ${gapY} ${laneX + r} ${gapY} L ${x2 - r} ${gapY} Q ${x2} ${gapY} ${x2} ${gapY + r} L ${x2} ${y2}`;
        const cx = Math.round((laneX + r + x2 - r) / 2);
        dotPos = { x: cx, y: gapY };
        labelPos = { x: cx, y: gapY - 14 };
        gapWidth = Math.abs((x2 - r) - (laneX + r));
      } else {
        const x1 = from.x + 52;
        const laneX = from.x + 100;
        const gapY = Math.round(to.y - ROW_PITCH * 0.44);
        const x2 = to.x + 16;
        d = `M ${x1} ${y1} L ${x1} ${y1 + 14} Q ${x1} ${y1 + 26} ${x1 + 12} ${y1 + 26} L ${laneX - r} ${y1 + 26} Q ${laneX} ${y1 + 26} ${laneX} ${y1 + 38} L ${laneX} ${gapY - r} Q ${laneX} ${gapY} ${laneX - r} ${gapY} L ${x2 + r} ${gapY} Q ${x2} ${gapY} ${x2} ${gapY + r} L ${x2} ${y2}`;
      }
      return {
        d,
        cls: baseClass,
        markerEnd: "url(#arrow-default)",
        markerStart: null,
        labelPos,
        dotPos,
        gapWidth
      };
    }

    if (fromId === "judge" && toId === "orch") {
      const x1 = from.x + fromSize.width / 2;
      const y1 = from.y;
      const x2 = to.x - toSize.width / 2;
      const y2 = to.y + 14;
      const midX = Math.round((x1 + x2) / 2);
      const r = 10;
      const d = `M ${x1} ${y1} L ${midX - r} ${y1} Q ${midX} ${y1} ${midX} ${y1 - r} L ${midX} ${y2 + r} Q ${midX} ${y2} ${midX + r} ${y2} L ${x2} ${y2}`;
      const midY = Math.round((y1 + y2) / 2);
      return {
        d,
        cls: baseClass,
        markerEnd: "url(#arrow-default)",
        markerStart: null,
        labelPos: { x: midX, y: midY - 14 },
        dotPos: { x: midX, y: midY },
        gapWidth: Math.min(Math.abs(y1 - y2) - r * 2, Math.max(0, x2 - x1))
      };
    }

    if (Math.abs(from.x - to.x) < 1) {
      const goingUp = to.y < from.y;
      const x = from.x;
      const y1 = goingUp ? from.y - fromSize.height / 2 : from.y + fromSize.height / 2;
      const y2 = goingUp ? to.y + toSize.height / 2 : to.y - toSize.height / 2;
      const midY = Math.round((y1 + y2) / 2);
      return {
        d: `M ${x} ${y1} L ${x} ${y2}`,
        cls: baseClass,
        markerEnd: "url(#arrow-default)",
        markerStart: null,
        labelPos: { x, y: midY - 14 },
        dotPos: { x, y: midY },
        gapWidth: Math.abs(y2 - y1)
      };
    }

    if (from.x > to.x) {
      const x1 = from.x - fromSize.width / 2;
      const y1 = from.y;
      const x2 = to.x + toSize.width / 2;
      const y2 = to.y;
      const dx = clamp((x1 - x2) * 0.5, 40, 100);
      const midX = Math.round((x1 + x2) / 2);
      const midY = Math.round((y1 + y2) / 2);
      return {
        d: `M ${x1} ${y1} C ${x1 - dx} ${y1}, ${x2 + dx} ${y2}, ${x2} ${y2}`,
        cls: baseClass,
        markerEnd: "url(#arrow-default)",
        markerStart: null,
        labelPos: { x: midX, y: midY - 14 },
        dotPos: { x: midX, y: midY },
        gapWidth: Math.max(0, x1 - x2)
      };
    }

    const x1 = from.x + fromSize.width / 2;
    const y1 = from.y + outOffset;
    const x2 = to.x - toSize.width / 2;
    const y2 = to.y + inOffset;
    const dx = clamp((x2 - x1) * 0.5, 40, 100);
    const midX = Math.round((x1 + x2) / 2);
    const midY = Math.round((y1 + y2) / 2);
    return {
      d: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`,
      cls: baseClass,
      markerEnd: "url(#arrow-default)",
      markerStart: null,
      labelPos: { x: midX, y: midY - 14 },
      dotPos: { x: midX, y: midY },
      gapWidth: Math.max(0, x2 - x1)
    };
  }

  _createEdgeElement(edgeSpec, outOffset = 0, inOffset = 0) {
    const geom = this._computeEdgeGeometry(edgeSpec, outOffset, inOffset);
    if (!geom) return null;
    const { from: fromId, to: toId } = edgeSpec;
    const attrs = {
      class: geom.cls,
      d: geom.d,
      "marker-end": geom.markerEnd,
      "data-edge": edgeKey(fromId, toId),
      "data-from": fromId,
      "data-to": toId
    };
    if (geom.markerStart) {
      attrs["marker-start"] = geom.markerStart;
    }
    return {
      path: createSvgEl("path", attrs),
      labelPos: geom.labelPos,
      dotPos: geom.dotPos,
      gapWidth: geom.gapWidth
    };
  }

  _createNodeElement(nodeId, override = null) {
    const baseSpec = MASTER_NODES[nodeId];
    const p = this._getPos(nodeId);
    if (!baseSpec || !p) return null;
    const spec = override ? { ...baseSpec, ...override } : baseSpec;
    const { width: nodeW, height: nodeH } = getNodeSize(nodeId, override);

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

    const titleTooltip = createSvgEl("title");
    titleTooltip.textContent = `${spec.kind}: ${spec.title} — ${spec.subtitle}`;
    g.appendChild(titleTooltip);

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
    chipText.textContent = nodeId === "user" ? "Active" : "OK";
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

  auditAllStages(stages, chipSamples = []) {
    const warnings = [];
    const warn = (msg) => {
      warnings.push(msg);
      console.warn(`[audit] ${msg}`);
    };

    const checkCurrentView = (viewLabel) => {
      for (const [nodeId, group] of this.nodeElements.entries()) {
        const { width: nodeW, height: nodeH } = this._getNodeSize(nodeId);
        const bodyMaxW = Math.max(56, nodeW - 16) + 0.5;
        const titleEl = group.querySelector(".arch-node-title");
        const subEl = group.querySelector(".arch-node-subtitle");
        const kindText = group.querySelector(".arch-node-kind");
        const chipBg = group.querySelector(".arch-chip-bg");
        const chipText = group.querySelector(".arch-chip-text");

        const rawTitle = titleEl?.dataset.rawText || "";
        const rawSub = subEl?.dataset.rawText || "";
        if (rawTitle.length > 14) {
          warn(`${viewLabel} node "${nodeId}" title "${rawTitle}" is ${rawTitle.length} chars (>14)`);
        }
        if (rawSub.length > 16) {
          warn(`${viewLabel} node "${nodeId}" subtitle "${rawSub}" is ${rawSub.length} chars (>16)`);
        }

        const titleLen = this._measureSvgTextLength(titleEl);
        if (titleEl && titleEl.textContent !== rawTitle) {
          warn(`${viewLabel} node "${nodeId}" title truncated: "${rawTitle}" -> "${titleEl.textContent}" (width ${nodeW})`);
        }
        if (titleLen > bodyMaxW) {
          warn(`${viewLabel} node "${nodeId}" title "${titleEl.textContent}" (${titleLen.toFixed(1)}px) > box (${bodyMaxW.toFixed(1)}px)`);
        }
        const subLen = this._measureSvgTextLength(subEl);
        if (subEl && subEl.textContent !== rawSub) {
          warn(`${viewLabel} node "${nodeId}" subtitle truncated: "${rawSub}" -> "${subEl.textContent}" (width ${nodeW})`);
        }
        if (subLen > bodyMaxW) {
          warn(`${viewLabel} node "${nodeId}" subtitle "${subEl.textContent}" (${subLen.toFixed(1)}px) > box (${bodyMaxW.toFixed(1)}px)`);
        }

        const chipLabel = chipText?.textContent || "";
        if (chipLabel.length > 9) {
          warn(`${viewLabel} node "${nodeId}" chip "${chipLabel}" is ${chipLabel.length} chars (>9)`);
        }
        if (chipBg && chipText) {
          const chipX = parseFloat(chipBg.getAttribute("x")) || 0;
          const chipW = parseFloat(chipBg.getAttribute("width")) || 0;
          const chipTextLen = this._measureSvgTextLength(chipText);
          if (chipX < 4 || chipX + chipW > nodeW - 4) {
            warn(`${viewLabel} node "${nodeId}" chip "${chipLabel}" (${chipX}..${chipX + chipW}) overflows node width ${nodeW}`);
          }
          if (chipTextLen > chipW + 0.5) {
            warn(`${viewLabel} node "${nodeId}" chip text "${chipLabel}" (${chipTextLen.toFixed(1)}px) > chip width (${chipW}px)`);
          }
          if (kindText && kindText.style.display !== "none") {
            const kindLen = this._measureSvgTextLength(kindText);
            if (6 + kindLen > chipX - 4) {
              warn(`${viewLabel} node "${nodeId}" kind "${kindText.textContent}" overlaps chip "${chipLabel}"`);
            }
          }
        }

        const p = this._getPos(nodeId);
        if (!p || nodeH <= 0) {
          warn(`${viewLabel} node "${nodeId}" missing position`);
        }
      }

      for (const labelGroup of this.edgesLayer.querySelectorAll(".arch-edge-label")) {
        const rect = labelGroup.querySelector(".arch-edge-label-bg");
        const textEl = labelGroup.querySelector(".arch-edge-label-text");
        if (!rect || !textEl) continue;
        const lbl = textEl.textContent || "";
        if (lbl.length > 9) {
          warn(`${viewLabel} edge label "${lbl}" is ${lbl.length} chars (>9)`);
        }
        const lx = parseFloat(rect.getAttribute("x")) || 0;
        const ly = parseFloat(rect.getAttribute("y")) || 0;
        const lw = parseFloat(rect.getAttribute("width")) || 0;
        const lh = parseFloat(rect.getAttribute("height")) || 0;
        for (const nodeId of this.topology.nodes) {
          const p = this._getPos(nodeId);
          const { width: nw, height: nh } = this._getNodeSize(nodeId);
          if (!p) continue;
          const nx1 = p.x - nw / 2;
          const ny1 = p.y - nh / 2;
          const nx2 = p.x + nw / 2;
          const ny2 = p.y + nh / 2;
          if (lx < nx2 && lx + lw > nx1 && ly < ny2 && ly + lh > ny1) {
            warn(`${viewLabel} edge label "${lbl}" overlaps node "${nodeId}"`);
          }
        }
      }
    };

    for (let i = 0; i < stages.length; i++) {
      for (const includeFix of [false, true]) {
        const topo = buildTopology(stages, i, includeFix);
        this.renderTopology(topo, { animateAdded: false });
        checkCurrentView(`stage ${i + 1} (${includeFix ? "post" : "pre"})`);
      }
    }

    if (chipSamples.length) {
      const preStage1 = buildTopology(stages, 0, false);
      this.renderTopology(preStage1, { animateAdded: false });
      for (const [nodeId, state, statusText] of chipSamples) {
        if (this.nodeElements.has(nodeId)) {
          this.setNodeStatus(nodeId, state, statusText);
          checkCurrentView(`chip-sample(${nodeId}:${statusText})`);
        }
      }
      const postFinal = buildTopology(stages, stages.length - 1, true);
      this.renderTopology(postFinal, { animateAdded: false });
      for (const [nodeId, state, statusText] of chipSamples) {
        if (this.nodeElements.has(nodeId)) {
          this.setNodeStatus(nodeId, state, statusText);
          checkCurrentView(`chip-sample(${nodeId}:${statusText})`);
        }
      }
    }

    if (this.svg) {
      this.svg.setAttribute("data-audit-warnings", String(warnings.length));
      this.svg.setAttribute("data-audit-views", String(stages.length * 2));
      this.svg.setAttribute("data-audit-details", warnings.join(" | "));
    }
    console.info(`[audit] checked ${stages.length * 2} stage views + ${chipSamples.length} chip samples: ${warnings.length} warnings`);
    return warnings;
  }
}
