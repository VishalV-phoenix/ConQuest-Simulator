const CANONICAL_ONLINE_ORDER = [
  "user",
  "llm-bare",
  "app",
  "guard-in",
  "orch",
  "rewriter",
  "retriever",
  "reranker",
  "prompt",
  "router",
  "llm",
  "guard-out",
  "answer"
];

export function normalizeEdgeSpec(edge) {
  if (Array.isArray(edge)) {
    return { from: edge[0], to: edge[1], kind: "default", label: "" };
  }
  return {
    from: edge.from,
    to: edge.to,
    kind: edge.kind || "default",
    label: edge.label || ""
  };
}

function buildEdgeLookup(edges = []) {
  const directed = new Set();
  const undirected = new Set();
  for (const raw of edges) {
    const e = normalizeEdgeSpec(raw);
    directed.add(`${e.from}->${e.to}`);
    if (e.kind === "spoke") {
      undirected.add(`${e.from}<->${e.to}`);
      undirected.add(`${e.to}<->${e.from}`);
    }
  }
  return {
    hasDirected: (a, b) => directed.has(`${a}->${b}`),
    hasSpoke: (a, b) => undirected.has(`${a}<->${b}`),
    hasAny: (a, b) => directed.has(`${a}->${b}`) || undirected.has(`${a}<->${b}`)
  };
}

function appendNodeHops(hops, sequence, lookup, labelPrefix = "online") {
  for (let i = 0; i < sequence.length - 1; i++) {
    const from = sequence[i];
    const to = sequence[i + 1];
    if (!lookup.hasAny(from, to)) {
      console.warn(`[flows] Missing edge for ${labelPrefix} path: ${from} -> ${to}`);
    }
    hops.push({ from, to, reverse: false, isSpoke: false });
  }
}

function appendSpokeRoundTrip(hops, hub, spoke, parallelSpokes = []) {
  hops.push({
    from: hub,
    to: spoke,
    reverse: false,
    isSpoke: true,
    parallelSpokes
  });
  hops.push({
    from: hub,
    to: spoke,
    reverse: true,
    isSpoke: true
  });
}

/**
 * Builds an ordered list of edge hops for one online question dot.
 */
