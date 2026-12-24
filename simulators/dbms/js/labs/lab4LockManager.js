import { LAB4_CONTENT } from "../content/lab4.js";
import { DEADLOCK_POLICIES, LOCK_MANAGER_SCENARIOS, TWO_PL_MODES, runLockManagerTrace } from "../engine/locks.js";
import { TracePlayer } from "../player.js";
import { renderExplainPanel } from "../ui/explainPanel.js";
import { trapFocusKeydown } from "/shared/js/ui/infoDrawer.js?v=3";
import { renderDirectedGraph } from "../ui/graph.js";
import { renderLanes } from "../ui/lanes.js";
import { renderPredictCard } from "../ui/predictCard.js";

function renderLockStatus(container, frame, showTimestamps = false) {
  container.innerHTML = "";

  const dataRow = document.createElement("div");
  dataRow.className = "iso-state-row";
  for (const [k, v] of Object.entries(frame.data || {})) {
    const pill = document.createElement("div");
    pill.className = "iso-data-pill";
    pill.innerHTML = `<span class="split-label">${k}</span><span class="split-val">${v}</span>`;
    dataRow.appendChild(pill);
  }
  if (frame.reads?.T2 && Object.keys(frame.reads.T2).length === 2) {
    const sum = (frame.reads.T2.A ?? 0) + (frame.reads.T2.B ?? 0);
    const pill = document.createElement("div");
    pill.className = `iso-data-pill ${sum === 200 ? "is-ok" : "is-bad"}`;
    pill.innerHTML = `<span class="split-label">T2 Total</span><span class="split-val">${sum}</span>`;
    dataRow.appendChild(pill);
  }
  container.appendChild(dataRow);

  if (showTimestamps && frame.timestamps) {
    const tsRow = document.createElement("div");
    tsRow.className = "ts-strip";
    tsRow.textContent = `Timestamps (smaller = older): T1 = ${frame.timestamps.T1}, T2 = ${frame.timestamps.T2}`;
    container.appendChild(tsRow);
  }

  const lockList = document.createElement("div");
  lockList.className = "lock-table";
  if (!frame.locks.length) {
    const empty = document.createElement("p");
    empty.className = "muted-note";
    empty.textContent = "No locks held.";
    lockList.appendChild(empty);
  } else {
    for (const l of frame.locks) {
      const chip = document.createElement("span");
      chip.className = `lock-chip txn-badge-${l.owner.toLowerCase()}`;
      chip.textContent = `${l.owner}: ${l.mode}(${l.item})`;
      lockList.appendChild(chip);
    }
  }
  container.appendChild(lockList);
}

