import { concepts } from "../data/concepts.js?v=5";

/**
 * Renders text containing {{term-id}} markers into a DocumentFragment
 * with underlined terms and clickable ⓘ buttons.
 */
export function renderRichText(text) {
  const frag = document.createDocumentFragment();
  if (!text) return frag;

  const pattern = /\{\{([a-z0-9-]+)(?:\|([^}]+))?\}\}/gi;
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }

    const termId = match[1];
    const customLabel = match[2];
    const concept = concepts[termId];

    if (concept) {
      const container = document.createElement("span");
      container.className = "term-wrap";

      const wrap = document.createElement("span");
      wrap.className = "term-chip";
      wrap.textContent = customLabel || concept.term.toLowerCase();

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "term-info-btn";
      btn.dataset.conceptId = termId;
      btn.setAttribute("aria-label", `Learn about ${concept.term}`);
      btn.textContent = "i";

      container.appendChild(wrap);
      container.appendChild(btn);
      frag.appendChild(container);
    } else {
      frag.appendChild(document.createTextNode(customLabel || termId));
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    frag.appendChild(document.createTextNode(text.slice(lastIndex)));
  }

  return frag;
}

export class InfoDrawer {
  constructor() {
    this.drawer = document.getElementById("info-drawer");
    this.backdrop = document.getElementById("drawer-backdrop");
    this.titleEl = document.getElementById("drawer-title");
    this.bodyEl = document.getElementById("drawer-body");
    this.closeBtn = document.getElementById("btn-close-drawer");
    this._lastFocus = null;

    this.closeBtn.addEventListener("click", () => this.close());
    this.backdrop.addEventListener("click", () => this.close());
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !this.drawer.classList.contains("hidden")) {
        this.close();
      }
    });
  }

  openConcept(conceptId) {
    const concept = concepts[conceptId];
    if (!concept) return;

    this._rememberFocus();
    this.titleEl.textContent = concept.term;
    this.bodyEl.innerHTML = "";

    this._addSection("What it is", concept.what);
    this._addSection("Why it exists", concept.why);
    this._addSection("What it costs", concept.cost);

    if (concept.example) {
      this._addSection("Example", concept.example);
    }

    if (Array.isArray(concept.vs) && concept.vs.length) {
      for (const pair of concept.vs) {
        const otherTerm = concepts[pair.with]?.term || pair.with;
        this._addSection(`Vs ${otherTerm}`, pair.diff);
      }
    }

    if (concept.interview) {
      const wrap = document.createElement("div");
      const label = document.createElement("p");
      label.className = "concept-section-label";
      label.textContent = "Say it in an interview";
      const quote = document.createElement("blockquote");
      quote.className = "interview-quote";
      quote.textContent = `"${concept.interview}"`;
      wrap.appendChild(label);
      wrap.appendChild(quote);
      this.bodyEl.appendChild(wrap);
    }

    if (concept.related && concept.related.length) {
      const wrap = document.createElement("div");
      const label = document.createElement("p");
      label.className = "concept-section-label";
      label.textContent = "Related";
      const chips = document.createElement("div");
      chips.className = "related-chips";

      for (const relId of concept.related) {
        const rel = concepts[relId];
        if (!rel) continue;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "related-chip-btn";
        btn.textContent = rel.term;
        btn.addEventListener("click", () => this.openConcept(relId));
        chips.appendChild(btn);
      }

      wrap.appendChild(label);
      wrap.appendChild(chips);
      this.bodyEl.appendChild(wrap);
    }

    this._show();
  }

  openGlossary(unlockedIds = []) {
    this._rememberFocus();
    this.titleEl.textContent = "Glossary";
    this.bodyEl.innerHTML = "";

    if (!unlockedIds.length) {
      const empty = document.createElement("p");
      empty.className = "stage-copy";
      empty.textContent =
        "Complete a stage to unlock its concepts here. You can also click any ⓘ button in the text.";
      this.bodyEl.appendChild(empty);
      this._show();
      return;
    }

    const search = document.createElement("input");
    search.type = "search";
    search.className = "search-input";
    search.placeholder = "Search unlocked concepts...";
    search.setAttribute("aria-label", "Search unlocked concepts");
    this.bodyEl.appendChild(search);

    const listEl = document.createElement("div");
    listEl.style.display = "flex";
    listEl.style.flexDirection = "column";
    listEl.style.gap = "8px";
    this.bodyEl.appendChild(listEl);

    const renderList = (query) => {
      listEl.innerHTML = "";
      const q = query.trim().toLowerCase();
      const items = unlockedIds
        .map((id) => ({ id, ...concepts[id] }))
        .filter((c) => c.term)
        .filter(
          (c) =>
            !q ||
            c.term.toLowerCase().includes(q) ||
            c.what.toLowerCase().includes(q)
        );

      if (!items.length) {
        const none = document.createElement("p");
        none.className = "stage-copy";
        none.textContent = "No matching unlocked concepts.";
        listEl.appendChild(none);
        return;
      }

      for (const item of items) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "glossary-item";
        btn.innerHTML = "";

        const title = document.createElement("div");
        title.className = "glossary-item-title";
        title.textContent = item.term;

        const desc = document.createElement("div");
        desc.className = "glossary-item-desc";
        desc.textContent = item.what;

        btn.appendChild(title);
        btn.appendChild(desc);
        btn.addEventListener("click", () => this.openConcept(item.id));
        listEl.appendChild(btn);
      }
    };

    search.addEventListener("input", () => renderList(search.value));
    renderList("");
    this._show();
    search.focus();
  }

  close() {
    this.drawer.classList.add("hidden");
    this.backdrop.classList.add("hidden");
    if (this._lastFocus && typeof this._lastFocus.focus === "function") {
      this._lastFocus.focus();
    }
    this._lastFocus = null;
  }

  _rememberFocus() {
    if (this.drawer.classList.contains("hidden")) {
      this._lastFocus = document.activeElement;
    }
  }

  _show() {
    this.backdrop.classList.remove("hidden");
    this.drawer.classList.remove("hidden");
    this.closeBtn.focus();
  }

  _addSection(labelText, bodyText) {
    const wrap = document.createElement("div");
    const label = document.createElement("p");
    label.className = "concept-section-label";
    label.textContent = labelText;

    const p = document.createElement("p");
    p.className = "concept-section-text";
    p.textContent = bodyText;

    wrap.appendChild(label);
    wrap.appendChild(p);
    this.bodyEl.appendChild(wrap);
  }
}
