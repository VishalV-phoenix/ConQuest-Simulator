function findCycle(nodes, edges) {
  const adj = new Map();
  for (const n of nodes) adj.set(n, []);
  for (const [u, v] of edges) {
    if (!adj.has(u)) adj.set(u, []);
    if (!adj.get(u).includes(v)) adj.get(u).push(v);
  }

  const color = new Map(); // 1 visiting, 2 done
  for (const start of nodes) {
    if (color.get(start)) continue;
    const stack = [[start, 0]];
    color.set(start, 1);

    while (stack.length) {
      const top = stack[stack.length - 1];
      const u = top[0];
      const nbrs = adj.get(u) || [];
      if (top[1] >= nbrs.length) {
        color.set(u, 2);
        stack.pop();
        continue;
      }
      const v = nbrs[top[1]++];
      const c = color.get(v);
      if (c === 1) {
        const cycleNodes = [v];
        for (let i = stack.length - 1; i >= 0; i--) {
          cycleNodes.push(stack[i][0]);
          if (stack[i][0] === v) break;
        }
        cycleNodes.reverse();
        const cycleEdges = [];
        for (let i = 0; i < cycleNodes.length - 1; i++) {
          cycleEdges.push([cycleNodes[i], cycleNodes[i + 1]]);
        }
        return { cycleNodes, cycleEdges };
      }
      if (!c) {
        color.set(v, 1);
        stack.push([v, 0]);
      }
    }
  }
  return null;
}

function topoSort(nodes, edges) {
  const indeg = new Map(nodes.map((n) => [n, 0]));
  const adj = new Map(nodes.map((n) => [n, []]));
  for (const [u, v] of edges) {
    if (!adj.get(u).includes(v)) {
      adj.get(u).push(v);
      indeg.set(v, (indeg.get(v) || 0) + 1);
    }
  }
  const queue = nodes.filter((n) => indeg.get(n) === 0).sort();
  const order = [];
  while (queue.length) {
    const u = queue.shift();
    order.push(u);
    for (const v of adj.get(u)) {
      indeg.set(v, indeg.get(v) - 1);
      if (indeg.get(v) === 0) {
        queue.push(v);
        queue.sort();
      }
    }
  }
  return order.length === nodes.length ? order : null;
}

export function formatScheduleOp(op) {
  if (op.kind === "R" || op.kind === "W") return `${op.kind}${op.txn.slice(1)}(${op.item})`;
  return `${op.kind}${op.txn.slice(1)}`;
}

export function parseSchedule(str) {
  const tokens = String(str || "")
    .trim()
    .split(/[\s,;]+/)
    .filter(Boolean);
  return tokens.map((tok) => {
    const rw = tok.match(/^([RW])(\d+)\(([^)]+)\)$/i);
    if (rw) {
      return { kind: rw[1].toUpperCase(), txn: `T${rw[2]}`, item: rw[3].toUpperCase() };
    }
    const ca = tok.match(/^([CA])(\d+)$/i);
    if (ca) {
      return { kind: ca[1].toUpperCase(), txn: `T${ca[2]}`, item: null };
    }
    throw new Error(`Invalid schedule token: "${tok}"`);
  });
}

export const SCHEDULE_PRESETS = [
  {
    id: "cycle-lost-update",
    label: "Interleaved R1, R2, W1, W2 on A",
    schedule: "R1(A) R2(A) W1(A) W2(A)"
  },
  {
    id: "serializable-ab",
    label: "Grouped T1 then T2 across A and B",
    schedule: "R1(A) W1(A) R2(A) W2(A) R1(B) W1(B) R2(B) W2(B)"
  },
  {
    id: "not-recoverable",
    label: "W1(A) R2(A) with C2 before C1",
    schedule: "W1(A) R2(A) C2 C1"
  },
  {
    id: "recoverable-not-aca",
    label: "W1(A) R2(A) with C1 before C2",
    schedule: "W1(A) R2(A) C1 C2"
  },
  {
    id: "aca-not-strict",
    label: "W1(A) W2(A) before C1, C2",
    schedule: "W1(A) W2(A) C1 C2"
  },
  {
    id: "strict",
    label: "W1(A) C1 before R2(A) C2",
    schedule: "W1(A) C1 R2(A) C2"
  }
];

