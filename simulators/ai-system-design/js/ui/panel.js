import { concepts } from "../data/concepts.js?v=5";
import { PHASES } from "/shared/js/state.js?v=1";
import { renderRichText } from "/shared/js/ui/infoDrawer.js?v=3";
import { renderMiniLab } from "./labs.js?v=10";
import { renderStageWidget } from "./widgets.js";

const OPTION_LETTERS = ["A", "B", "C", "D"];

export class SidePanelUI {
  constructor(containerEl, handlers) {
    this.containerEl = containerEl;
    this.handlers = handlers;
    this.widgetContext = handlers.widgetContext || {};
    this.selectedOptionIndex = null;
    this._activeWidgetCleanup = null;
  }

  resetQuestionSelection() {
    this.selectedOptionIndex = null;
  }

  render({ stage, phase, isReviewing, hasNextImplemented, totalStages = 18 }) {
    this._totalStages = totalStages;
    if (this._activeWidgetCleanup) {
      this._activeWidgetCleanup();
      this._activeWidgetCleanup = null;
    }
    this.containerEl.innerHTML = "";

    if (isReviewing) {
      this._renderReviewMode(stage);
      return;
    }

    switch (phase) {
      case PHASES.INTRO:
        this._renderIntro(stage);
        break;
      case PHASES.RUNNING:
        this._renderRunning(stage);
        break;
      case PHASES.INCIDENT:
        this._renderIncident(stage);
        break;
      case PHASES.QUESTION:
        this._renderQuestion(stage);
        break;
      case PHASES.FIXING:
        this._renderFixing(stage);
        break;
      case PHASES.LEARN:
      case PHASES.DONE:
        this._renderLearnDone(stage, hasNextImplemented);
        break;
      default:
        this._renderIntro(stage);
    }
  }

  _createHeader(stage, subtitleText) {
    const header = document.createElement("div");

    const kicker = document.createElement("p");
    kicker.className = "stage-kicker";
    kicker.textContent = this._totalStages ? `Stage ${stage.id} of ${this._totalStages}` : `Stage ${stage.id}`;

    const heading = document.createElement("h2");
    heading.className = "stage-heading";
    heading.textContent = stage.title;

    header.appendChild(kicker);
    header.appendChild(heading);

    if (subtitleText) {
      const p = document.createElement("p");
      p.className = "stage-copy";
      p.appendChild(renderRichText(subtitleText, concepts));
      header.appendChild(p);
    }

    return header;
  }

  _renderIntro(stage) {
    this.containerEl.appendChild(this._createHeader(stage, stage.intro));

    const box = document.createElement("div");
    box.className = "info-box";
    box.textContent =
      "Start the simulation to observe normal traffic, watch what breaks under load, and design the fix.";
    this.containerEl.appendChild(box);

    const actions = document.createElement("div");
    actions.className = "panel-actions";

    const startBtn = document.createElement("button");
    startBtn.type = "button";
    startBtn.className = "btn btn-primary btn-block";
    startBtn.textContent = "Start Simulation";
    startBtn.addEventListener("click", () => this.handlers.onStart());

    actions.appendChild(startBtn);
    this.containerEl.appendChild(actions);
  }

  _renderRunning(stage) {
    this.containerEl.appendChild(this._createHeader(stage, stage.intro));

    const box = document.createElement("div");
    box.className = "info-box";
    box.textContent =
      "Normal traffic is flowing through the current architecture. Watch the meters stay green before load increases...";
    this.containerEl.appendChild(box);
  }

  _renderIncident(stage) {
    this.containerEl.appendChild(this._createHeader(stage, stage.intro));

    const alert = document.createElement("div");
    alert.className = "alert-box";
    const strong = document.createElement("strong");
    strong.textContent = stage.incident.title;
    const body = document.createElement("span");
    body.appendChild(renderRichText(stage.incident.text, concepts));
    alert.appendChild(strong);
    alert.appendChild(body);
    this.containerEl.appendChild(alert);

    const actions = document.createElement("div");
    actions.className = "panel-actions";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-primary btn-block";
    btn.textContent = "Choose a Fix";
    btn.addEventListener("click", () => this.handlers.onProceedToQuestion());

    actions.appendChild(btn);
    this.containerEl.appendChild(actions);
  }

