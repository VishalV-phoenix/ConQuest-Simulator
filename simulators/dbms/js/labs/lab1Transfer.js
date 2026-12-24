import { LAB1_CONTENT } from "../content/lab1.js";
import { runTransferTrace, TXN_STATES } from "../engine/transfer.js";
import { TracePlayer } from "../player.js";
import { renderAccountCards, renderLogList } from "../ui/dataTable.js";
import { renderExplainPanel } from "../ui/explainPanel.js";
import { trapFocusKeydown } from "/shared/js/ui/infoDrawer.js?v=3";
import { renderPredictCard } from "../ui/predictCard.js";

const STATE_BOXES = [
  { id: TXN_STATES.ACTIVE, x: 16, y: 26, w: 96, h: 40, label: "Active" },
  { id: TXN_STATES.PARTIALLY_COMMITTED, x: 158, y: 18, w: 122, h: 52, label: "Partially\ncommitted" },
  { id: TXN_STATES.COMMITTED, x: 326, y: 26, w: 108, h: 40, label: "Committed" },
  { id: TXN_STATES.FAILED, x: 168, y: 104, w: 102, h: 40, label: "Failed" },
  { id: TXN_STATES.ABORTED, x: 326, y: 104, w: 108, h: 40, label: "Aborted" }
];

