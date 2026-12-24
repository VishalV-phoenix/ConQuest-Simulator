/**
 * Renders text containing {{term-id}} markers into a DocumentFragment
 * with underlined terms and clickable ⓘ buttons.
 */
export function getFocusableElements(container) {
  if (!container) return [];
  return [...container.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )].filter((el) => {
    if (el.closest("[hidden], .hidden")) return false;
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden";
  });
}

export function trapFocusKeydown(container, e) {
  if (e.key !== "Tab" || !container) return;
  const focusables = getFocusableElements(container);
  if (!focusables.length) {
    e.preventDefault();
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  if (!container.contains(active)) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
    return;
  }
  if (e.shiftKey && active === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  }
}

export function renderRichText(text, concepts = {}, { buttonChip = false } = {}) {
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
      if (buttonChip) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "term-chip";
        btn.dataset.conceptId = termId;
        btn.setAttribute("aria-label", `Learn about ${concept.term}`);
        btn.textContent = customLabel || concept.term.toLowerCase();
        frag.appendChild(btn);
      } else {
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
      }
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
  constructor(concepts = {}) {
    this.concepts = concepts;
    this.drawer = document.getElementById("info-drawer");
    this.backdrop = document.getElementById("drawer-backdrop");
    this.titleEl = document.getElementById("drawer-title");
    this.bodyEl = document.getElementById("drawer-body");
    this.closeBtn = document.getElementById("btn-close-drawer");
    this._lastFocus = null;
    this._expandedTrigger = null;
    this._glossaryQuery = "";
    this._isGlossaryOpen = false;

    this.closeBtn.addEventListener("click", () => this.close());
    this.backdrop.addEventListener("click", () => this.close());
    document.addEventListener("keydown", (e) => {
      if (this.drawer.classList.contains("hidden")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.close();
        return;
      }
      trapFocusKeydown(this.drawer, e);
    });
  }

  openConcept(conceptId) {
    const concept = this.concepts[conceptId];
    if (!concept) return;

    this._rememberFocus();
    this._isGlossaryOpen = false;
    this._glossaryQuery = "";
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
        const otherTerm = this.concepts[pair.with]?.term || pair.with;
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
        const rel = this.concepts[relId];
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
    const wasOpenGlossary = this._isGlossaryOpen && !this.drawer.classList.contains("hidden");
    if (!wasOpenGlossary) {
      this._glossaryQuery = "";
    }
    this._isGlossaryOpen = true;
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

    const searchLabel = document.createElement("label");
    searchLabel.className = "sr-only";
    searchLabel.htmlFor = "glossary-search";
    searchLabel.textContent = "Search unlocked concepts";
    this.bodyEl.appendChild(searchLabel);

    const search = document.createElement("input");
    search.id = "glossary-search";
    search.type = "search";
    search.className = "search-input";
    search.placeholder = "Search unlocked concepts...";
    search.setAttribute("aria-label", "Search unlocked concepts");
    search.value = this._glossaryQuery;
    this.bodyEl.appendChild(search);

    const listEl = document.createElement("div");
    listEl.style.display = "flex";
    listEl.style.flexDirection = "column";
    listEl.style.gap = "8px";
    this.bodyEl.appendChild(listEl);

    const renderList = (query) => {
      listEl.innerHTML = "";
      const q = query.trim().toLowerCase();
      const baseItems = unlockedIds
        .map((id, idx) => ({ id, idx, ...this.concepts[id] }))
        .filter((c) => c.term);

      const items = !q
        ? baseItems
        : baseItems
            .map((c) => {
              const termLower = c.term.toLowerCase();
              const whatLower = (c.what || "").toLowerCase();
              let rank = -1;
              if (termLower.startsWith(q)) rank = 0;
              else if (termLower.includes(q)) rank = 1;
              else if (whatLower.includes(q)) rank = 2;
              return { ...c, rank };
            })
            .filter((c) => c.rank >= 0)
            .sort((a, b) => a.rank - b.rank || a.idx - b.idx);

      if (!items.length) {
        const none = document.createElement("p");
        none.className = "stage-copy";
        none.textContent = "No matching concepts";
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

    const syncQuery = () => {
      this._glossaryQuery = search.value;
      renderList(this._glossaryQuery);
    };

    search.addEventListener("input", syncQuery);
    search.addEventListener("search", syncQuery);
    search.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") {
        e.stopPropagation();
      }
    });
    renderList(this._glossaryQuery);
    this._show();
    search.focus();
    if (this._glossaryQuery) {
      const len = search.value.length;
      search.setSelectionRange(len, len);
    }
  }

  close() {
    this._isGlossaryOpen = false;
    this._glossaryQuery = "";
    this.drawer.classList.add("hidden");
    this.backdrop.classList.add("hidden");
    if (this._expandedTrigger) {
      this._expandedTrigger.setAttribute("aria-expanded", "false");
      this._expandedTrigger = null;
    }
    const target =
      this._lastFocus && document.contains(this._lastFocus)
        ? this._lastFocus
        : document.getElementById("btn-glossary");
    if (target && typeof target.focus === "function") {
      target.focus();
    }
    this._lastFocus = null;
  }

  _rememberFocus() {
    if (this.drawer.classList.contains("hidden")) {
      this._lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const trigger = this._lastFocus?.closest?.("#btn-glossary, .term-info-btn, button.term-chip");
      if (trigger) {
        this._expandedTrigger = trigger;
        trigger.setAttribute("aria-expanded", "true");
      }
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
