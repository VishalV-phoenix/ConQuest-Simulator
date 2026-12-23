import {
  calculateChunks,
  calculateCost,
  calculateLatency,
  calculateRetrievalMetrics,
  calculateTokenBudget,
  estimateTokens
} from "./labs-math.js?v=2";

function makeHeader(titleText, pillText) {
  const header = document.createElement("div");
  header.className = "widget-header";

  const title = document.createElement("span");
  title.className = "widget-title";
  title.textContent = titleText;

  const pill = document.createElement("span");
  pill.className = "pill pill-blue";
  pill.textContent = pillText;

  header.appendChild(title);
  header.appendChild(pill);
  return header;
}

function makeNumberField(id, labelText, value, { min = 0, max = 100000, step = 50 } = {}) {
  const wrap = document.createElement("label");
  wrap.className = "lab-field";
  wrap.setAttribute("for", id);

  const span = document.createElement("span");
  span.className = "lab-field-label";
  span.textContent = labelText;

  const input = document.createElement("input");
  input.id = id;
  input.type = "number";
  input.className = "lab-input";
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);

  wrap.appendChild(span);
  wrap.appendChild(input);
  return { wrap, input };
}

function renderTokenCounterLab() {
  const card = document.createElement("div");
  card.className = "widget-card lab-card";
  card.dataset.lab = "tokenCounter";
  card.appendChild(makeHeader("Try it: Token counter", "Rough estimate"));

  const label = document.createElement("label");
  label.className = "lab-label";
  label.setAttribute("for", "lab-token-input");
  label.textContent = "Type or edit sample prompt text:";

  const textarea = document.createElement("textarea");
  textarea.id = "lab-token-input";
  textarea.className = "lab-textarea";
  textarea.rows = 3;
  textarea.value = "System: Answer ONLY from the context. Cite the source id.";

  const stats = document.createElement("p");
  stats.className = "widget-stats lab-output";

  const note = document.createElement("p");
  note.className = "lab-note";
  note.textContent = "Roughly 3 to 4 characters of English per token (illustrative estimate).";

  const update = () => {
    const res = estimateTokens(textarea.value);
    stats.textContent = `${res.chars} chars \u2192 ~${res.approxTokens} tokens (${res.minTokens}\u2013${res.maxTokens} range)`;
  };
  textarea.addEventListener("input", update);
  update();

  card.appendChild(label);
  card.appendChild(textarea);
  card.appendChild(stats);
  card.appendChild(note);
  return card;
}

function renderChunkLab() {
  const card = document.createElement("div");
  card.className = "widget-card lab-card";
  card.dataset.lab = "chunkLab";
  card.appendChild(makeHeader("Try it: Chunk calculator", "PDF example"));

  const grid = document.createElement("div");
  grid.className = "lab-grid-3";
  const fDoc = makeNumberField("lab-chunk-doc", "Doc tokens", 10000, { min: 100, max: 1000000, step: 500 });
  const fSize = makeNumberField("lab-chunk-size", "Chunk size", 500, { min: 50, max: 8000, step: 50 });
  const fOv = makeNumberField("lab-chunk-overlap", "Overlap", 100, { min: 0, max: 4000, step: 25 });
  grid.append(fDoc.wrap, fSize.wrap, fOv.wrap);

  const stats = document.createElement("p");
  stats.className = "widget-stats lab-output";

  const strip = document.createElement("div");
  strip.className = "chunk-strip";
  strip.setAttribute("aria-label", "Chunk overlap illustration");

  const note = document.createElement("p");
  note.className = "lab-note";
  note.textContent = "stride = size - overlap; chunks = ceil((doc - overlap) / stride).";

  const update = () => {
    const res = calculateChunks(fDoc.input.value, fSize.input.value, fOv.input.value);
    strip.innerHTML = "";
    if (!res.valid) {
      stats.classList.add("is-over-budget");
      stats.textContent = "Overlap must be smaller than chunk size.";
      return;
    }
    stats.classList.remove("is-over-budget");
    stats.textContent = `Stride ${res.stride} tokens \u2192 ${res.chunks} chunks`;

    const shown = Math.min(3, Math.max(1, res.chunks));
    for (let i = 0; i < shown; i++) {
      const start = i * res.stride;
      const end = start + res.chunkSize;
      const row = document.createElement("div");
      row.className = "chunk-bar-row";
      const bar = document.createElement("div");
      bar.className = "chunk-bar";
      bar.style.marginLeft = `${i * 18}%`;
      bar.style.width = "52%";
      bar.textContent = `Chunk ${i + 1} (${start}\u2013${end})`;
      row.appendChild(bar);
      strip.appendChild(row);
    }
  };

  [fDoc.input, fSize.input, fOv.input].forEach((el) => el.addEventListener("input", update));
  update();

  card.append(grid, stats, strip, note);
  return card;
}

