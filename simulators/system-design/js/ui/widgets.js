const SVG_NS = "http://www.w3.org/2000/svg";

const SERVER_COLORS = [
  "var(--primary-text, #2563EB)",
  "var(--cache, #0D9488)",
  "var(--ok, #16A34A)",
  "var(--violet, #7C3AED)",
  "var(--warn, #D97706)",
  "var(--error, #DC2626)"
];
const SERVER_NAMES = ["A", "B", "C", "D", "E", "F"];
const SAMPLE_KEYS = Array.from({ length: 16 }, (_, i) => (i * 22.5 + 10) % 360);

function vnodeAnglesForCount(serverCount) {
  // Deterministic well-spread angles for 2 virtual nodes per server
  const offsets = [
    [15, 195],
    [105, 285],
    [60, 240],
    [150, 330],
    [38, 218],
    [128, 308]
  ];
  const nodes = [];
  for (let s = 0; s < serverCount; s++) {
    const pair = offsets[s];
    for (let v = 0; v < pair.length; v++) {
      nodes.push({ serverIdx: s, label: `${SERVER_NAMES[s]}${v + 1}`, angle: pair[v] });
    }
  }
  return nodes.sort((a, b) => a.angle - b.angle);
}

function assignKeys(vnodes) {
  return SAMPLE_KEYS.map((keyAngle) => {
    const hit = vnodes.find((vn) => vn.angle >= keyAngle) || vnodes[0];
    return hit.serverIdx;
  });
}

function polarToXY(cx, cy, r, deg) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

export function renderStageWidget(widgetName, ctx = {}) {
  switch (widgetName) {
    case "hashRing":
      return renderHashRingWidget();
    case "capToggle":
      return renderCapToggleWidget(ctx);
    case "tokenBucket":
      return renderTokenBucketWidget();
    case "circuitBreaker":
      return renderCircuitBreakerWidget(ctx);
    default:
      return null;
  }
}

function renderHashRingWidget() {

  let serverCount = 4;
  let prevAssignments = assignKeys(vnodeAnglesForCount(3));
  let lastAction = "Added Shard D (4 shards, 2 vnodes each)";

  const card = document.createElement("div");
  card.className = "widget-card";

  const header = document.createElement("div");
  header.className = "widget-header";
  const title = document.createElement("span");
  title.className = "widget-title";
  title.textContent = "Interactive Hash Ring (with virtual nodes)";
  header.appendChild(title);
  card.appendChild(header);

  const svg = createSvgEl("svg", {
    class: "hash-ring-svg",
    viewBox: "0 0 240 200",
    role: "img",
    "aria-label": "Consistent hashing ring diagram"
  });
  card.appendChild(svg);

  const statsEl = document.createElement("p");
  statsEl.className = "widget-stats";
  card.appendChild(statsEl);

  const controls = document.createElement("div");
  controls.className = "widget-controls";

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "btn btn-secondary";
  removeBtn.textContent = "- Remove Shard";

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "btn btn-secondary";
  addBtn.textContent = "+ Add Shard";

  controls.appendChild(removeBtn);
  controls.appendChild(addBtn);
  card.appendChild(controls);

  const draw = () => {
    const vnodes = vnodeAnglesForCount(serverCount);
    const current = assignKeys(vnodes);
    const movedCount = current.filter((srv, i) => srv !== prevAssignments[i]).length;
    const pct = Math.round((movedCount / SAMPLE_KEYS.length) * 100);

    svg.innerHTML = "";
    const cx = 120;
    const cy = 100;
    const r = 72;

    svg.appendChild(
      createSvgEl("circle", {
        cx,
        cy,
        r,
        fill: "none",
        stroke: "var(--border-strong, #CBD5E1)",
        "stroke-width": 2.5
      })
    );

    // Draw sample keys on inner ring
    SAMPLE_KEYS.forEach((angle, idx) => {
      const owner = current[idx];
      const moved = owner !== prevAssignments[idx];
      const pt = polarToXY(cx, cy, r - 12, angle);
      svg.appendChild(
        createSvgEl("circle", {
          cx: pt.x.toFixed(1),
          cy: pt.y.toFixed(1),
          r: moved ? 4.5 : 3.2,
          fill: moved ? "var(--warn, #F59E0B)" : SERVER_COLORS[owner],
          stroke: moved ? "var(--text, #1F2937)" : "none",
          "stroke-width": moved ? 1 : 0
        })
      );
    });

    // Draw virtual nodes on outer ring
    for (const vn of vnodes) {
      const pt = polarToXY(cx, cy, r, vn.angle);
      const labelPt = polarToXY(cx, cy, r + 16, vn.angle);
      svg.appendChild(
        createSvgEl("circle", {
          cx: pt.x.toFixed(1),
          cy: pt.y.toFixed(1),
          r: 6,
          fill: SERVER_COLORS[vn.serverIdx],
          stroke: "var(--bg-surface, #FFFFFF)",
          "stroke-width": 1.5
        })
      );
      const text = createSvgEl("text", {
        x: labelPt.x.toFixed(1),
        y: (labelPt.y + 3).toFixed(1),
        "text-anchor": "middle",
        "font-size": "9.5",
        "font-weight": "700",
        fill: SERVER_COLORS[vn.serverIdx]
      });
      text.textContent = vn.label;
      svg.appendChild(text);
    }

    const centerText = createSvgEl("text", {
      x: cx,
      y: cy - 3,
      "text-anchor": "middle",
      "font-size": "12",
      "font-weight": "700",
      fill: "var(--text, #1F2937)"
    });
    centerText.textContent = `${serverCount} Shards`;
    svg.appendChild(centerText);

    const subText = createSvgEl("text", {
      x: cx,
      y: cy + 12,
      "text-anchor": "middle",
      "font-size": "10",
      fill: "var(--text-muted, #6B7280)"
    });
    subText.textContent = `${vnodes.length} vnodes`;
    svg.appendChild(subText);

    statsEl.textContent = `${lastAction}: only ${movedCount}/${SAMPLE_KEYS.length} keys (${pct}%) moved (amber).`;
    removeBtn.disabled = serverCount <= 2;
    addBtn.disabled = serverCount >= 6;
  };

  addBtn.addEventListener("click", () => {
    if (serverCount >= 6) return;
    prevAssignments = assignKeys(vnodeAnglesForCount(serverCount));
    serverCount += 1;
    lastAction = `Added Shard ${SERVER_NAMES[serverCount - 1]}`;
    draw();
  });

  removeBtn.addEventListener("click", () => {
    if (serverCount <= 2) return;
    const removedName = SERVER_NAMES[serverCount - 1];
    prevAssignments = assignKeys(vnodeAnglesForCount(serverCount));
    serverCount -= 1;
    lastAction = `Removed Shard ${removedName}`;
    draw();
  });

  draw();
  return card;
}