function classifyRecovery(ops) {
  const txnEnd = new Map(); // txn -> { kind: 'C'|'A', index }
  ops.forEach((op, idx) => {
    if (op.kind === "C" || op.kind === "A") {
      txnEnd.set(op.txn, { kind: op.kind, index: idx });
    }
  });

  // Track writes per item so we detect reads-from and overwrites before commit/abort
  const writesByItem = new Map(); // item -> [{ txn, index }]
  let recoverable = true;
  let cascadeless = true;
  let strict = true;
  const recoveryReasons = [];

  for (let idx = 0; idx < ops.length; idx++) {
    const op = ops[idx];
    if (op.kind !== "R" && op.kind !== "W") continue;

    const priorWrites = writesByItem.get(op.item) || [];
    // Check strictness against ALL prior uncommitted writes on the same item by another txn
    for (const pw of priorWrites) {
      if (pw.txn === op.txn) continue;
      const writerEnd = txnEnd.get(pw.txn);
      const writerEndedBeforeOp = writerEnd && writerEnd.index < idx;
      if (!writerEndedBeforeOp) {
        strict = false;
        recoveryReasons.push(`${formatScheduleOp(op)} touches ${op.item} written by ${pw.txn} before ${pw.txn} commits or aborts.`);
      }
    }

    if (op.kind === "R") {
      // Last prior write whose writer has not already aborted before this read
      const liveWrites = priorWrites.filter((pw) => {
        const wEnd = txnEnd.get(pw.txn);
        return !(wEnd && wEnd.kind === "A" && wEnd.index < idx);
      });
      const lastWrite = liveWrites[liveWrites.length - 1];
      if (lastWrite && lastWrite.txn !== op.txn) {
        const ti = lastWrite.txn;
        const tj = op.txn;
        const tiEnd = txnEnd.get(ti);
        const tjEnd = txnEnd.get(tj);

        const tiCommittedBeforeRead = tiEnd && tiEnd.kind === "C" && tiEnd.index < idx;
        if (!tiCommittedBeforeRead) {
          cascadeless = false;
          recoveryReasons.push(`${tj} reads ${op.item} written by uncommitted ${ti} (not cascadeless).`);
        }

        if (tjEnd && tjEnd.kind === "C") {
          const tiCommittedBeforeTjCommits = tiEnd && tiEnd.kind === "C" && tiEnd.index < tjEnd.index;
          if (!tiCommittedBeforeTjCommits) {
            recoverable = false;
            recoveryReasons.push(
              tiEnd?.kind === "A"
                ? `${tj} commits after reading ${op.item} from aborted ${ti} (not recoverable).`
                : `${tj} commits before ${ti} commits after reading ${op.item} from ${ti} (not recoverable).`
            );
          }
        }
      }
    }

    if (op.kind === "W") {
      if (!writesByItem.has(op.item)) writesByItem.set(op.item, []);
      writesByItem.get(op.item).push({ txn: op.txn, index: idx });
    }
  }

  // Containment invariants: strict <= cascadeless <= recoverable
  if (!recoverable) cascadeless = false;
  if (!cascadeless) strict = false;

  return {
    recoverable,
    cascadeless,
    strict,
    reasons: [...new Set(recoveryReasons)]
  };
}

/**
 * Pure schedule conflict detector and classifier for Lab 3.
 * Accepts either a schedule string ("R1(A) W1(A) ...") or an array of op objects.
 */