function renderStateDiagram(container, activeState, highlightPath = false) {
  const ns = "http://www.w3.org/2000/svg";
  container.innerHTML = "";

  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 452 162");
  svg.setAttribute("class", "state-svg");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Transaction state diagram, current state: ${activeState}`);

  const takenError = highlightPath && (activeState === TXN_STATES.FAILED || activeState === TXN_STATES.ABORTED);

  svg.innerHTML = `
    <defs>
      <marker id="dbms-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path class="state-arrow-head" d="M 0 1 L 8 5 L 0 9 z" />
      </marker>
      <marker id="dbms-arrow-taken" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path class="state-arrow-head is-taken" d="M 0 1 L 8 5 L 0 9 z" />
      </marker>
    </defs>
    <line class="state-edge" x1="112" y1="46" x2="155" y2="46" marker-end="url(#dbms-arrow)" />
    <text class="state-edge-label" x="133" y="38" text-anchor="middle">last stmt</text>
    <line class="state-edge" x1="280" y1="46" x2="323" y2="46" marker-end="url(#dbms-arrow)" />
    <text class="state-edge-label" x="301" y="38" text-anchor="middle">commit</text>
    <path class="state-edge${takenError ? " is-taken" : ""}" d="M 64 66 L 64 124 L 165 124" fill="none" marker-end="url(#${takenError ? "dbms-arrow-taken" : "dbms-arrow"})" />
    <text class="state-edge-label${takenError ? " is-taken" : ""}" x="114" y="116" text-anchor="middle">error / crash</text>
    <line class="state-edge" x1="219" y1="70" x2="219" y2="101" marker-end="url(#dbms-arrow)" />
    <line class="state-edge${takenError ? " is-taken" : ""}" x1="270" y1="124" x2="323" y2="124" marker-end="url(#${takenError ? "dbms-arrow-taken" : "dbms-arrow"})" />
    <text class="state-edge-label${takenError ? " is-taken" : ""}" x="296" y="116" text-anchor="middle">rollback</text>
  `;

  for (const box of STATE_BOXES) {
    const g = document.createElementNS(ns, "g");
    const isActive = box.id === activeState;
    const onTakenPath = takenError && (
      box.id === TXN_STATES.ACTIVE || box.id === TXN_STATES.FAILED || box.id === TXN_STATES.ABORTED
    );
    const isError = (isActive || onTakenPath) && (box.id === TXN_STATES.FAILED || box.id === TXN_STATES.ABORTED);
    const isOk = isActive && box.id === TXN_STATES.COMMITTED;
    g.setAttribute(
      "class",
      `state-node${isActive ? " is-active" : ""}${onTakenPath ? " is-taken" : ""}${isError ? " is-error" : ""}${isOk ? " is-ok" : ""}`
    );

    const rect = document.createElementNS(ns, "rect");
    rect.setAttribute("x", String(box.x));
    rect.setAttribute("y", String(box.y));
    rect.setAttribute("width", String(box.w));
    rect.setAttribute("height", String(box.h));
    rect.setAttribute("rx", "8");
    g.appendChild(rect);

    const lines = box.label.split("\n");
    lines.forEach((lineText, idx) => {
      const t = document.createElementNS(ns, "text");
      t.setAttribute("x", String(box.x + box.w / 2));
      const baseY = box.y + box.h / 2 + (lines.length === 1 ? 4 : idx === 0 ? -3 : 11);
      t.setAttribute("y", String(baseY));
      t.setAttribute("text-anchor", "middle");
      t.textContent = lineText;
      g.appendChild(t);
    });

    svg.appendChild(g);
  }

  container.appendChild(svg);
}

export function mountLab1({ mainEl, concepts, onCompleteLab, onGoLab2, onEnterWorkbench, onExitWorkbench }) {
  let stage = "start"; // start | debit | problem | fix | understand | challenge1 | challenge2 | sandbox
  let fixAppliedUndo = false;
  let challenge1Done = false;
  let challenge2Step = 0; // 0: ready, 1: committed in memory ("success"), 2: crashed & lost
  let activePlayer = null;

  function clearPlayer() {
    if (activePlayer) {
      activePlayer.destroy();
      activePlayer = null;
    }
  }

  function renderGuided() {
    clearPlayer();
    mainEl.innerHTML = "";

    const shell = document.createElement("div");
    shell.className = "guided-stage";

    const header = document.createElement("div");
    header.className = "guided-head";
    const title = document.createElement("h2");
    title.className = "guided-title";
    title.textContent = LAB1_CONTENT.title;
    const instruction = document.createElement("p");
    instruction.className = "guided-instruction";
    header.appendChild(title);
    header.appendChild(instruction);
    shell.appendChild(header);

    const focusWrap = document.createElement("div");
    focusWrap.className = "guided-focus";
    shell.appendChild(focusWrap);

    const actions = document.createElement("div");
    actions.className = "guided-actions";
    shell.appendChild(actions);

    mainEl.appendChild(shell);

    const addNav = ({ canBack, onBack, nextLabel = "Next", nextId = "btn-lab1-primary", nextDisabled = false, onNext }) => {
      actions.innerHTML = "";
      if (canBack) {
        const backBtn = document.createElement("button");
        backBtn.type = "button";
        backBtn.className = "btn btn-secondary btn-sm";
        backBtn.textContent = "Back";
        backBtn.addEventListener("click", onBack);
        actions.appendChild(backBtn);
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = nextId;
      btn.className = "btn btn-primary btn-lg";
      btn.textContent = nextLabel;
      btn.disabled = nextDisabled;
      btn.addEventListener("click", onNext);
      actions.appendChild(btn);
    };

    if (stage === "start") {
      instruction.textContent = "Move 100 from A to B.";
      const frames = runTransferTrace({
        startA: 500, startB: 300, amount: 100,
        atomicity: false, consistencyCheck: true, flushLogAtCommit: true, crashAfter: "writeA"
      });
      renderAccountCards(focusWrap, frames[0], { showDisk: false });

      addNav({
        canBack: false,
        nextLabel: "Start transfer",
        onNext: () => {
          stage = "debit";
          renderGuided();
        }
      });
      return;
    }

    if (stage === "debit") {
      instruction.textContent = "Account A is debited by 100.";
      const frames = runTransferTrace({
        startA: 500, startB: 300, amount: 100,
        atomicity: false, consistencyCheck: true, flushLogAtCommit: true, crashAfter: "writeA"
      });
      renderAccountCards(focusWrap, frames[2], { prevFrame: frames[1], showDisk: false });

      addNav({
        canBack: true,
        onBack: () => {
          stage = "start";
          renderGuided();
        },
        nextLabel: "Next",
        onNext: () => {
          stage = "problem";
          renderGuided();
        }
      });
      return;
    }

    if (stage === "problem") {
      instruction.textContent = "Power failed before B could be credited. B is still 300.";
      const frames = runTransferTrace({
        startA: 500, startB: 300, amount: 100,
        atomicity: false, consistencyCheck: true, flushLogAtCommit: true, crashAfter: "writeA"
      });
      const last = frames[frames.length - 1];
      renderAccountCards(focusWrap, last, { showDisk: false });

      const popupBackdrop = document.createElement("div");
      popupBackdrop.className = "problem-overlay";

      const popup = document.createElement("div");
      popup.className = "problem-modal";
      popup.setAttribute("role", "dialog");
      popup.setAttribute("aria-modal", "true");
      popup.setAttribute("aria-labelledby", "power-cut-title");

      popup.innerHTML = `
        <div class="problem-badge">Power cut!</div>
        <h3 id="power-cut-title" class="problem-title">A is 400, B is still 300</h3>
        <div id="problem-predict-wrap"></div>
        <div class="problem-next-wrap" style="display:flex;gap:10px;align-items:center;">
          <button id="btn-problem-back" type="button" class="btn btn-secondary btn-sm">Back</button>
          <button id="btn-turn-atomicity" type="button" class="btn btn-primary btn-lg" style="flex:1;" disabled>Turn on atomicity</button>
        </div>
      `;

      popupBackdrop.appendChild(popup);
      shell.appendChild(popupBackdrop);

      renderPredictCard({
        container: popup.querySelector("#problem-predict-wrap"),
        promptText: "Where did the 100 go, and what should the database do?",
        options: LAB1_CONTENT.predict.options,
        concepts,
        onCorrect: () => {
          const btn = popup.querySelector("#btn-turn-atomicity");
          btn.disabled = false;
          btn.focus();
        }
      });

      const onPopupKey = (e) => {
        if (!popup.isConnected) {
          document.removeEventListener("keydown", onPopupKey);
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          closeProblem("debit");
          return;
        }
        trapFocusKeydown(popup, e);
      };
      const closeProblem = (nextStage, afterClose) => {
        document.removeEventListener("keydown", onPopupKey);
        stage = nextStage;
        afterClose?.();
        renderGuided();
      };
      document.addEventListener("keydown", onPopupKey);

      popup.querySelector("#btn-problem-back").addEventListener("click", () => {
        closeProblem("debit");
      });

      popup.querySelector("#btn-turn-atomicity").addEventListener("click", () => {
        closeProblem("fix", () => {
          fixAppliedUndo = false;
        });
      });

      popup.querySelector(".option-btn, button:not([disabled])")?.focus();
      return;
    }

    if (stage === "fix") {
      const frames = runTransferTrace({
        startA: 500, startB: 300, amount: 100,
        atomicity: true, consistencyCheck: true, flushLogAtCommit: true, crashAfter: "writeA"
      });
      const crashFrame = frames[3];
      const undoFrame = frames[4];
      const shownFrame = fixAppliedUndo ? undoFrame : crashFrame;

      instruction.textContent = fixAppliedUndo
        ? "UNDO reads the log (<T1, A, 500, 400>) and restores A back to 500."
        : "Same transfer and crash, now with Atomicity ON and the log recorded.";

      renderAccountCards(focusWrap, shownFrame, {
        prevFrame: fixAppliedUndo ? crashFrame : frames[2],
        showDisk: false
      });

      const logCard = document.createElement("div");
      logCard.className = "visual-card";
      logCard.innerHTML = `<h3 class="visual-title">Transaction Log</h3><div id="guided-log-wrap"></div>`;
      renderLogList(logCard.querySelector("#guided-log-wrap"), shownFrame.log);
      focusWrap.appendChild(logCard);

      addNav({
        canBack: true,
        onBack: () => {
          if (fixAppliedUndo) {
            fixAppliedUndo = false;
          } else {
            stage = "problem";
          }
          renderGuided();
        },
        nextLabel: !fixAppliedUndo ? "Run UNDO from log" : "Next",
        onNext: () => {
          if (!fixAppliedUndo) {
            fixAppliedUndo = true;
          } else {
            stage = "understand";
          }
          renderGuided();
        }
      });
      return;
    }

    if (stage === "understand") {
      onCompleteLab?.(1);
      instruction.textContent = "How the database handled the crash:";

      const diagCard = document.createElement("div");
      diagCard.className = "visual-card";
      diagCard.innerHTML = `<div id="understand-diagram"></div>`;
      renderStateDiagram(diagCard.querySelector("#understand-diagram"), TXN_STATES.ABORTED, true);
      focusWrap.appendChild(diagCard);

      const summary = document.createElement("p");
      summary.className = "two-line-explain";
      summary.textContent =
        "The transfer entered Active, hit a crash and moved to Failed, then rolled back via the log to Aborted so A returned to 500.";
      focusWrap.appendChild(summary);

      const explainWrap = document.createElement("div");
      renderExplainPanel({
        container: explainWrap,
        explain: LAB1_CONTENT.explain,
        concepts,
        open: false
      });
      focusWrap.appendChild(explainWrap);

      addNav({
        canBack: true,
        onBack: () => {
          fixAppliedUndo = true;
          stage = "fix";
          renderGuided();
        },
        nextLabel: "Explore more",
        onNext: () => {
          challenge1Done = false;
          stage = "challenge1";
          renderGuided();
        }
      });
      return;
    }

    if (stage === "challenge1") {
      const frames = runTransferTrace({
        startA: 500, startB: 300, amount: 600,
        atomicity: true, consistencyCheck: true, flushLogAtCommit: true, crashAfter: null
      });
      const shown = challenge1Done ? frames[frames.length - 1] : frames[0];

      instruction.textContent = challenge1Done
        ? "Rejected and rolled back: A - 600 = -100 breaks Consistency (balance >= 0), so A stays 500."
        : "Overdraw check: Try transferring 600 when A = 500 (Consistency rule: balance >= 0).";

      renderAccountCards(focusWrap, shown, { showDisk: false });

      if (challenge1Done) {
        const banner = document.createElement("div");
        banner.className = "frame-banner is-rejected";
        banner.innerHTML = `<span class="op-badge">Rejected</span><span>${frames[2].note}</span>`;
        focusWrap.appendChild(banner);
      }

      addNav({
        canBack: true,
        onBack: () => {
          if (challenge1Done) {
            challenge1Done = false;
          } else {
            stage = "understand";
          }
          renderGuided();
        },
        nextLabel: !challenge1Done ? "Run transfer 600" : "Next",
        onNext: () => {
          if (!challenge1Done) {
            challenge1Done = true;
          } else {
            challenge2Step = 0;
            stage = "challenge2";
          }
          renderGuided();
        }
      });
      return;
    }

    if (stage === "challenge2") {
      const frames = runTransferTrace({
        startA: 500, startB: 300, amount: 100,
        atomicity: true, consistencyCheck: true, flushLogAtCommit: false, crashAfter: "afterCommit"
      });
      const preCommit = frames[0];
      const unflushedSuccess = frames.find((f) => f.crashPoint === "afterCommit");
      const crashed = frames[frames.length - 1];

      const currentFrame = challenge2Step === 0 ? preCommit : challenge2Step === 1 ? unflushedSuccess : crashed;

      if (challenge2Step === 0) {
        instruction.textContent = "Crash after success: Flush log at commit is OFF. Watch Memory vs Disk.";
      } else if (challenge2Step === 1) {
        instruction.textContent = "User is told \"success\" from Memory (400 / 400), while Disk still holds 500 / 300.";
      } else {
        instruction.textContent = "Power failed after \"success\": Memory wiped, so the transfer vanished (Durability violated).";
      }

      renderAccountCards(focusWrap, currentFrame, { showDisk: true });

      addNav({
        canBack: true,
        onBack: () => {
          if (challenge2Step > 0) {
            challenge2Step--;
          } else {
            challenge1Done = true;
            stage = "challenge1";
          }
          renderGuided();
        },
        nextLabel:
          challenge2Step === 0
            ? "Run without log flush"
            : challenge2Step === 1
              ? "Simulate power loss"
              : "Open sandbox",
        onNext: () => {
          if (challenge2Step < 2) {
            challenge2Step++;
            renderGuided();
          } else {
            stage = "sandbox";
            renderSandbox();
          }
        }
      });
    }
  }

  function renderSandbox() {
    clearPlayer();
    const cfg = {
      startA: 500,
      startB: 300,
      amount: 100,
      atomicity: true,
      consistencyCheck: true,
      flushLogAtCommit: true,
      crashAfter: null
    };

    mainEl.innerHTML = `
      <div class="sandbox-layout">
        <div class="lab-stage">
          <div class="lab-header-bar">
            <div>
              <h2 class="lab-title">${LAB1_CONTENT.title} — Sandbox</h2>
              <p class="lab-subtitle">Adjust balances, toggles, or press Crash Here between steps.</p>
            </div>
            <button id="btn-replay-guided" type="button" class="btn btn-secondary btn-sm">Replay guided story</button>
          </div>

          <div class="controls-strip">
            <div class="sandbox-inputs" data-tour="lab1-inputs">
              <label class="field-inline"><span>Start A</span><input id="inp-start-a" type="number" class="num-input" min="0" max="9999" value="${cfg.startA}" /></label>
              <label class="field-inline"><span>Start B</span><input id="inp-start-b" type="number" class="num-input" min="0" max="9999" value="${cfg.startB}" /></label>
              <label class="field-inline"><span>Transfer</span><input id="inp-amount" type="number" class="num-input" min="1" max="9999" value="${cfg.amount}" /></label>
            </div>

            <div class="toggles-group" data-tour="lab1-toggles">
              <label class="toggle-chip"><input id="tog-atomicity" type="checkbox" checked /><span>Atomicity (UNDO)</span></label>
              <label class="toggle-chip"><input id="tog-consistency" type="checkbox" checked /><span>Check balance &ge; 0</span></label>
              <label class="toggle-chip"><input id="tog-flush" type="checkbox" checked /><span>Flush log at commit</span></label>
            </div>
          </div>

          <div class="player-bar">
            <div class="player-buttons" data-tour="lab1-player">
              <button id="btn-back" type="button" class="btn btn-secondary btn-sm">&#9664; Back</button>
              <button id="btn-play" type="button" class="btn btn-primary btn-sm">Play</button>
              <button id="btn-next" type="button" class="btn btn-secondary btn-sm">Next &#9654;</button>
              <button id="btn-crash-now" type="button" class="btn btn-danger btn-sm">Crash Here</button>
              <button id="btn-lab-reset" type="button" class="btn btn-ghost btn-sm">Reset</button>
              <button id="btn-lab-speed" type="button" class="btn btn-secondary btn-sm">1x</button>
            </div>
            <span id="player-step-label" class="step-pill">1 / 1</span>
          </div>

          <div id="frame-banner" class="frame-banner">
            <span id="frame-op" class="op-badge">begin(T1)</span>
            <span id="frame-note" class="frame-note"></span>
          </div>

          <div id="accounts-table-wrap"></div>

          <div class="lab1-visuals">
            <div class="visual-card">
              <h3 class="visual-title">Transaction State Diagram</h3>
              <div id="state-diagram-wrap"></div>
            </div>
            <div class="visual-card">
              <h3 class="visual-title">Write-Ahead Log</h3>
              <div id="log-list-wrap"></div>
            </div>
          </div>

          <div id="sandbox-explain-wrap"></div>

          <div class="sandbox-footer">
            <button id="btn-go-lab2" type="button" class="btn btn-primary">Next: Introduce Isolation (Lab 2)</button>
          </div>
        </div>
      </div>
    `;

    const inpStartA = mainEl.querySelector("#inp-start-a");
    const inpStartB = mainEl.querySelector("#inp-start-b");
    const inpAmount = mainEl.querySelector("#inp-amount");
    const togAtomicity = mainEl.querySelector("#tog-atomicity");
    const togConsistency = mainEl.querySelector("#tog-consistency");
    const togFlush = mainEl.querySelector("#tog-flush");

    const btnBack = mainEl.querySelector("#btn-back");
    const btnPlay = mainEl.querySelector("#btn-play");
    const btnNext = mainEl.querySelector("#btn-next");
    const btnCrashNow = mainEl.querySelector("#btn-crash-now");
    const btnReset = mainEl.querySelector("#btn-lab-reset");
    const btnSpeed = mainEl.querySelector("#btn-lab-speed");
    const stepLabel = mainEl.querySelector("#player-step-label");
    const frameBanner = mainEl.querySelector("#frame-banner");
    const frameOp = mainEl.querySelector("#frame-op");
    const frameNote = mainEl.querySelector("#frame-note");
    const accountsWrap = mainEl.querySelector("#accounts-table-wrap");
    const diagramWrap = mainEl.querySelector("#state-diagram-wrap");
    const logWrap = mainEl.querySelector("#log-list-wrap");

    let lastMeta = null;

    activePlayer = new TracePlayer({
      onChange(meta) {
        lastMeta = meta;
        const { frame, index, total, playing, speed, canBack, canNext } = meta;
        btnBack.disabled = !canBack;
        btnNext.disabled = !canNext;
        btnReset.disabled = !canBack && !cfg.crashAfter;
        btnPlay.textContent = playing ? "Pause" : "Play";
        btnSpeed.textContent = `${speed}x`;
        stepLabel.textContent = `${index + 1} / ${total}`;

        if (!frame) return;
        btnCrashNow.disabled = !frame.crashPoint;
        frameOp.textContent = `${frame.actor}: ${frame.op}`;
        frameNote.textContent = frame.note;
        frameBanner.className = `frame-banner is-${frame.status}`;

        const prevFrame = index > 0 ? activePlayer.frames[index - 1] : null;
        renderAccountCards(accountsWrap, frame, { prevFrame, showDisk: true });
        renderStateDiagram(diagramWrap, frame.txnState, false);
        renderLogList(logWrap, frame.log);
      }
    });

    function rebuildTrace(jumpToCrash = false) {
      cfg.startA = Math.max(0, Number(inpStartA.value) || 0);
      cfg.startB = Math.max(0, Number(inpStartB.value) || 0);
      cfg.amount = Number(inpAmount.value) || 0;
      cfg.atomicity = togAtomicity.checked;
      cfg.consistencyCheck = togConsistency.checked;
      cfg.flushLogAtCommit = togFlush.checked;

      const frames = runTransferTrace(cfg);
      if (jumpToCrash) {
        const crashIdx = frames.findIndex((f) => f.actor === "CRASH");
        activePlayer.setFrames(frames, crashIdx >= 0 ? crashIdx : frames.length - 1);
      } else {
        activePlayer.setFrames(frames, 0);
      }
    }

    for (const el of [inpStartA, inpStartB, inpAmount, togAtomicity, togConsistency, togFlush]) {
      el.addEventListener("change", () => {
        cfg.crashAfter = null;
        rebuildTrace(false);
      });
    }

    btnBack.addEventListener("click", () => activePlayer.back());
    btnNext.addEventListener("click", () => activePlayer.next());
    btnPlay.addEventListener("click", () => activePlayer.togglePlay());
    btnSpeed.addEventListener("click", () => activePlayer.toggleSpeed());
    btnReset.addEventListener("click", () => {
      cfg.crashAfter = null;
      rebuildTrace(false);
    });
    btnCrashNow.addEventListener("click", () => {
      const point = lastMeta?.frame?.crashPoint;
      if (!point) return;
      cfg.crashAfter = point;
      rebuildTrace(true);
    });

    mainEl.querySelector("#btn-replay-guided").addEventListener("click", () => {
      onExitWorkbench?.();
      stage = "start";
      renderGuided();
    });

    renderExplainPanel({
      container: mainEl.querySelector("#sandbox-explain-wrap"),
      explain: LAB1_CONTENT.explain,
      concepts,
      open: false
    });

    mainEl.querySelector("#btn-go-lab2").addEventListener("click", () => {
      onCompleteLab?.(1);
      onGoLab2?.(mainEl.querySelector("#btn-go-lab2"));
    });

    rebuildTrace(false);
    onEnterWorkbench?.();
  }

  renderGuided();

  return {
    destroy() {
      clearPlayer();
    }
  };
}