export function mountLab4({ mainEl, concepts, onCompleteLab, onDeadlockSelected, onEnterWorkbench, onExitWorkbench }) {
  let stage = "run"; // run | problem | fix | understand | playground
  let runIdx = 0;
  let fixIdx = 0;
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
    title.textContent = LAB4_CONTENT.title;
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

    const addNav = ({ canBack, onBack, nextLabel = "Next", nextDisabled = false, onNext }) => {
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
      btn.id = "btn-lab4-primary";
      btn.className = "btn btn-primary btn-lg";
      btn.textContent = nextLabel;
      btn.disabled = nextDisabled;
      btn.addEventListener("click", onNext);
      actions.appendChild(btn);
    };

    if (stage === "run") {
      const res = runLockManagerTrace({ scenarioId: "why-two-phases", twoPlMode: "NO_2PL", validTwoPlOrder: false });
      const frame = res.frames[runIdx];
      instruction.textContent = frame.note;

      const grid = document.createElement("div");
      grid.className = "iso-guided-split";

      const lanesCard = document.createElement("div");
      lanesCard.className = "visual-card";
      lanesCard.innerHTML = `<h3 class="visual-title">Transaction Lanes</h3><div class="slot"></div>`;
      renderLanes(lanesCard.querySelector(".slot"), { actors: ["T1", "T2"], frames: res.frames, currentIndex: runIdx });

      const stateCard = document.createElement("div");
      stateCard.className = "visual-card";
      stateCard.innerHTML = `<h3 class="visual-title">Data &amp; Locks</h3><div class="slot"></div>`;
      renderLockStatus(stateCard.querySelector(".slot"), frame);

      grid.append(lanesCard, stateCard);
      focusWrap.appendChild(grid);

      addNav({
        canBack: runIdx > 0,
        onBack: () => {
          runIdx = Math.max(0, runIdx - 1);
          renderGuided();
        },
        nextLabel: runIdx === 0 ? "Start run" : "Next",
        onNext: () => {
          if (runIdx < res.frames.length - 1) {
            runIdx++;
          } else {
            stage = "problem";
          }
          renderGuided();
        }
      });
      return;
    }

    if (stage === "problem") {
      const res = runLockManagerTrace({ scenarioId: "why-two-phases", twoPlMode: "NO_2PL", validTwoPlOrder: false });
      instruction.textContent = "T2 saw a total of 150 instead of 200.";

      const stateCard = document.createElement("div");
      stateCard.className = "visual-card";
      renderLockStatus(stateCard, res.frames[res.frames.length - 1]);
      focusWrap.appendChild(stateCard);

      const backdrop = document.createElement("div");
      backdrop.className = "problem-overlay";
      const popup = document.createElement("div");
      popup.className = "problem-modal";
      popup.setAttribute("role", "dialog");
      popup.setAttribute("aria-modal", "true");
      popup.setAttribute("aria-labelledby", "twopl-problem-title");
      popup.innerHTML = `
        <div class="problem-badge">Broken total: 150</div>
        <h3 id="twopl-problem-title" class="problem-title">50 disappeared mid-transfer</h3>
        <div id="problem-predict-wrap"></div>
        <div class="problem-next-wrap" style="display:flex;gap:10px;align-items:center;">
          <button id="btn-problem-back" type="button" class="btn btn-secondary btn-sm">Back</button>
          <button id="btn-enable-2pl" type="button" class="btn btn-primary btn-lg" style="flex:1;" disabled>Enable Two-Phase Locking</button>
        </div>
      `;
      backdrop.appendChild(popup);
      shell.appendChild(backdrop);

      renderPredictCard({
        container: popup.querySelector("#problem-predict-wrap"),
        promptText: LAB4_CONTENT.predict.prompt,
        options: LAB4_CONTENT.predict.options,
        concepts,
        onCorrect: () => {
          const btn = popup.querySelector("#btn-enable-2pl");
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
          closeProblem("run");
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
        closeProblem("run");
      });

      popup.querySelector("#btn-enable-2pl").addEventListener("click", () => {
        closeProblem("fix", () => {
          fixIdx = 0;
        });
      });

      popup.querySelector(".option-btn, button:not([disabled])")?.focus();
      return;
    }

    if (stage === "fix") {
      const rejectedRes = runLockManagerTrace({ scenarioId: "why-two-phases", twoPlMode: "BASIC_2PL", validTwoPlOrder: false });
      const fixedRes = runLockManagerTrace({ scenarioId: "why-two-phases", twoPlMode: "BASIC_2PL", validTwoPlOrder: true });
      const frame = fixedRes.frames[fixIdx];

      instruction.textContent = frame.note;

      if (fixIdx === 0) {
        const rejectedBanner = document.createElement("div");
        rejectedBanner.className = "frame-banner is-rejected";
        rejectedBanner.innerHTML = `<span class="op-badge">Early unlock blocked</span><span>${rejectedRes.rejectedReason}</span>`;
        focusWrap.appendChild(rejectedBanner);
      }

      const grid = document.createElement("div");
      grid.className = "iso-guided-split";

      const lanesCard = document.createElement("div");
      lanesCard.className = "visual-card";
      lanesCard.innerHTML = `<h3 class="visual-title">Valid 2PL Lanes</h3><div class="slot"></div>`;
      renderLanes(lanesCard.querySelector(".slot"), { actors: ["T1", "T2"], frames: fixedRes.frames, currentIndex: fixIdx });

      const stateCard = document.createElement("div");
      stateCard.className = "visual-card";
      stateCard.innerHTML = `<h3 class="visual-title">Data &amp; Locks</h3><div class="slot"></div>`;
      renderLockStatus(stateCard.querySelector(".slot"), frame);

      grid.append(lanesCard, stateCard);
      focusWrap.appendChild(grid);

      addNav({
        canBack: true,
        onBack: () => {
          if (fixIdx > 0) {
            fixIdx--;
          } else {
            stage = "problem";
          }
          renderGuided();
        },
        nextLabel: "Next",
        onNext: () => {
          if (fixIdx < fixedRes.frames.length - 1) {
            fixIdx++;
          } else {
            stage = "understand";
          }
          renderGuided();
        }
      });
      return;
    }

    if (stage === "understand") {
      onCompleteLab?.(4);
      instruction.textContent = "Basic 2PL guarantees serializability; Strict 2PL prevents cascading aborts; Deadlocks still need detection or prevention.";

      const cardsRow = document.createElement("div");
      cardsRow.className = "quick-cards-grid";
      for (const qc of LAB4_CONTENT.quickCards) {
        const c = document.createElement("div");
        c.className = "visual-card";
        c.innerHTML = `<h3 class="visual-title">${qc.title}</h3><p class="explain-part-text">${qc.text}</p>`;
        cardsRow.appendChild(c);
      }
      focusWrap.appendChild(cardsRow);

      const explainWrap = document.createElement("div");
      renderExplainPanel({
        container: explainWrap,
        explain: LAB4_CONTENT.explain,
        concepts,
        open: false
      });
      focusWrap.appendChild(explainWrap);

      addNav({
        canBack: true,
        onBack: () => {
          stage = "fix";
          renderGuided();
        },
        nextLabel: "Open lock manager",
        onNext: () => {
          stage = "playground";
          renderPlayground();
        }
      });
    }
  }

  function renderPlayground() {
    clearPlayer();

    mainEl.innerHTML = `
      <div class="sandbox-layout">
        <div class="lab-stage">
          <div class="lab-header-bar">
            <div>
              <h2 class="lab-title">${LAB4_CONTENT.title}</h2>
              <p class="lab-subtitle">${LAB4_CONTENT.subtitle}</p>
            </div>
            <button id="btn-replay-guided" type="button" class="btn btn-secondary btn-sm">Replay guided story</button>
          </div>

          <div class="controls-strip">
            <div class="sandbox-inputs">
              <label class="field-inline" data-tour="lab4-scenario">
                <span>Scenario</span>
                <select id="sel-lm-scenario" class="select-input">
                  <option value="why-two-phases">Why two phases?</option>
                  <option value="cascading-abort">Unlock before abort</option>
                  <option value="deadlock">Deadlock: X1(A) X2(B) X1(B) X2(A)</option>
                </select>
              </label>

              <label class="field-inline" data-tour="lab4-mode">
                <span>2PL Mode</span>
                <select id="sel-lm-mode" class="select-input">
                  <option value="NO_2PL">No 2PL</option>
                  <option value="BASIC_2PL">Basic 2PL</option>
                  <option value="STRICT_2PL" selected>Strict 2PL</option>
                  <option value="RIGOROUS_2PL">Rigorous 2PL</option>
                </select>
              </label>

              <label id="dl-policy-wrap" class="field-inline" data-tour="lab4-deadlock">
                <span>Deadlock</span>
                <select id="sel-dl-policy" class="select-input">
                  <option value="DETECTION">Detection (abort youngest)</option>
                  <option value="WAIT_DIE">Wait-die</option>
                  <option value="WOUND_WAIT">Wound-wait</option>
                </select>
              </label>

              <label id="valid-order-wrap" class="toggle-chip" data-tour="lab4-order">
                <input id="tog-valid-order" type="checkbox" />
                <span>Lock B before unlocking A</span>
              </label>
            </div>
            <div id="lm-policy-badge" class="outcome-pill is-warn hidden"></div>
          </div>

          <div class="player-bar">
            <div class="player-buttons" data-tour="lab4-player">
              <button id="btn-back" type="button" class="btn btn-secondary btn-sm">&#9664; Back</button>
              <button id="btn-play" type="button" class="btn btn-primary btn-sm">Play</button>
              <button id="btn-next" type="button" class="btn btn-secondary btn-sm">Next &#9654;</button>
              <button id="btn-lab-reset" type="button" class="btn btn-ghost btn-sm">Reset</button>
              <button id="btn-lab-speed" type="button" class="btn btn-secondary btn-sm">1x</button>
            </div>
            <span id="player-step-label" class="step-pill">1 / 1</span>
          </div>

          <div id="frame-banner" class="frame-banner">
            <span id="frame-op" class="op-badge">init</span>
            <span id="frame-note" class="frame-note"></span>
          </div>

          <div class="iso-playground-grid">
            <div class="visual-card">
              <h3 class="visual-title">Transaction Lanes</h3>
              <div id="lanes-wrap"></div>
            </div>
            <div class="iso-guided-right">
              <div class="visual-card">
                <h3 class="visual-title">Lock Table &amp; State</h3>
                <div id="locks-wrap"></div>
              </div>
              <div class="visual-card">
                <h3 class="visual-title">Wait-For Graph</h3>
                <div id="graph-wrap"></div>
              </div>
            </div>
          </div>

          <div id="playground-explain-wrap"></div>
        </div>
      </div>
    `;

    const selScenario = mainEl.querySelector("#sel-lm-scenario");
    const selMode = mainEl.querySelector("#sel-lm-mode");
    const selDl = mainEl.querySelector("#sel-dl-policy");
    const dlPolicyWrap = mainEl.querySelector("#dl-policy-wrap");
    const validOrderWrap = mainEl.querySelector("#valid-order-wrap");
    const togValidOrder = mainEl.querySelector("#tog-valid-order");
    const policyBadge = mainEl.querySelector("#lm-policy-badge");

    const btnBack = mainEl.querySelector("#btn-back");
    const btnPlay = mainEl.querySelector("#btn-play");
    const btnNext = mainEl.querySelector("#btn-next");
    const btnReset = mainEl.querySelector("#btn-lab-reset");
    const btnSpeed = mainEl.querySelector("#btn-lab-speed");
    const stepLabel = mainEl.querySelector("#player-step-label");
    const frameBanner = mainEl.querySelector("#frame-banner");
    const frameOp = mainEl.querySelector("#frame-op");
    const frameNote = mainEl.querySelector("#frame-note");
    const lanesWrap = mainEl.querySelector("#lanes-wrap");
    const locksWrap = mainEl.querySelector("#locks-wrap");
    const graphWrap = mainEl.querySelector("#graph-wrap");

    let currentRes = null;

    activePlayer = new TracePlayer({
      onChange({ frame, index, total, playing, speed, canBack, canNext }) {
        btnBack.disabled = !canBack;
        btnNext.disabled = !canNext;
        btnReset.disabled = !canBack;
        btnPlay.textContent = playing ? "Pause" : "Play";
        btnSpeed.textContent = `${speed}x`;
        stepLabel.textContent = `${index + 1} / ${total}`;

        if (!frame || !currentRes) return;
        frameOp.textContent = `${frame.actor}: ${frame.op}`;
        frameNote.textContent = frame.note;
        frameBanner.className = `frame-banner is-${frame.status}`;

        renderLanes(lanesWrap, { actors: ["T1", "T2"], frames: currentRes.frames, currentIndex: index });
        renderLockStatus(locksWrap, frame, selScenario.value === "deadlock");
        renderDirectedGraph(graphWrap, {
          nodes: ["T1", "T2"],
          edges: frame.waitsFor,
          cycleEdges: frame.waitsFor.length >= 2 ? frame.waitsFor : [],
          emptyText: "No wait-for edges."
        });

        if (frame.status === "rejected") {
          policyBadge.textContent = "2PL Rejected Request";
          policyBadge.className = "outcome-pill is-happens";
          policyBadge.classList.remove("hidden");
        } else if (currentRes.victimPolicyNote && selScenario.value === "deadlock") {
          policyBadge.textContent = currentRes.victimPolicyNote;
          policyBadge.className = "outcome-pill is-warn";
          policyBadge.classList.remove("hidden");
        } else {
          policyBadge.classList.add("hidden");
        }

        if (index === total - 1) onCompleteLab?.(4);
      }
    });

    function runCurrent() {
      const scenarioId = selScenario.value;
      const twoPlMode = selMode.value;
      const deadlockPolicy = selDl.value;
      dlPolicyWrap.classList.toggle("hidden", scenarioId !== "deadlock");
      validOrderWrap.classList.toggle("hidden", scenarioId !== "why-two-phases");

      currentRes = runLockManagerTrace({
        scenarioId,
        twoPlMode,
        deadlockPolicy,
        validTwoPlOrder: togValidOrder.checked
      });

      if (currentRes.victimPolicyNote && scenarioId === "deadlock") {
        policyBadge.textContent = currentRes.victimPolicyNote;
        policyBadge.className = "outcome-pill is-warn";
        policyBadge.classList.remove("hidden");
      } else {
        policyBadge.classList.add("hidden");
      }

      activePlayer.setFrames(currentRes.frames, 0);
    }

    for (const el of [selScenario, selMode, selDl, togValidOrder]) {
      el.addEventListener("change", () => {
        runCurrent();
        if (el === selScenario && selScenario.value === "deadlock") {
          onDeadlockSelected?.();
        }
      });
    }
    btnBack.addEventListener("click", () => activePlayer.back());
    btnNext.addEventListener("click", () => activePlayer.next());
    btnPlay.addEventListener("click", () => activePlayer.togglePlay());
    btnSpeed.addEventListener("click", () => activePlayer.toggleSpeed());
    btnReset.addEventListener("click", () => activePlayer.reset());
    mainEl.querySelector("#btn-replay-guided").addEventListener("click", () => {
      onExitWorkbench?.();
      runIdx = 0;
      stage = "run";
      renderGuided();
    });

    renderExplainPanel({
      container: mainEl.querySelector("#playground-explain-wrap"),
      explain: LAB4_CONTENT.explain,
      concepts,
      open: false
    });

    runCurrent();
    onEnterWorkbench?.();
  }

  renderGuided();

  return {
    destroy() {
      clearPlayer();
    }
  };
}
