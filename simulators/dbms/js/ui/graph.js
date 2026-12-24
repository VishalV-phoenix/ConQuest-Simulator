const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Shared directed graph renderer for Wait-For Graph (Labs 2, 4) and Precedence Graph (Lab 3).
 */
export function renderDirectedGraph(
  container,
  { nodes = ["T1", "T2"], edges = [], cycleEdges = [], emptyText = "No wait edges." } = {}
) {
  container.innerHTML = "";

  if (!edges.length && emptyText) {
    const empty = document.createElement("p");
    empty.className = "muted-note";
    empty.textContent = emptyText;
    container.appendChild(empty);
    return;
  }

  const w = 320;
  const h = nodes.length <= 2 ? 100 : 148;
  const positions =
    nodes.length === 2
      ? { [nodes[0]]: { x: 76, y: 50 }, [nodes[1]]: { x: 244, y: 50 } }
      : {
          [nodes[0]]: { x: 160, y: 30 },
          [nodes[1]]: { x: 74, y: 114 },
          [nodes[2]]: { x: 246, y: 114 }
        };

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("class", "directed-graph-svg");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", edges.length ? `Directed graph with ${edges.length} edges` : emptyText);

  const defs = document.createElementNS(SVG_NS, "defs");
  defs.innerHTML = `
    <marker id="dg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path class="dg-arrow" d="M 0 1 L 8 5 L 0 9 z" />
    </marker>
    <marker id="dg-arrow-cycle" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path class="dg-arrow is-cycle" d="M 0 1 L 8 5 L 0 9 z" />
    </marker>
  `;
  svg.appendChild(defs);

  const cycleEdgeSet = new Set(cycleEdges.map(([u, v]) => `${u}->${v}`));
  const cycleNodeSet = new Set(cycleEdges.flat());
  const r = 22;

  for (const [u, v] of edges) {
    const p1 = positions[u];
    const p2 = positions[v];
    if (!p1 || !p2) continue;

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    // Curve slightly so u->v and v->u never overlap
    const nx = -uy;
    const ny = ux;
    const hasReverse = edges.some(([a, b]) => a === v && b === u);
    const curve = hasReverse ? 20 : 10;

    const sx = p1.x + ux * (r + 2) + nx * (hasReverse ? 5 : 0);
    const sy = p1.y + uy * (r + 2) + ny * (hasReverse ? 5 : 0);
    const ex = p2.x - ux * (r + 4) + nx * (hasReverse ? 5 : 0);
    const ey = p2.y - uy * (r + 4) + ny * (hasReverse ? 5 : 0);
    const cx = (sx + ex) / 2 + nx * curve;
    const cy = (sy + ey) / 2 + ny * curve;

    const isCycle = cycleEdgeSet.has(`${u}->${v}`) || hasReverse;
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`);
    path.setAttribute("fill", "none");
    path.setAttribute("class", `dg-edge${isCycle ? " is-cycle" : ""}`);
    path.setAttribute("marker-end", `url(#${isCycle ? "dg-arrow-cycle" : "dg-arrow"})`);
    svg.appendChild(path);
  }

  for (const id of nodes) {
    const pos = positions[id];
    const g = document.createElementNS(SVG_NS, "g");
    const isCycleNode = cycleNodeSet.has(id);
    g.setAttribute("class", `dg-node dg-node-${id.toLowerCase()}${isCycleNode ? " is-cycle" : ""}`);

    const c = document.createElementNS(SVG_NS, "circle");
    c.setAttribute("cx", String(pos.x));
    c.setAttribute("cy", String(pos.y));
    c.setAttribute("r", String(r));
    g.appendChild(c);

    const t = document.createElementNS(SVG_NS, "text");
    t.setAttribute("x", String(pos.x));
    t.setAttribute("y", String(pos.y + 4));
    t.setAttribute("text-anchor", "middle");
    t.textContent = id;
    g.appendChild(t);

    svg.appendChild(g);
  }

  container.appendChild(svg);
}
