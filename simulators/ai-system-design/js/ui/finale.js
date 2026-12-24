import { trapFocusKeydown } from "/shared/js/ui/infoDrawer.js?v=3";

function stripTokens(text = "") {
  return text.replace(/\{\{([a-z0-9-]+)(?:\|([^}]+))?\}\}/gi, (_, id, label) => label || id);
}

const AI_DESIGN_FRAMEWORK = [
  {
    step: "1. Requirements",
    detail: "What is the task? Who are the users? Priorities: accuracy, latency, cost, privacy. What must the system never do?"
  },
  {
    step: "2. Data",
    detail: "Which sources, how much, how often they change, who may see what (access control)."
  },
  {
    step: "3. Model choice",
    detail: "Hosted API or self-hosted? Small cheap model or large one? Embedding model?"
  },
  {
    step: "4. Architecture",
    detail: "Ingestion, retrieval, prompt building, generation, tools. Draw the data flow."
  },
  {
    step: "5. Evaluation",
    detail: "A test set and metrics before launch: retrieval quality, faithfulness, correctness."
  },
  {
    step: "6. Safety",
    detail: "Guardrails, prompt injection defences, PII handling, human review where it matters."
  },
  {
    step: "7. Cost and latency",
    detail: "Token estimates, caching, model routing, streaming."
  },
  {
    step: "8. Monitoring",
    detail: "Logs and traces, user feedback, regression tests when prompts or models change."
  }
];

const APPROACH_COMPARISON = [
  {
    approach: "Prompting",
    does: "Instructions and examples in the input",
    when: "Always start here",
    limits: "Limited by context window; does not add knowledge"
  },
  {
    approach: "RAG",
    does: "Retrieves documents at query time",
    when: "Private, large or frequently changing knowledge; need citations",
    limits: "Retrieval quality matters; extra latency"
  },
  {
    approach: "Fine-tuning",
    does: "Updates model weights on your examples",
    when: "Consistent style or format, domain wording, shrinking a big model's behaviour into a smaller one",
    limits: "Costly to redo; poor for fast-changing facts; cannot cite sources"
  },
  {
    approach: "LoRA / parameter-efficient tuning",
    does: "Trains small adapter matrices on a frozen base model",
    when: "Fine-tuning with less memory and compute",
    limits: "Still needs good training data"
  }
];

const SELF_TEST_FLASHCARDS = [
  {
    q: "Your RAG bot answers wrongly although the document exists. What do you check?",
    a: "First whether the right chunk is retrieved in the top-k. If not, fix chunking, add hybrid search or reranking. If yes, look at the prompt, context size and grounding rules."
  },
  {
    q: "Why chunk documents? What is overlap for?",
    a: "Models and embeddings have limits and one vector per huge document is blurry. Overlap stops an idea from being cut at a boundary."
  },
  {
    q: "Why use a reranker?",
    a: "Vector search is a fast rough filter. A cross-encoder reads the query and chunk together and orders the shortlist more accurately, so fewer, better chunks go in the prompt."
  },
  {
    q: "RAG vs fine-tuning?",
    a: "RAG adds changing or private knowledge at query time and can cite sources. Fine-tuning changes style or behaviour and is costly to redo for fast-changing facts."
  },
  {
    q: "How do you handle a long conversation?",
    a: "Store it by session, keep recent turns, summarize older ones, retrieve long-term facts when relevant, and budget tokens for the answer."
  },
  {
    q: "How do you protect against prompt injection?",
    a: "Treat retrieved and tool content as untrusted data, separate it from instructions, use least-privilege tools, require confirmation for sensitive actions, and filter input and output."
  },
  {
    q: "How would you cut LLM cost by half?",
    a: "Route easy requests to a smaller model, cache (exact and semantic), shorten prompts and retrieve fewer chunks, cap output length, and batch offline jobs."
  },
  {
    q: "How do you reduce perceived latency?",
    a: "Stream tokens, shorten outputs, run independent steps in parallel, cache, and use a faster model for simple steps."
  },
  {
    q: "How do you evaluate a RAG system?",
    a: "A test set of questions with known source chunks. Measure retrieval (hit rate, MRR) and generation (faithfulness, correctness), use human checks to calibrate any LLM judge, and rerun on every change."
  },
  {
    q: "Workflow or agent?",
    a: "Use a fixed workflow when steps are known (predictable, cheaper). Use an agent only for open-ended tasks, with step limits and human confirmation for risky actions."
  },
  {
    q: "Why must tool calls be idempotent?",
    a: "Retries after timeouts can repeat the call; an idempotent tool gives the same result and avoids double refunds or duplicate orders."
  },
  {
    q: "How do you enforce per-user document access?",
    a: "Store permission metadata with each chunk and filter at retrieval time, before anything reaches the model."
  }
];