  _renderQuestion(stage) {
    const card = document.createElement("div");
    card.className = "question-card";

    const header = this._createHeader(stage);
    const heading = header.querySelector(".stage-heading");
    if (heading) heading.tabIndex = -1;
    card.appendChild(header);

    const prompt = document.createElement("p");
    prompt.className = "question-prompt";
    prompt.appendChild(renderRichText(stage.question.prompt, concepts));
    card.appendChild(prompt);

    const optionsList = document.createElement("div");
    optionsList.className = "options-list";

    const selected =
      this.selectedOptionIndex !== null
        ? stage.question.options[this.selectedOptionIndex]
        : null;
    const isSolved = Boolean(selected && selected.correct);

    stage.question.options.forEach((opt, idx) => {
      const btn = document.createElement("div");
      btn.className = "option-btn";
      btn.setAttribute("role", "button");
      btn.tabIndex = isSolved ? -1 : 0;
      if (isSolved) {
        btn.setAttribute("aria-disabled", "true");
        btn.style.cursor = "default";
      }

      if (this.selectedOptionIndex === idx) {
        btn.classList.add(opt.correct ? "is-correct" : "is-wrong");
      }

      const letter = document.createElement("span");
      letter.className = "option-letter";
      letter.textContent = OPTION_LETTERS[idx] || String(idx + 1);

      const textSpan = document.createElement("span");
      textSpan.appendChild(renderRichText(opt.text, concepts));

      btn.appendChild(letter);
      btn.appendChild(textSpan);

      const choose = () => {
        if (isSolved) return;
        this.selectedOptionIndex = idx;
        this.handlers.onAnswer(opt, idx);
      };

      btn.addEventListener("click", (e) => {
        if (e.target.closest(".term-info-btn")) return;
        choose();
      });

      btn.addEventListener("keydown", (e) => {
        if (e.target.closest(".term-info-btn")) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          choose();
        }
      });

      optionsList.appendChild(btn);
    });

    card.appendChild(optionsList);

    if (selected) {
      const fb = document.createElement("div");
      fb.className = `feedback-box ${selected.correct ? "is-correct" : "is-wrong"}`;

      const title = document.createElement("div");
      title.className = "feedback-title";
      title.textContent = selected.correct ? "Correct architecture fix" : "Not quite — try again";

      const exp = document.createElement("div");
      exp.appendChild(renderRichText(selected.explanation, concepts));

      fb.appendChild(title);
      fb.appendChild(exp);

      if (selected.correct && selected.tradeoff) {
        const tradeoff = document.createElement("div");
        tradeoff.style.marginTop = "8px";
        const label = document.createElement("strong");
        label.textContent = "Trade-off: ";
        tradeoff.appendChild(label);
        tradeoff.appendChild(renderRichText(selected.tradeoff, concepts));
        fb.appendChild(tradeoff);
      }

      card.appendChild(fb);

      if (selected.correct) {
        const applyBtn = document.createElement("button");
        applyBtn.type = "button";
        applyBtn.className = "btn btn-primary btn-block";
        applyBtn.textContent = "Apply Fix to Architecture";
        applyBtn.addEventListener("click", () => this.handlers.onApplyFix());
        card.appendChild(applyBtn);
      }
    }