function renderCapToggleWidget({ simulator, graph }) {
  let mode = "cp";

  const card = document.createElement("div");
  card.className = "widget-card";

  const header = document.createElement("div");
  header.className = "widget-header";
  const title = document.createElement("span");
  title.className = "widget-title";
  title.textContent = "CAP Mode During Partition";
  header.appendChild(title);
  card.appendChild(header);

  const controls = document.createElement("div");
  controls.className = "widget-controls";

  const cpBtn = document.createElement("button");
  cpBtn.type = "button";
  cpBtn.className = "btn btn-secondary";
  cpBtn.textContent = "Payments (CP)";

  const apBtn = document.createElement("button");
  apBtn.type = "button";
  apBtn.className = "btn btn-secondary";
  apBtn.textContent = "Likes (AP)";

  controls.appendChild(cpBtn);
  controls.appendChild(apBtn);
  card.appendChild(controls);

  const desc = document.createElement("p");
  desc.className = "widget-stats";
  card.appendChild(desc);

  const applyMode = (nextMode) => {
    mode = nextMode;
    cpBtn.setAttribute("aria-pressed", mode === "cp" ? "true" : "false");
    apBtn.setAttribute("aria-pressed", mode === "ap" ? "true" : "false");

    if (simulator) simulator.setCapMode(mode);
    if (mode === "cp") {
      desc.textContent =
        "CP: Requests to partitioned shards (C & D) are rejected with an error rather than risking inconsistent balances.";
      if (simulator) {
        simulator.setNodeOverride("shard-c", { load: 1.2, state: "error", statusText: "CP: Rejected" });
        simulator.setNodeOverride("shard-d", { load: 1.2, state: "error", statusText: "CP: Rejected" });
      }
      graph?.setNodeStatus("shard-c", "error", "CP: Rejected");
      graph?.setNodeStatus("shard-d", "error", "CP: Rejected");
    } else {
      desc.textContent =
        "AP: Partitioned shards (C & D) stay available and keep answering, even though data may be briefly stale.";
      if (simulator) {
        simulator.setNodeOverride("shard-c", { load: 0.72, state: "warn", statusText: "AP: Stale OK" });
        simulator.setNodeOverride("shard-d", { load: 0.72, state: "warn", statusText: "AP: Stale OK" });
      }
      graph?.setNodeStatus("shard-c", "warn", "AP: Stale OK");
      graph?.setNodeStatus("shard-d", "warn", "AP: Stale OK");
    }
  };

  cpBtn.addEventListener("click", () => applyMode("cp"));
  apBtn.addEventListener("click", () => applyMode("ap"));
  applyMode("cp");

  card._cleanup = () => {
    simulator?.setCapMode(null);
    simulator?.clearOverrides();
  };
  return card;
}