export function analyzeScheduleTrace(input) {
  const ops = typeof input === "string" ? parseSchedule(input) : (input || []).map((o) => ({ ...o }));
  const nodes = [...new Set(ops.map((o) => o.txn))].sort();
  if (!nodes.length) {
    return {
      ops: [],
      nodes: [],
      edges: [],
      conflicts: [],
      conflictSerializable: true,
      serialOrder: [],
      cycleEdges: [],
      recoverable: true,
      cascadeless: true,
      strict: true,
      frames: [{
        step: 0,
        actor: "SYS",
        op: "empty",
        status: "ok",
        nodes: [],
        edges: [],
        cycleEdges: [],
        highlightIndices: [],
        note: "Add operations or choose a preset schedule."
      }]
    };
  }

  // Find all conflicting pairs in chronological order (different txn, same item, at least one W)
  const conflicts = [];
  for (let i = 0; i < ops.length; i++) {
    const a = ops[i];
    if (a.kind !== "R" && a.kind !== "W") continue;
    for (let j = i + 1; j < ops.length; j++) {
      const b = ops[j];
      if (b.kind !== "R" && b.kind !== "W") continue;
      if (a.txn === b.txn || a.item !== b.item) continue;
      if (a.kind === "W" || b.kind === "W") {
        conflicts.push({
          i,
          j,
          from: a.txn,
          to: b.txn,
          item: a.item,
          pairKind: `${a.kind}-${b.kind}`,
          labelA: formatScheduleOp(a),
          labelB: formatScheduleOp(b)
        });
      }
    }
  }

  const allEdges = [];
  const edgeKeys = new Set();
  for (const c of conflicts) {
    const key = `${c.from}->${c.to}`;
    if (!edgeKeys.has(key)) {
      edgeKeys.add(key);
      allEdges.push([c.from, c.to]);
    }
  }

  const finalCycle = findCycle(nodes, allEdges);
  const conflictSerializable = !finalCycle;
  const serialOrder = conflictSerializable ? topoSort(nodes, allEdges) : null;
  const rec = classifyRecovery(ops);

  // Build trace frames so edges appear one by one
  const frames = [];
  let step = 0;
  const shownEdges = [];
  const shownKeys = new Set();

  frames.push({
    step: step++,
    actor: "SYS",
    op: "scan",
    status: "ok",
    nodes,
    edges: [],
    cycleEdges: [],
    highlightIndices: [],
    note: `Schedule has ${ops.length} operations across ${nodes.join(", ")}. Scanning for conflicts (R-W, W-R, W-W)...`
  });

  for (const c of conflicts) {
    const key = `${c.from}->${c.to}`;
    const isNewEdge = !shownKeys.has(key);
    if (isNewEdge) {
      shownKeys.add(key);
      shownEdges.push([c.from, c.to]);
    }
    const curCycle = findCycle(nodes, shownEdges);
    frames.push({
      step: step++,
      actor: c.from,
      op: `${c.from} -> ${c.to}`,
      status: curCycle ? "aborted" : "ok",
      nodes,
      edges: shownEdges.map((e) => [...e]),
      cycleEdges: curCycle ? curCycle.cycleEdges : [],
      highlightIndices: [c.i, c.j],
      note: `${c.labelA} before ${c.labelB} (${c.pairKind} conflict on ${c.item}) ${isNewEdge ? `adds edge ${c.from} -> ${c.to}` : `confirms ${c.from} -> ${c.to}`}${curCycle ? " — CYCLE detected!" : "."}`
    });
  }

  frames.push({
    step: step++,
    actor: "SYS",
    op: "classify",
    status: conflictSerializable && rec.recoverable ? "ok" : "aborted",
    nodes,
    edges: allEdges.map((e) => [...e]),
    cycleEdges: finalCycle ? finalCycle.cycleEdges : [],
    highlightIndices: [],
    note: conflictSerializable
      ? `Conflict serializable (no cycle). Equivalent serial order: ${serialOrder.join(" -> ")}.`
      : `Cycle in precedence graph: NOT conflict serializable.`
  });

  return {
    ops,
    nodes,
    edges: allEdges,
    conflicts,
    conflictSerializable,
    serialOrder,
    cycleEdges: finalCycle ? finalCycle.cycleEdges : [],
    recoverable: rec.recoverable,
    cascadeless: rec.cascadeless,
    strict: rec.strict,
    recoveryReasons: rec.reasons,
    frames
  };
}
