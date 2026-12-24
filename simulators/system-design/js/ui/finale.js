import { trapFocusKeydown } from "/shared/js/ui/infoDrawer.js?v=3";

function stripTokens(text = "") {
  return text.replace(/\{\{([a-z0-9-]+)(?:\|([^}]+))?\}\}/gi, (_, id, label) => label || id);
}

const INTERVIEW_STEPS = [
  {
    step: "1. Clarify requirements",
    detail: "Confirm functional scope, target users, read/write behavior, and non-functional goals (latency, availability, consistency)."
  },
  {
    step: "2. Back-of-the-envelope estimate",
    detail: "Estimate QPS, read-to-write ratio, bandwidth, and storage size so you know when one machine won't suffice."
  },
  {
    step: "3. API & data model",
    detail: "Sketch core endpoints and tables/schemas, choosing SQL vs NoSQL and identifying candidate shard keys early."
  },
  {
    step: "4. High-level design",
    detail: "Connect Clients → CDN / API Gateway → Load Balancer → Stateless App Servers → Cache / Queue → Databases."
  },
  {
    step: "5. Deep dive bottlenecks",
    detail: "Address hot spots: read replicas, caching + stampede locks, sharding + consistent hashing, async queues, and idempotency."
  },
  {
    step: "6. Trade-offs & failures",
    detail: "Call out SPOFs, replication lag, CP vs AP during partitions, rate limiting, timeouts, and circuit breakers."
  }
];

export class FinaleModal {
  constructor({ onReplayStage }) {
    this.backdropEl = document.getElementById("finale-modal-backdrop");
    this.bodyEl = document.getElementById("finale-modal-body");
    this.closeBtn = document.getElementById("btn-close-finale");
    this.doneBtn = document.getElementById("btn-finale-back");
    this.onReplayStage = onReplayStage;
    this._prevFocus = null;

    this.closeBtn?.addEventListener("click", () => this.close());
    this.doneBtn?.addEventListener("click", () => this.close());
    this.backdropEl?.addEventListener("click", (e) => {
      if (e.target === this.backdropEl) this.close();
    });
    document.addEventListener("keydown", (e) => {
      if (!this.isOpen()) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.close();
        return;
      }
      trapFocusKeydown(this.backdropEl?.querySelector(".modal-card") || this.backdropEl, e);
    });
  }

  isOpen() {
    return Boolean(this.backdropEl && !this.backdropEl.classList.contains("hidden"));
  }

  open(stages) {
    if (!this.backdropEl || !this.bodyEl) return;
    this._prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.bodyEl.innerHTML = "";

    const intro = document.createElement("p");
    intro.className = "finale-intro";
    intro.textContent =
      "You built the complete production architecture from one server to a global, resilient system. Here is your problem → fix → trade-off summary:";
    this.bodyEl.appendChild(intro);

    const tableWrap = document.createElement("div");
    tableWrap.className = "recap-table-wrap";
    const table = document.createElement("table");
    table.className = "recap-table";

    const thead = document.createElement("thead");
    thead.innerHTML = `
      <tr>
        <th>Stage</th>
        <th>Problem</th>
        <th>Fix</th>
        <th>Trade-off</th>
        <th>Action</th>
      </tr>
    `;
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (const stage of stages) {
      if (!stage.implemented) continue;
      const correctOpt = stage.question.options.find((o) => o.correct);

      const tr = document.createElement("tr");

      const tdStage = document.createElement("td");
      tdStage.className = "recap-stage-cell";
      tdStage.textContent = `${stage.id}. ${stage.title}`;

      const tdProblem = document.createElement("td");
      tdProblem.textContent = stage.incident.title;

      const tdFix = document.createElement("td");
      tdFix.textContent = correctOpt ? stripTokens(correctOpt.text) : "";

      const tdTradeoff = document.createElement("td");
      tdTradeoff.textContent = correctOpt?.tradeoff ? stripTokens(correctOpt.tradeoff) : "";

      const tdAction = document.createElement("td");
      const replayBtn = document.createElement("button");
      replayBtn.type = "button";
      replayBtn.className = "btn btn-secondary btn-xs";
      replayBtn.textContent = "Review";
      replayBtn.addEventListener("click", () => {
        this.close();
        this.onReplayStage(stage.id);
      });
      tdAction.appendChild(replayBtn);

      tr.appendChild(tdStage);
      tr.appendChild(tdProblem);
      tr.appendChild(tdFix);
      tr.appendChild(tdTradeoff);
      tr.appendChild(tdAction);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    tableWrap.appendChild(table);
    this.bodyEl.appendChild(tableWrap);

    const fwTitle = document.createElement("h4");
    fwTitle.className = "finale-subheading";
    fwTitle.textContent = "6-Step System Design Interview Framework";
    this.bodyEl.appendChild(fwTitle);

    const grid = document.createElement("div");
    grid.className = "framework-grid";
    for (const item of INTERVIEW_STEPS) {
      const card = document.createElement("div");
      card.className = "framework-card";
      const h = document.createElement("strong");
      h.textContent = item.step;
      const p = document.createElement("p");
      p.textContent = item.detail;
      card.appendChild(h);
      card.appendChild(p);
      grid.appendChild(card);
    }
    this.bodyEl.appendChild(grid);

    const crossLink = document.createElement("div");
    crossLink.className = "finale-crosslink";
    const crossText = document.createElement("span");
    crossText.textContent = "Next: ";
    const link = document.createElement("a");
    link.className = "finale-link";
    link.href = "/simulators/ai-system-design/";
    link.textContent = "AI System Design";
    const sep = document.createElement("span");
    sep.textContent = " · ";
    const dbmsLink = document.createElement("a");
    dbmsLink.className = "finale-link";
    dbmsLink.href = "/simulators/dbms/";
    dbmsLink.textContent = "DBMS";
    crossLink.appendChild(crossText);
    crossLink.appendChild(link);
    crossLink.appendChild(sep);
    crossLink.appendChild(dbmsLink);
    this.bodyEl.appendChild(crossLink);

    this.backdropEl.classList.remove("hidden");
    this.closeBtn?.focus();
  }

  close() {
    this.backdropEl?.classList.add("hidden");
    if (this._prevFocus && document.contains(this._prevFocus) && typeof this._prevFocus.focus === "function") {
      this._prevFocus.focus();
    }
    this._prevFocus = null;
  }
}