function renderTokenBucketWidget() {
  const MAX_TOKENS = 5;
  let tokens = 4;
  let lastResult = "Bucket refills 1 token every ~0.5s (max 5).";

  const card = document.createElement("div");
  card.className = "widget-card";

  const header = document.createElement("div");
  header.className = "widget-header";
  const title = document.createElement("span");
  title.className = "widget-title";
  title.textContent = "Token Bucket Limiter";
  const pill = document.createElement("span");
  pill.className = "pill pill-blue";
  header.appendChild(title);
  header.appendChild(pill);
  card.appendChild(header);

  const tokensRow = document.createElement("div");
  tokensRow.className = "token-bucket-row";
  card.appendChild(tokensRow);

  const statusEl = document.createElement("p");
  statusEl.className = "widget-stats";
  card.appendChild(statusEl);

  const controls = document.createElement("div");
  controls.className = "widget-controls";

  const singleBtn = document.createElement("button");
  singleBtn.type = "button";
  singleBtn.className = "btn btn-secondary";
  singleBtn.textContent = "Send 1 Req";

  const burstBtn = document.createElement("button");
  burstBtn.type = "button";
  burstBtn.className = "btn btn-secondary";
  burstBtn.textContent = "Bot Burst (7)";

  controls.appendChild(singleBtn);
  controls.appendChild(burstBtn);
  card.appendChild(controls);

  const draw = () => {
    pill.textContent = `${tokens} / ${MAX_TOKENS} tokens`;
    tokensRow.innerHTML = "";
    for (let i = 0; i < MAX_TOKENS; i++) {
      const slot = document.createElement("span");
      slot.className = i < tokens ? "token-dot is-filled" : "token-dot";
      tokensRow.appendChild(slot);
    }
    statusEl.textContent = lastResult;
  };

  singleBtn.addEventListener("click", () => {
    if (tokens > 0) {
      tokens -= 1;
      lastResult = "Allowed (200 OK) — spent 1 token.";
    } else {
      lastResult = "Rejected (HTTP 429) — bucket empty!";
    }
    draw();
  });

  burstBtn.addEventListener("click", () => {
    const allowed = Math.min(tokens, 7);
    const blocked = 7 - allowed;
    tokens -= allowed;
    lastResult = `Burst of 7: ${allowed} allowed, ${blocked} rejected (HTTP 429).`;
    draw();
  });

  const intervalId = setInterval(() => {
    if (!card.isConnected) {
      clearInterval(intervalId);
      return;
    }
    if (tokens < MAX_TOKENS) {
      tokens += 1;
      draw();
    }
  }, 550);

  card._cleanup = () => clearInterval(intervalId);
  draw();
  return card;
}

function renderCircuitBreakerWidget({ simulator, graph }) {
  let cbState = "closed";
  let timerIds = [];

  const clearTimers = () => {
    for (const id of timerIds) clearTimeout(id);
    timerIds = [];
  };

  const card = document.createElement("div");
  card.className = "widget-card";

  const header = document.createElement("div");
  header.className = "widget-header";
  const title = document.createElement("span");
  title.className = "widget-title";
  title.textContent = "Circuit Breaker State";
  const stateBadge = document.createElement("span");
  stateBadge.className = "status-pill status-ok";
  header.appendChild(title);
  header.appendChild(stateBadge);
  card.appendChild(header);

  const desc = document.createElement("p");
  desc.className = "widget-stats";
  card.appendChild(desc);

  const controls = document.createElement("div");
  controls.className = "widget-controls";

  const tripBtn = document.createElement("button");
  tripBtn.type = "button";
  tripBtn.className = "btn btn-secondary";
  tripBtn.textContent = "Simulate Failure";

  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "btn btn-secondary";
  resetBtn.textContent = "Reset Closed";

  controls.appendChild(tripBtn);
  controls.appendChild(resetBtn);
  card.appendChild(controls);

  const setState = (next) => {
    cbState = next;
    simulator?.setCircuitBreakerState(cbState);
    if (cbState === "closed") {
      stateBadge.textContent = "Closed";
      stateBadge.className = "status-pill status-ok";
      desc.textContent = "Closed: calls flow normally to Payment API.";
      simulator?.clearOverrides();
      graph?.setNodeStatus("payment-api", "ok", "OK");
    } else if (cbState === "open") {
      stateBadge.textContent = "Open";
      stateBadge.className = "status-pill status-error";
      desc.textContent = "Open: failing fast with fallback — App servers stay fast!";
      simulator?.setNodeOverride("payment-api", { load: 0.2, state: "warn", statusText: "CB: Open" });
      graph?.setNodeStatus("payment-api", "warn", "CB: Open");
    } else {
      stateBadge.textContent = "Half-Open";
      stateBadge.className = "status-pill status-fixing";
      desc.textContent = "Half-Open: sending limited probe requests to test recovery.";
      simulator?.setNodeOverride("payment-api", { load: 0.3, state: "promoted", statusText: "Half-Open" });
      graph?.setNodeStatus("payment-api", "promoted", "Half-Open");
    }
  };

  tripBtn.addEventListener("click", () => {
    clearTimers();
    setState("open");
    timerIds.push(setTimeout(() => setState("half-open"), 1800));
    timerIds.push(setTimeout(() => setState("closed"), 3400));
  });

  resetBtn.addEventListener("click", () => {
    clearTimers();
    setState("closed");
  });

  card._cleanup = () => {
    clearTimers();
    simulator?.setCircuitBreakerState("closed");
    simulator?.clearOverrides();
  };

  setState("closed");
  return card;
}