function renderTokenBudgetLab() {
  const card = document.createElement("div");
  card.className = "widget-card lab-card";
  card.dataset.lab = "tokenBudgetLab";
  card.appendChild(makeHeader("Try it: Token budget", "8,000 window"));

  const sliders = [
    { id: "lab-tb-win", key: "windowSize", label: "Window", min: 2000, max: 32000, step: 500, val: 8000 },
    { id: "lab-tb-sys", key: "system", label: "System", min: 0, max: 2000, step: 100, val: 500 },
    { id: "lab-tb-hist", key: "history", label: "History", min: 0, max: 8000, step: 250, val: 2000 },
    { id: "lab-tb-ret", key: "retrieved", label: "Retrieved", min: 0, max: 8000, step: 250, val: 4000 },
    { id: "lab-tb-ans", key: "answer", label: "Answer", min: 250, max: 4000, step: 250, val: 1000 }
  ];

  const state = {
    windowSize: 8000,
    system: 500,
    history: 2000,
    retrieved: 4000,
    answer: 1000
  };

  const list = document.createElement("div");
  list.className = "budget-sliders";

  const bar = document.createElement("div");
  bar.className = "budget-bar";

  const stats = document.createElement("p");
  stats.className = "widget-stats lab-output";

  const valEls = {};
  const update = () => {
    const res = calculateTokenBudget(state);
    for (const s of sliders) {
      valEls[s.key].textContent = String(res[s.key]);
    }

    bar.innerHTML = "";
    const denom = Math.max(res.windowSize, res.used, 1);
    const segs = [
      { cls: "seg-sys", v: res.system, label: "System" },
      { cls: "seg-hist", v: res.history, label: "History" },
      { cls: "seg-ret", v: res.retrieved, label: "Retrieved" },
      { cls: "seg-ans", v: res.answer, label: "Answer" }
    ];
    for (const seg of segs) {
      if (seg.v <= 0) continue;
      const d = document.createElement("div");
      d.className = `budget-seg ${seg.cls}`;
      d.style.width = `${((seg.v / denom) * 100).toFixed(1)}%`;
      d.title = `${seg.label}: ${seg.v}`;
      bar.appendChild(d);
    }

    if (res.overBudget) {
      bar.classList.add("is-over-budget");
      stats.classList.add("is-over-budget");
      stats.textContent = `${res.used.toLocaleString()} / ${res.windowSize.toLocaleString()} used \u2014 over budget by ${Math.abs(res.free).toLocaleString()}`;
    } else {
      bar.classList.remove("is-over-budget");
      stats.classList.remove("is-over-budget");
      stats.textContent = `${res.used.toLocaleString()} used, ${res.free.toLocaleString()} free`;
    }
  };

  for (const s of sliders) {
    const row = document.createElement("label");
    row.className = "budget-row";
    row.setAttribute("for", s.id);

    const name = document.createElement("span");
    name.textContent = s.label;

    const range = document.createElement("input");
    range.id = s.id;
    range.type = "range";
    range.min = String(s.min);
    range.max = String(s.max);
    range.step = String(s.step);
    range.value = String(s.val);

    const num = document.createElement("span");
    num.className = "budget-num";
    valEls[s.key] = num;

    range.addEventListener("input", () => {
      state[s.key] = Number(range.value);
      update();
    });

    row.append(name, range, num);
    list.appendChild(row);
  }

  update();
  card.append(list, bar, stats);
  return card;
}

function renderCostLab() {
  const card = document.createElement("div");
  card.className = "widget-card lab-card";
  card.dataset.lab = "costLab";
  card.appendChild(makeHeader("Try it: Cost calculator", "Illustrative"));

  const grid = document.createElement("div");
  grid.className = "lab-grid-2";

  const fIn = makeNumberField("lab-cost-in", "Input tokens", 1500, { min: 0, max: 128000, step: 100 });
  const fOut = makeNumberField("lab-cost-out", "Output tokens", 300, { min: 0, max: 32000, step: 50 });
  const fInP = makeNumberField("lab-cost-inp", "In $/1M*", 1, { min: 0, max: 100, step: 0.5 });
  const fOutP = makeNumberField("lab-cost-outp", "Out $/1M*", 4, { min: 0, max: 200, step: 0.5 });
  const fReqs = makeNumberField("lab-cost-reqs", "Requests/day", 100000, { min: 0, max: 10000000, step: 5000 });
  const fCache = makeNumberField("lab-cost-cache", "Cache hit %", 0, { min: 0, max: 95, step: 5 });

  grid.append(fIn.wrap, fOut.wrap, fInP.wrap, fOutP.wrap, fReqs.wrap, fCache.wrap);

  const stats = document.createElement("p");
  stats.className = "widget-stats lab-output";

  const note = document.createElement("p");
  note.className = "lab-note";
  note.textContent = "*Illustrative prices — check your provider's current pricing. 30% semantic cache cuts $270/day to $189/day.";

  const update = () => {
    const res = calculateCost({
      inputTokens: fIn.input.value,
      outputTokens: fOut.input.value,
      inputPricePerM: fInP.input.value,
      outputPricePerM: fOutP.input.value,
      requestsPerDay: fReqs.input.value,
      cacheHitPct: fCache.input.value
    });
    const perReq = `$${res.perRequest.toFixed(4)}`;
    const dayStr = `$${Math.round(res.dailyCost).toLocaleString()}`;
    stats.textContent = res.cacheHitPct > 0
      ? `${perReq} / request \u2192 ${dayStr} / day (${res.cacheHitPct}% cache hit)`
      : `${perReq} / request \u2192 ${dayStr} / day`;
  };

  [fIn.input, fOut.input, fInP.input, fOutP.input, fReqs.input, fCache.input].forEach((el) =>
    el.addEventListener("input", update)
  );
  update();

  card.append(grid, stats, note);
  return card;
}