    this.containerEl.appendChild(card);
  }

  _renderFixing(stage) {
    this.containerEl.appendChild(this._createHeader(stage));

    const box = document.createElement("div");
    box.className = "info-box";
    box.appendChild(renderRichText(stage.fixSummary, concepts));
    this.containerEl.appendChild(box);
  }

  _renderLearnDone(stage, hasNextImplemented) {
    this.containerEl.appendChild(this._createHeader(stage));

    const box = document.createElement("div");
    box.className = "info-box";
    box.appendChild(renderRichText(stage.fixSummary, concepts));
    this.containerEl.appendChild(box);

    if (stage.widget) {
      const widgetEl = renderStageWidget(stage.widget, this.widgetContext);
      if (widgetEl) {
        this._activeWidgetCleanup = widgetEl._cleanup || null;
        this.containerEl.appendChild(widgetEl);
      }
    }

    this._appendConceptCards(stage.learnConcepts || stage.concepts);

    if (stage.lab) {
      const labEl = renderMiniLab(stage.lab);
      if (labEl) {
        this.containerEl.appendChild(labEl);
      }
    }

    const actions = document.createElement("div");
    actions.className = "panel-actions";

    const primaryBtn = document.createElement("button");
    primaryBtn.type = "button";
    primaryBtn.className = "btn btn-primary btn-block";
    if (hasNextImplemented) {
      primaryBtn.textContent = "Continue to Next Stage";
      primaryBtn.addEventListener("click", () => this.handlers.onContinue());
    } else if (this.handlers.onOpenFinale) {
      primaryBtn.textContent = "View Architecture Recap";
      primaryBtn.addEventListener("click", () => this.handlers.onOpenFinale());
    } else {
      primaryBtn.textContent = `Stage ${stage.id} Complete`;
      primaryBtn.disabled = true;
    }

    const replayBtn = document.createElement("button");
    replayBtn.type = "button";
    replayBtn.className = "btn btn-secondary btn-block";
    replayBtn.textContent = `Replay Stage ${stage.id}`;
    replayBtn.addEventListener("click", () => this.handlers.onReplayStage());

    actions.appendChild(primaryBtn);
    actions.appendChild(replayBtn);
    this.containerEl.appendChild(actions);
  }

  _renderReviewMode(stage) {
    this.containerEl.appendChild(this._createHeader(stage, "Review mode (read-only)"));

    const alert = document.createElement("div");
    alert.className = "alert-box";
    const strong = document.createElement("strong");
    strong.textContent = stage.incident.title;
    const body = document.createElement("span");
    body.appendChild(renderRichText(stage.incident.text, concepts));
    alert.appendChild(strong);
    alert.appendChild(body);
    this.containerEl.appendChild(alert);

    const correctOpt = stage.question.options.find((o) => o.correct);
    if (correctOpt) {
      const fb = document.createElement("div");
      fb.className = "feedback-box is-correct";
      const title = document.createElement("div");
      title.className = "feedback-title";
      title.textContent = "Solution";
      const text = document.createElement("div");
      text.appendChild(renderRichText(correctOpt.text, concepts));
      const exp = document.createElement("div");
      exp.style.marginTop = "6px";
      exp.appendChild(renderRichText(correctOpt.explanation, concepts));
      fb.appendChild(title);
      fb.appendChild(text);
      fb.appendChild(exp);
      this.containerEl.appendChild(fb);
    }

    if (stage.widget) {
      const widgetEl = renderStageWidget(stage.widget, this.widgetContext);
      if (widgetEl) {
        this._activeWidgetCleanup = widgetEl._cleanup || null;
        this.containerEl.appendChild(widgetEl);
      }
    }

    this._appendConceptCards(stage.learnConcepts || stage.concepts);

    if (stage.lab) {
      const labEl = renderMiniLab(stage.lab);
      if (labEl) {
        this.containerEl.appendChild(labEl);
      }
    }

    const actions = document.createElement("div");
    actions.className = "panel-actions";

    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "btn btn-primary btn-block";
    backBtn.textContent = "Back to Current Stage";
    backBtn.addEventListener("click", () => this.handlers.onExitReview());

    const replayBtn = document.createElement("button");
    replayBtn.type = "button";
    replayBtn.className = "btn btn-secondary btn-block";
    replayBtn.textContent = "Replay this incident";
    replayBtn.addEventListener("click", () => this.handlers.onReplayStage());

    actions.appendChild(backBtn);
    actions.appendChild(replayBtn);
    this.containerEl.appendChild(actions);
  }

  _appendConceptCards(conceptIds = []) {
    const heading = document.createElement("p");
    heading.className = "panel-title";
    heading.textContent = `Unlocked Concepts (${conceptIds.length})`;
    this.containerEl.appendChild(heading);

    const list = document.createElement("div");
    list.className = "learn-list";

    for (const id of conceptIds) {
      const c = concepts[id];
      if (!c) continue;

      const card = document.createElement("div");
      card.className = "learn-card";

      const row = document.createElement("div");
      row.className = "learn-card-header";

      const title = document.createElement("span");
      title.className = "learn-card-title";
      title.textContent = c.term;

      const infoBtn = document.createElement("button");
      infoBtn.type = "button";
      infoBtn.className = "term-info-btn";
      infoBtn.dataset.conceptId = id;
      infoBtn.setAttribute("aria-label", `Inspect ${c.term}`);
      infoBtn.textContent = "i";

      row.appendChild(title);
      row.appendChild(infoBtn);

      const text = document.createElement("p");
      text.className = "learn-card-text";
      text.textContent = c.what;

      card.appendChild(row);
      card.appendChild(text);
      list.appendChild(card);
    }

    this.containerEl.appendChild(list);
  }
}