function makeSubheading(text) {
  const h = document.createElement("h4");
  h.className = "finale-subheading";
  h.textContent = text;
  return h;
}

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
      "You grew a bare model API call into a full production LLM application with retrieval, memory, tools, guardrails, cost controls, evaluation, and monitoring.";
    this.bodyEl.appendChild(intro);

    // 1. Recap table generated from stages.js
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

      tr.append(tdStage, tdProblem, tdFix, tdTradeoff, tdAction);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    tableWrap.appendChild(table);
    this.bodyEl.appendChild(tableWrap);

    // 2. The PDF's 8-step framework
    this.bodyEl.appendChild(makeSubheading("8-Step Framework for Any AI Design Question"));
    const grid = document.createElement("div");
    grid.className = "framework-grid framework-grid-2";
    for (const item of AI_DESIGN_FRAMEWORK) {
      const card = document.createElement("div");
      card.className = "framework-card";
      const h = document.createElement("strong");
      h.textContent = item.step;
      const p = document.createElement("p");
      p.textContent = item.detail;
      card.append(h, p);
      grid.appendChild(card);
    }
    this.bodyEl.appendChild(grid);

    // 3. Prompting vs RAG vs fine-tuning (including LoRA + interview line)
    this.bodyEl.appendChild(makeSubheading("Prompting vs RAG vs Fine-Tuning"));
    const decisionCard = document.createElement("div");
    decisionCard.className = "finale-decision-card";

    const quote = document.createElement("p");
    quote.className = "finale-interview-line";
    quote.textContent =
      "Interview line: \"Start with prompting, add RAG for knowledge, and fine-tune last for style or behaviour. RAG updates by re-indexing a document, while fine-tuning would need retraining.\"";
    decisionCard.appendChild(quote);

    const compWrap = document.createElement("div");
    compWrap.className = "recap-table-wrap recap-table-compact";
    const compTable = document.createElement("table");
    compTable.className = "recap-table";
    compTable.innerHTML = `
      <thead>
        <tr>
          <th>Approach</th>
          <th>What it does</th>
          <th>Choose when</th>
          <th>Limits</th>
        </tr>
      </thead>
    `;
    const compBody = document.createElement("tbody");
    for (const row of APPROACH_COMPARISON) {
      const tr = document.createElement("tr");
      const c1 = document.createElement("td");
      c1.className = "recap-stage-cell";
      c1.textContent = row.approach;
      const c2 = document.createElement("td");
      c2.textContent = row.does;
      const c3 = document.createElement("td");
      c3.textContent = row.when;
      const c4 = document.createElement("td");
      c4.textContent = row.limits;
      tr.append(c1, c2, c3, c4);
      compBody.appendChild(tr);
    }
    compTable.appendChild(compBody);
    compWrap.appendChild(compTable);
    decisionCard.appendChild(compWrap);
    this.bodyEl.appendChild(decisionCard);

    // 4. Self-test flashcards (12 PDF questions, keyboard accessible)
    const fcHead = document.createElement("div");
    fcHead.className = "flashcard-header-row";
    fcHead.appendChild(makeSubheading("Self-Test Flashcards (12 Questions — click or press Enter / Space to flip)"));

    const flipAllBtn = document.createElement("button");
    flipAllBtn.type = "button";
    flipAllBtn.className = "btn btn-secondary btn-xs";
    flipAllBtn.textContent = "Show all answers";
    fcHead.appendChild(flipAllBtn);
    this.bodyEl.appendChild(fcHead);

    const fcGrid = document.createElement("div");
    fcGrid.className = "flashcards-grid";
    const cardBtns = [];

    const setFlipped = (btn, faceLabel, textEl, item, idx, flipped) => {
      btn.setAttribute("aria-pressed", String(flipped));
      btn.classList.toggle("is-flipped", flipped);
      faceLabel.textContent = flipped ? `A${idx + 1} · Model answer` : `Q${idx + 1} of ${SELF_TEST_FLASHCARDS.length} · Tap to reveal`;
      textEl.textContent = flipped ? item.a : item.q;
    };

    SELF_TEST_FLASHCARDS.forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "flashcard-btn";
      btn.setAttribute("aria-pressed", "false");

      const top = document.createElement("span");
      top.className = "flashcard-meta";

      const body = document.createElement("span");
      body.className = "flashcard-text";

      setFlipped(btn, top, body, item, idx, false);

      btn.addEventListener("click", () => {
        const next = btn.getAttribute("aria-pressed") !== "true";
        setFlipped(btn, top, body, item, idx, next);
      });

      btn.append(top, body);
      fcGrid.appendChild(btn);
      cardBtns.push({ btn, top, body, item, idx });
    });

    let allRevealed = false;
    flipAllBtn.addEventListener("click", () => {
      allRevealed = !allRevealed;
      flipAllBtn.textContent = allRevealed ? "Hide all answers" : "Show all answers";
      for (const entry of cardBtns) {
        setFlipped(entry.btn, entry.top, entry.body, entry.item, entry.idx, allRevealed);
      }
    });

    this.bodyEl.appendChild(fcGrid);

    // Traditional System Design & DBMS back-links
    const crossLink = document.createElement("div");
    crossLink.className = "finale-crosslink";
    const crossText = document.createElement("span");
    crossText.textContent = "Also try: ";
    const link = document.createElement("a");
    link.className = "finale-link";
    link.href = "/simulators/system-design/";
    link.textContent = "Traditional System Design";
    const sep = document.createElement("span");
    sep.textContent = " · ";
    const dbmsLink = document.createElement("a");
    dbmsLink.className = "finale-link";
    dbmsLink.href = "/simulators/dbms/";
    dbmsLink.textContent = "DBMS";
    crossLink.append(crossText, link, sep, dbmsLink);
    this.bodyEl.appendChild(crossLink);

    this.backdropEl.classList.remove("hidden");
    this.closeBtn?.focus();
  }

  close() {
    this.backdropEl?.classList.add("hidden");
    if (this._prevFocus && typeof this._prevFocus.focus === "function") {
      this._prevFocus.focus();
      this._prevFocus = null;
    }
  }
}
