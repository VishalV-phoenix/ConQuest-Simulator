/**
 * Pure mini-lab math formulas grounded in AI_System_Design_Fundamentals.pdf.
 */

export function estimateTokens(text = "") {
  const str = String(text || "");
  const chars = str.length;
  if (chars === 0) {
    return { chars: 0, approxTokens: 0, minTokens: 0, maxTokens: 0 };
  }
  return {
    chars,
    approxTokens: Math.max(1, Math.round(chars / 4)),
    minTokens: Math.max(1, Math.floor(chars / 4)),
    maxTokens: Math.max(1, Math.ceil(chars / 3))
  };
}

export function calculateChunks(docTokens = 10000, chunkSize = 500, overlap = 100) {
  const doc = Math.max(0, Math.round(Number(docTokens) || 0));
  const size = Math.max(1, Math.round(Number(chunkSize) || 1));
  const ov = Math.max(0, Math.round(Number(overlap) || 0));

  if (ov >= size) {
    return {
      valid: false,
      docTokens: doc,
      chunkSize: size,
      overlap: ov,
      stride: 0,
      chunks: 0
    };
  }

  const stride = size - ov;
  const chunks = doc === 0 ? 0 : doc <= size ? 1 : Math.ceil((doc - ov) / stride);

  return {
    valid: true,
    docTokens: doc,
    chunkSize: size,
    overlap: ov,
    stride,
    chunks
  };
}

export function calculateTokenBudget({
  windowSize = 8000,
  system = 500,
  history = 2000,
  retrieved = 4000,
  answer = 1000
} = {}) {
  const win = Math.max(1, Math.round(Number(windowSize) || 8000));
  const sys = Math.max(0, Math.round(Number(system) || 0));
  const hist = Math.max(0, Math.round(Number(history) || 0));
  const ret = Math.max(0, Math.round(Number(retrieved) || 0));
  const ans = Math.max(0, Math.round(Number(answer) || 0));

  const used = sys + hist + ret + ans;
  const free = win - used;
  return {
    windowSize: win,
    system: sys,
    history: hist,
    retrieved: ret,
    answer: ans,
    used,
    free,
    overBudget: free < 0
  };
}

export function calculateCost({
  inputTokens = 1500,
  outputTokens = 300,
  inputPricePerM = 1,
  outputPricePerM = 4,
  requestsPerDay = 100000,
  cacheHitPct = 0
} = {}) {
  const inTok = Math.max(0, Number(inputTokens) || 0);
  const outTok = Math.max(0, Number(outputTokens) || 0);
  const inPrice = Math.max(0, Number(inputPricePerM) || 0);
  const outPrice = Math.max(0, Number(outputPricePerM) || 0);
  const reqs = Math.max(0, Number(requestsPerDay) || 0);
  const cachePct = Math.min(100, Math.max(0, Number(cacheHitPct) || 0));

  const perRequest = (inTok * inPrice + outTok * outPrice) / 1_000_000;
  const grossDailyCost = perRequest * reqs;
  const dailyCost = grossDailyCost * (1 - cachePct / 100);
  const monthlyCost = dailyCost * 30;
  return {
    perRequest,
    grossDailyCost,
    dailyCost,
    monthlyCost,
    cacheHitPct: cachePct
  };
}

export function calculateLatency({
  ttftSec = 0.5,
  msPerToken = 30,
  outputTokens = 300
} = {}) {
  const ttft = Math.max(0, Number(ttftSec) || 0);
  const msTok = Math.max(0, Number(msPerToken) || 0);
  const outTok = Math.max(0, Number(outputTokens) || 0);

  const generationSec = (outTok * msTok) / 1000;
  const totalSec = ttft + generationSec;
  return {
    ttftSec: ttft,
    generationSec,
    totalSec
  };
}

export function calculateRetrievalMetrics(ranks = [1, 3, null, 2, 1], k = 5) {
  const total = Math.max(1, ranks.length);
  let hit1Count = 0;
  let hit3Count = 0;
  let hitKCount = 0;
  let rrSum = 0;

  for (const raw of ranks) {
    const str = raw === null || raw === undefined ? "" : String(raw).trim();
    if (!str) continue;
    const rank = Math.round(Number(str));
    if (!Number.isFinite(rank) || rank < 1) continue;
    if (rank === 1) hit1Count++;
    if (rank <= 3) hit3Count++;
    if (rank <= k) hitKCount++;
    rrSum += 1 / rank;
  }

  const hitAt1 = Number((hit1Count / total).toFixed(3));
  const hitAt3 = Number((hit3Count / total).toFixed(3));
  const recallAt5 = Number((hitKCount / total).toFixed(3));
  const mrr = Number((rrSum / total).toFixed(3));

  return {
    total,
    hitAt1,
    hitAt3,
    recallAt5,
    mrr,
    hit1Count,
    hit3Count,
    hitKCount
  };
}