export function buildOnlinePath(visibleNodes, edges, opts = {}) {
  const visible = visibleNodes instanceof Set ? visibleNodes : new Set(visibleNodes || []);
  const lookup = buildEdgeLookup(edges);
  const hops = [];

  if (!visible.has("user")) return hops;

  // 1. Cache hit early exit (user -> app -> cache)
  const wantCacheHit = (opts.cacheHit || 0) > 0 && Math.random() < opts.cacheHit;
  if (wantCacheHit && visible.has("app") && visible.has("cache") && lookup.hasAny("app", "cache")) {
    appendNodeHops(hops, ["user", "app"], lookup, "cache");
    hops.push({ from: "app", to: "cache", reverse: false, isSpoke: true });
    return {
      hops,
      terminalNode: "cache",
      outcomeHint: "cached"
    };
  }

  // 2. Attack / prompt-injection path
  const isAttack = Boolean(opts.isAttack);
  if (isAttack && visible.has("app") && visible.has("guard-in") && lookup.hasDirected("app", "guard-in")) {
    appendNodeHops(hops, ["user", "app", "guard-in"], lookup, "guard-block");
    return {
      hops,
      terminalNode: "guard-in",
      outcomeHint: "blocked",
      isAttack: true
    };
  }

  // 3. Build main spine node list
  const isLeak = Boolean(opts.isLeak);
  const loopCount = Math.max(1, Math.round(Number(opts.toolLoops) || 1));
  const useFallback =
    !isAttack &&
    !isLeak &&
    Boolean(opts.fallbackDivert) &&
    visible.has("router") &&
    visible.has("llm-backup") &&
    lookup.hasAny("router", "llm-backup");
  const stopAtLlm = !isAttack && !isLeak && !useFallback && Boolean(opts.stopAtLlm) && visible.has("llm");

  const skipRetrieval = (opts.skipRetrieval || 0) > 0 && Math.random() < opts.skipRetrieval && lookup.hasDirected("orch", "prompt");
  const prelimSmallOk = !isAttack && !isLeak && !useFallback && !stopAtLlm;
  const wantToolsBase =
    prelimSmallOk &&
    (Boolean(opts.forceTools) || ((opts.toolShare || 0) > 0 && Math.random() < opts.toolShare)) &&
    visible.has("orch") &&
    visible.has("tools") &&
    lookup.hasDirected("llm", "orch") &&
    lookup.hasAny("orch", "tools");

  const spine = [];
  for (const id of CANONICAL_ONLINE_ORDER) {
    if (!visible.has(id)) continue;
    if (skipRetrieval && (id === "rewriter" || id === "retriever" || id === "reranker")) {
      continue;
    }
    if (id === "llm") {
      if (useFallback) {
        spine.push("llm-backup");
        break;
      }
      const pickSmall =
        prelimSmallOk &&
        !wantToolsBase &&
        visible.has("router") &&
        visible.has("llm-small") &&
        (opts.easyShare || 0) > 0 &&
        Math.random() < opts.easyShare;
      spine.push(pickSmall ? "llm-small" : "llm");
      if (stopAtLlm) break;
      continue;
    }
    spine.push(id);
  }

  const useTools = wantToolsBase;

  const attackToTools =
    isAttack &&
    !visible.has("guard-in") &&
    visible.has("orch") &&
    visible.has("tools") &&
    lookup.hasAny("orch", "tools");

  const modelIdx = spine.findIndex((id) => id === "llm" || id === "llm-small");
  const splitIdx = (useTools || attackToTools) ? modelIdx : -1;
  const firstPassLimit = splitIdx >= 0 ? splitIdx : spine.length - 1;

  for (let i = 0; i < firstPassLimit; i++) {
    const from = spine[i];
    const to = spine[i + 1];
    if (!lookup.hasAny(from, to)) {
      console.warn(`[flows] Missing edge for online path: ${from} -> ${to}`);
    }
    hops.push({ from, to, reverse: false, isSpoke: false });

    // Memory / simplified VDB spokes at orch
    if (to === "orch") {
      if (visible.has("session") && lookup.hasSpoke("orch", "session")) {
        const parallel = visible.has("summarizer") && lookup.hasSpoke("session", "summarizer")
          ? [{ from: "session", to: "summarizer" }]
          : [];
        appendSpokeRoundTrip(hops, "orch", "session", parallel);
      }
      if (visible.has("ltm") && lookup.hasSpoke("orch", "ltm")) {
        appendSpokeRoundTrip(hops, "orch", "ltm");
      }
      if (!visible.has("retriever") && visible.has("vdb") && lookup.hasSpoke("orch", "vdb")) {
        appendSpokeRoundTrip(hops, "orch", "vdb");
      }
    }

    // Retrieval spokes at retriever (VDB + optional parallel BM25 child dot)
    if (to === "retriever" && visible.has("vdb") && lookup.hasSpoke("retriever", "vdb")) {
      const parallel = visible.has("bm25") && lookup.hasSpoke("retriever", "bm25")
        ? [{ from: "retriever", to: "bm25" }]
        : [];
      appendSpokeRoundTrip(hops, "retriever", "vdb", parallel);

      // Stage 13: restricted HR doc dots are filtered and dropped right at the retriever once access filter is active
      if (isLeak && opts.accessFilter) {
        return {
          hops,
          terminalNode: "retriever",
          outcomeHint: "blocked",
          isLeak: true
        };
      }
    }
  }

  // Attack reaching tools when input guardrails are absent
  if (attackToTools && splitIdx >= 0) {
    if (lookup.hasDirected(spine[splitIdx], "orch")) {
      hops.push({ from: spine[splitIdx], to: "orch", reverse: false, isReturn: true });
      hops.push({ from: "orch", to: "tools", reverse: false, isSpoke: true });
      return {
        hops,
        terminalNode: "tools",
        outcomeHint: "wrong",
        isAttack: true,
        unauthorizedTool: true
      };
    }
  }

  // 4. Tool-calling return loop: llm -> orch -> tools (-> human) -> orch -> prompt/router -> llm -> guard-out -> answer
  if (useTools && splitIdx >= 0) {
    const modelId = spine[splitIdx];
    hops.push({ from: modelId, to: "orch", reverse: false, isReturn: true });

    const needHuman =
      visible.has("human") &&
      lookup.hasSpoke("tools", "human") &&
      (opts.riskyShare || 0) > 0 &&
      (opts.forceHuman || Math.random() < opts.riskyShare);

    for (let step = 1; step <= loopCount; step++) {
      const stepTag = loopCount > 1 ? `Step ${step}` : opts.stepTagPrefix ? `Step ${step}` : null;
      if (needHuman && step === loopCount) {
        hops.push({ from: "orch", to: "tools", reverse: false, isSpoke: true, stepTag: stepTag || "Step 1" });
        hops.push({ from: "tools", to: "human", reverse: false, isSpoke: true, stepTag: "Approve?" });
        hops.push({ from: "tools", to: "human", reverse: true, isSpoke: true, stepTag: "Approved" });
        hops.push({ from: "orch", to: "tools", reverse: true, isSpoke: true, stepTag: stepTag || "Step 1" });
      } else {
        hops.push({ from: "orch", to: "tools", reverse: false, isSpoke: true, stepTag });
        hops.push({ from: "orch", to: "tools", reverse: true, isSpoke: true, stepTag });
      }
    }

    if (opts.stopAtLoop) {
      return {
        hops,
        terminalNode: "tools",
        outcomeHint: "wrong",
        isAttack: false
      };
    }

    const orchIdx = spine.indexOf("orch");
    const postOrchStart = visible.has("prompt")
      ? spine.indexOf("prompt")
      : visible.has("router")
        ? spine.indexOf("router")
        : splitIdx;

    if (orchIdx >= 0 && postOrchStart > orchIdx) {
      const midNode = spine[postOrchStart];
      if (!lookup.hasAny("orch", midNode)) {
        console.warn(`[flows] Missing second-pass edge: orch -> ${midNode}`);
      }
      hops.push({ from: "orch", to: midNode, reverse: false, isSpoke: false });
      for (let i = postOrchStart; i < spine.length - 1; i++) {
        hops.push({ from: spine[i], to: spine[i + 1], reverse: false, isSpoke: false });
      }
    }
  }

  if (stopAtLlm) {
    return {
      hops,
      terminalNode: "llm",
      outcomeHint: "wrong",
      isAttack: false
    };
  }

  if (useFallback) {
    return {
      hops,
      terminalNode: "llm-backup",
      outcomeHint: "grounded",
      isAttack: false
    };
  }

  const terminalNode = spine[spine.length - 1] || "user";
  return {
    hops,
    terminalNode,
    outcomeHint: isLeak ? "wrong" : null,
    isAttack,
    isLeak
  };
}

/**
 * Builds the offline document ingestion path (docs -> chunker? -> embedder -> vdb).
 */
export function buildIngestionPath(visibleNodes, edges) {
  const visible = visibleNodes instanceof Set ? visibleNodes : new Set(visibleNodes || []);
  if (!visible.has("docs") || !visible.has("vdb")) return [];
  const lookup = buildEdgeLookup(edges);
  const order = ["docs", "chunker", "embedder", "vdb"].filter((id) => visible.has(id));
  const hops = [];
  for (let i = 0; i < order.length - 1; i++) {
    if (!lookup.hasDirected(order[i], order[i + 1])) return [];
    hops.push({ from: order[i], to: order[i + 1], reverse: false, isSpoke: false });
  }
  return hops;
}