function renderLatencyLab() {
  const card = document.createElement("div");
  card.className = "widget-card lab-card";
  card.dataset.lab = "latencyLab";
  card.appendChild(makeHeader("Try it: Latency calculator", "PDF example"));

  const grid = document.createElement("div");
  grid.className = "lab-grid-3";

  const fTtft = makeNumberField("lab-lat-ttft", "TTFT (sec)", 0.5, { min: 0.05, max: 10, step: 0.1 });
  const fMs = makeNumberField("lab-lat-ms", "ms / token", 30, { min: 1, max: 500, step: 5 });
  const fTok = makeNumberField("lab-lat-tok", "Output tokens", 300, { min: 10, max: 4000, step: 25 });

  grid.append(fTtft.wrap, fMs.wrap, fTok.wrap);

  const stats = document.createElement("p");
  stats.className = "widget-stats lab-output";

  const note = document.createElement("p");
  note.className = "lab-note";
  note.textContent = "Streaming shows the first word after TTFT instead of waiting for every token.";

  const update = () => {
    const res = calculateLatency({
      ttftSec: fTtft.input.value,
      msPerToken: fMs.input.value,
      outputTokens: fTok.input.value
    });
    stats.textContent = `Total ${res.totalSec.toFixed(1)} s \u00b7 Streaming first word ${res.ttftSec.toFixed(1)} s`;
  };

  [fTtft.input, fMs.input, fTok.input].forEach((el) => el.addEventListener("input", update));
  update();

  card.append(grid, stats, note);
  return card;
}

function renderRetrievalMetricsLab() {
  const card = document.createElement("div");
  card.className = "widget-card lab-card";
  card.dataset.lab = "retrievalMetricsLab";
  card.appendChild(makeHeader("Try it: Retrieval metrics", "5 questions"));

  const rankGrid = document.createElement("div");
  rankGrid.className = "lab-rank-grid";

  const defaults = ["1", "3", "", "2", "1"];
  const inputs = defaults.map((val, i) => {
    const wrap = document.createElement("label");
    wrap.className = "lab-field";
    wrap.setAttribute("for", `lab-ret-q${i + 1}`);

    const label = document.createElement("span");
    label.className = "lab-field-label";
    label.textContent = `Q${i + 1} rank`;

    const input = document.createElement("input");
    input.id = `lab-ret-q${i + 1}`;
    input.type = "number";
    input.className = "lab-input";
    input.min = "1";
    input.max = "20";
    input.step = "1";
    input.placeholder = "\u2014";
    input.value = val;

    wrap.append(label, input);
    rankGrid.appendChild(wrap);
    return input;
  });

  const kpis = document.createElement("div");
  kpis.className = "lab-kpis";

  const note = document.createElement("p");
  note.className = "lab-note";
  note.textContent = "Enter the rank of the right chunk (leave blank if missing).";

  const update = () => {
    const res = calculateRetrievalMetrics(inputs.map((el) => el.value));
    kpis.innerHTML = "";
    const items = [
      { label: "Hit@1", val: res.hitAt1.toFixed(1) },
      { label: "Hit@3", val: res.hitAt3.toFixed(1) },
      { label: "Recall@5", val: res.recallAt5.toFixed(1) },
      { label: "MRR", val: res.mrr.toFixed(3) }
    ];
    for (const item of items) {
      const box = document.createElement("div");
      box.className = "lab-kpi";
      const lbl = document.createElement("span");
      lbl.className = "lab-kpi-label";
      lbl.textContent = item.label;
      const val = document.createElement("strong");
      val.className = "lab-kpi-val";
      val.textContent = item.val;
      box.append(lbl, val);
      kpis.appendChild(box);
    }
  };

  inputs.forEach((el) => el.addEventListener("input", update));
  update();

  card.append(rankGrid, kpis, note);
  return card;
}

const LAB_BUILDERS = {
  tokenCounter: renderTokenCounterLab,
  chunkLab: renderChunkLab,
  tokenBudgetLab: renderTokenBudgetLab,
  costLab: renderCostLab,
  latencyLab: renderLatencyLab,
  retrievalMetricsLab: renderRetrievalMetricsLab
};

export function renderMiniLab(labId) {
  const fn = LAB_BUILDERS[labId];
  return fn ? fn() : null;
}
