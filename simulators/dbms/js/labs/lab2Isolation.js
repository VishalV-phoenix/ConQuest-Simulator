import { LAB2_CONTENT } from "../content/lab2.js";
import { ISOLATION_LEVELS, ISOLATION_SCHEDULES, runIsolationTrace } from "../engine/locks.js";
import { TracePlayer } from "../player.js";
import { renderExplainPanel } from "../ui/explainPanel.js";
import { trapFocusKeydown } from "/shared/js/ui/infoDrawer.js?v=3";
import { renderDirectedGraph } from "../ui/graph.js";
import { renderLanes } from "../ui/lanes.js";
import { renderPredictCard } from "../ui/predictCard.js";

function renderLocksAndState(container, frame, scenario) {
  container.innerHTML = "";

  const stateRow = document.createElement("div");
  stateRow.className = "iso-state-row";

  if (scenario.id === "phantom-read") {
    const pill = document.createElement("div");
    pill.className = "iso-data-pill";
    pill.innerHTML = `<span class="split-label">Rows (age &gt; 20)</span><span class="split-val">${frame.rangeCount}</span>`;
    stateRow.appendChild(pill);
  } else {
    for (const [k, v] of Object.entries(frame.data || {})) {
      const pill = document.createElement("div");
      pill.className = "iso-data-pill";
      pill.innerHTML = `<span class="split-label">${k}</span><span class="split-val">${v}</span>`;
      stateRow.appendChild(pill);
    }
  }
  container.appendChild(stateRow);

  const lockList = document.createElement("div");
  lockList.className = "lock-table";
  if (!frame.locks.length) {
    const empty = document.createElement("p");
    empty.className = "muted-note";
    empty.textContent = "No active locks held.";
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

function renderMatrixSummary(container) {
  const levels = ["RU", "RC", "RR", "SER"];
  const scenarios = Object.values(ISOLATION_SCHEDULES);

  const table = document.createElement("table");
  table.className = "dbms-table matrix-table";
  table.innerHTML = `
    <thead>
      <tr>
        <th>Anomaly</th>
        <th>Read Uncomm.</th>
        <th>Read Comm.</th>
        <th>Rep. Read</th>
        <th>Serializable</th>
      </tr>
    </thead>
    <tbody></tbody>
  `;
  const tbody = table.querySelector("tbody");

  for (const s of scenarios) {
    const tr = document.createElement("tr");
    const tdName = document.createElement("td");
    tdName.className = "cell-key";
    tdName.textContent = s.label;
    tr.appendChild(tdName);

    for (const lvl of levels) {
      const res = runIsolationTrace({ scenarioId: s.id, levelId: lvl });
      const td = document.createElement("td");
      const badge = document.createElement("span");
      if (res.outcome === "happens") {
        badge.className = "matrix-pill is-bad";
        badge.textContent = "Happens";
      } else if (res.outcome === "deadlock") {
        badge.className = "matrix-pill is-warn";
        badge.textContent = "Deadlock";
      } else {
        badge.className = "matrix-pill is-ok";
        badge.textContent = "Prevented";
      }
      td.appendChild(badge);
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  container.innerHTML = "";
  container.appendChild(table);
}

export function mountLab2({ mainEl, concepts, onCompleteLab, onEnterWorkbench, onExitWorkbench }) {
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
    title.textContent = LAB2_CONTENT.title;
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
      btn.id = "btn-lab2-primary";
      btn.className = "btn btn-primary btn-lg";
      btn.textContent = nextLabel;
      btn.disabled = nextDisabled;
      btn.addEventListener("click", onNext);
      actions.appendChild(btn);
    };

    if (stage === "run") {
      const res = runIsolationTrace({ scenarioId: "lost-update", levelId: "RU" });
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
      renderLocksAndState(stateCard.querySelector(".slot"), frame, res.scenario);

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
      const res = runIsolationTrace({ scenarioId: "lost-update", levelId: "RU" });
      const lastIdx = res.frames.length - 1;
      instruction.textContent = "Both updates finished, yet only T2's +30 survived.";

      const lanesCard = document.createElement("div");
      lanesCard.className = "visual-card";
      renderLanes(lanesCard, { actors: ["T1", "T2"], frames: res.frames, currentIndex: lastIdx });
      focusWrap.appendChild(lanesCard);

      const popupBackdrop = document.createElement("div");
      popupBackdrop.className = "problem-overlay";

      const popup = document.createElement("div");
      popup.className = "problem-modal";
      popup.setAttribute("role", "dialog");
      popup.setAttribute("aria-modal", "true");
      popup.setAttribute("aria-labelledby", "lost-update-title");
      popup.innerHTML = `
        <div class="problem-badge">Lost update!</div>
        <h3 id="lost-update-title" class="problem-title">Final A = 130 (T1's +20 is gone)</h3>
        <div id="problem-predict-wrap"></div>
        <div class="problem-next-wrap" style="display:flex;gap:10px;align-items:center;">
          <button id="btn-problem-back" type="button" class="btn btn-secondary btn-sm">Back</button>
          <button id="btn-switch-rr" type="button" class="btn btn-primary btn-lg" style="flex:1;" disabled>Switch to Repeatable Read</button>
        </div>
      `;
      popupBackdrop.appendChild(popup);
      shell.appendChild(popupBackdrop);

      renderPredictCard({
        container: popup.querySelector("#problem-predict-wrap"),
        promptText: LAB2_CONTENT.predict.prompt,
        options: LAB2_CONTENT.predict.options,
        concepts,
        onCorrect: () => {
          const btn = popup.querySelector("#btn-switch-rr");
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

      popup.querySelector("#btn-switch-rr").addEventListener("click", () => {
        closeProblem("fix", () => {
          fixIdx = 0;
        });
      });

      popup.querySelector(".option-btn, button:not([disabled])")?.focus();
      return;
    }

    if (stage === "fix") {
      const res = runIsolationTrace({ scenarioId: "lost-update", levelId: "RR" });
      const frame = res.frames[fixIdx];
      instruction.textContent = frame.note;

      const grid = document.createElement("div");
      grid.className = "iso-guided-split";

      const lanesCard = document.createElement("div");
      lanesCard.className = "visual-card";
      lanesCard.innerHTML = `<h3 class="visual-title">Transaction Lanes</h3><div class="slot"></div>`;
      renderLanes(lanesCard.querySelector(".slot"), { actors: ["T1", "T2"], frames: res.frames, currentIndex: fixIdx });

      const rightCol = document.createElement("div");
      rightCol.className = "iso-guided-right";

      const stateCard = document.createElement("div");
      stateCard.className = "visual-card";
      stateCard.innerHTML = `<h3 class="visual-title">Data &amp; Locks</h3><div class="slot"></div>`;
      renderLocksAndState(stateCard.querySelector(".slot"), frame, res.scenario);

      const graphCard = document.createElement("div");
      graphCard.className = "visual-card";
      graphCard.innerHTML = `<h3 class="visual-title">Wait-For Graph</h3><div class="slot"></div>`;
      renderDirectedGraph(graphCard.querySelector(".slot"), {
        nodes: ["T1", "T2"],
        edges: frame.waitsFor,
        cycleEdges: frame.waitsFor.length >= 2 ? frame.waitsFor : [],
        emptyText: "No waiting transactions."
      });

      rightCol.appendChild(stateCard);
      rightCol.appendChild(graphCard);
      grid.appendChild(lanesCard);
      grid.appendChild(rightCol);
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
          if (fixIdx < res.frames.length - 1) {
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
      onCompleteLab?.(2);
      instruction.textContent = "Lock rules determine which anomalies each isolation level stops:";

      const matrixCard = document.createElement("div");
      matrixCard.className = "visual-card visual-card-wide";
      renderMatrixSummary(matrixCard);
      focusWrap.appendChild(matrixCard);

      const noteBox = document.createElement("div");
      noteBox.className = "teaching-note";
      noteBox.textContent = LAB2_CONTENT.teachingNote;
      focusWrap.appendChild(noteBox);

      const explainWrap = document.createElement("div");
      renderExplainPanel({
        container: explainWrap,
        explain: LAB2_CONTENT.explain,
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
        nextLabel: "Open playground",
        onNext: () => {
          stage = "playground";
          renderPlayground();
        }
      });
    }
  }

  function renderPlayground() {
    clearPlayer();
    let scenarioId = "dirty-read";
    let levelId = "RU";

    mainEl.innerHTML = `
      <div class="sandbox-layout">
        <div class="lab-stage">
          <div class="lab-header-bar">
            <div>
              <h2 class="lab-title">${LAB2_CONTENT.title}</h2>
              <p class="lab-subtitle">${LAB2_CONTENT.subtitle}</p>
            </div>
            <button id="btn-replay-guided" type="button" class="btn btn-secondary btn-sm">Replay guided story</button>
          </div>

          <div class="controls-strip">
            <div class="sandbox-inputs">
              <label class="field-inline" data-tour="lab2-anomaly">
                <span>Anomaly</span>
                <select id="sel-anomaly" class="select-input">
                  <option value="dirty-read">Dirty read</option>
                  <option value="non-repeatable-read">Non-repeatable read</option>
                  <option value="phantom-read">Phantom read</option>
                  <option value="lost-update">Lost update</option>
                </select>
              </label>
              <label class="field-inline" data-tour="lab2-level">
                <span>Isolation level</span>
                <select id="sel-level" class="select-input">
                  <option value="RU">Read Uncommitted</option>
                  <option value="RC">Read Committed</option>
                  <option value="RR">Repeatable Read</option>
                  <option value="SER">Serializable</option>
                </select>
              </label>
            </div>
            <div id="iso-outcome-pill" class="outcome-pill"></div>
          </div>

          <div class="player-bar">
            <div class="player-buttons" data-tour="lab2-player">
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
              <h3 class="visual-title">Transaction Lanes (Time flows down)</h3>
              <div id="lanes-wrap"></div>
            </div>
            <div class="iso-guided-right">
              <div class="visual-card">
                <h3 class="visual-title">Lock Rules (${levelId})</h3>
                <div id="rules-wrap"></div>
              </div>
              <div class="visual-card" data-tour="lab2-locks">
                <h3 class="visual-title">Data &amp; Active Locks</h3>
                <div id="locks-wrap"></div>
              </div>
              <div class="visual-card">
                <h3 class="visual-title">Wait-For Graph</h3>
                <div id="graph-wrap"></div>
              </div>
            </div>
          </div>

          <div class="teaching-note">${LAB2_CONTENT.teachingNote}</div>
          <div id="playground-explain-wrap"></div>
        </div>
      </div>
    `;

    const selAnomaly = mainEl.querySelector("#sel-anomaly");
    const selLevel = mainEl.querySelector("#sel-level");
    const outcomePill = mainEl.querySelector("#iso-outcome-pill");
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
    const rulesWrap = mainEl.querySelector("#rules-wrap");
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
        renderLocksAndState(locksWrap, frame, currentRes.scenario);
        renderDirectedGraph(graphWrap, {
          nodes: ["T1", "T2"],
          edges: frame.waitsFor,
          cycleEdges: frame.waitsFor.length >= 2 ? frame.waitsFor : [],
          emptyText: "No waiting transactions."
        });

        if (index === total - 1) {
          outcomePill.className = `outcome-pill is-${currentRes.outcome}`;
          outcomePill.textContent =
            currentRes.outcome === "happens"
              ? "Outcome: Anomaly happens"
              : currentRes.outcome === "deadlock"
                ? "Outcome: Deadlock, one aborts"
                : "Outcome: Prevented";
          onCompleteLab?.(2);
        } else {
          outcomePill.className = "outcome-pill hidden";
          outcomePill.textContent = "";
        }
      }
    });

    function runCurrent() {
      scenarioId = selAnomaly.value;
      levelId = selLevel.value;
      currentRes = runIsolationTrace({ scenarioId, levelId });

      const lvl = ISOLATION_LEVELS[levelId];
      rulesWrap.previousElementSibling.textContent = `Lock Rules (${lvl.label})`;
      rulesWrap.innerHTML = `
        <div class="rules-mini-grid">
          <div><span class="split-label">Read (S)</span> <strong>${lvl.readLock}</strong></div>
          <div><span class="split-label">Write (X)</span> <strong>${lvl.writeLock}</strong></div>
          <div><span class="split-label">Range</span> <strong>${lvl.rangeLock}</strong></div>
        </div>
      `;

      outcomePill.className = "outcome-pill hidden";
      outcomePill.textContent = "";

      activePlayer.setFrames(currentRes.frames, 0);
    }

    selAnomaly.addEventListener("change", runCurrent);
    selLevel.addEventListener("change", runCurrent);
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
      explain: LAB2_CONTENT.explain,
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
