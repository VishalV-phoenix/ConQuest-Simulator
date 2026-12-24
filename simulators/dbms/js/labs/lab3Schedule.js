import { LAB3_CONTENT } from "../content/lab3.js";
import { SCHEDULE_PRESETS, analyzeScheduleTrace, formatScheduleOp, parseSchedule } from "../engine/schedule.js";
import { TracePlayer } from "../player.js";
import { renderExplainPanel } from "../ui/explainPanel.js";
import { trapFocusKeydown } from "/shared/js/ui/infoDrawer.js?v=3";
import { renderDirectedGraph } from "../ui/graph.js";
import { renderPredictCard } from "../ui/predictCard.js";

function renderScheduleStrip(container, ops, highlightIndices = [], onRemove = null) {
  container.innerHTML = "";
  const strip = document.createElement("div");
  strip.className = "schedule-strip";

  if (!ops.length) {
    const empty = document.createElement("p");
    empty.className = "muted-note";
    empty.textContent = "No operations yet — add chips or select a preset.";
    container.appendChild(empty);
    return;
  }

  const hl = new Set(highlightIndices);
  ops.forEach((op, idx) => {
    const chip = document.createElement("span");
    chip.className = `sched-chip txn-badge-${op.txn.toLowerCase()}${hl.has(idx) ? " is-conflict" : ""}`;
    chip.textContent = formatScheduleOp(op);

    if (onRemove) {
      const del = document.createElement("button");
      del.type = "button";
      del.className = "sched-chip-del";
      del.setAttribute("aria-label", `Remove ${formatScheduleOp(op)}`);
      del.textContent = "×";
      del.addEventListener("click", () => onRemove(idx));
      chip.appendChild(del);
    }

    strip.appendChild(chip);
  });

  container.appendChild(strip);
}

function renderClassificationBadges(container, analysis, activeFrame) {
  container.innerHTML = "";
  const isFinal = !activeFrame || activeFrame.op === "classify";

  const grid = document.createElement("div");
  grid.className = "classify-grid";

  const items = [
    {
      label: "Conflict serializable",
      ok: analysis.conflictSerializable,
      detail: analysis.conflictSerializable
        ? `Yes (${(analysis.serialOrder || []).join(", ")})`
        : "No (cycle)"
    },
    {
      label: "Recoverable",
      ok: analysis.recoverable,
      detail: analysis.recoverable ? "Yes" : "No"
    },
    {
      label: "Cascadeless (ACA)",
      ok: analysis.cascadeless,
      detail: analysis.cascadeless ? "Yes" : "No"
    },
    {
      label: "Strict",
      ok: analysis.strict,
      detail: analysis.strict ? "Yes" : "No"
    }
  ];

  for (const item of items) {
    const pill = document.createElement("div");
    pill.className = `classify-pill ${isFinal ? (item.ok ? "is-ok" : "is-bad") : "is-pending"}`;
    pill.innerHTML = `<span class="classify-name">${item.label}</span><strong>${isFinal ? item.detail : "Step to end"}</strong>`;
    grid.appendChild(pill);
  }
  container.appendChild(grid);

  if (isFinal && analysis.recoveryReasons?.length) {
    const reason = document.createElement("p");
    reason.className = "muted-note";
    reason.style.marginTop = "8px";
    reason.textContent = analysis.recoveryReasons[0];
    container.appendChild(reason);
  }
}

export function mountLab3({ mainEl, concepts, onCompleteLab, onEnterWorkbench, onExitWorkbench }) {
  let stage = "scan"; // scan | problem | fix | understand | playground
  let scanIdx = 0;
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
    title.textContent = LAB3_CONTENT.title;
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
      btn.id = "btn-lab3-primary";
      btn.className = "btn btn-primary btn-lg";
      btn.textContent = nextLabel;
      btn.disabled = nextDisabled;
      btn.addEventListener("click", onNext);
      actions.appendChild(btn);
    };

    const cycleAnalysis = analyzeScheduleTrace("R1(A) R2(A) W1(A) W2(A)");
    const goodAnalysis = analyzeScheduleTrace("R1(A) W1(A) R2(A) W2(A) R1(B) W1(B) R2(B) W2(B)");

    if (stage === "scan") {
      const stepFrame = cycleAnalysis.frames[scanIdx];
      instruction.textContent = stepFrame.note;

      const stripCard = document.createElement("div");
      stripCard.className = "visual-card";
      stripCard.innerHTML = `<h3 class="visual-title">Schedule</h3><div class="slot"></div>`;
      renderScheduleStrip(stripCard.querySelector(".slot"), cycleAnalysis.ops, stepFrame.highlightIndices || []);
      focusWrap.appendChild(stripCard);

      const graphCard = document.createElement("div");
      graphCard.className = "visual-card";
      graphCard.innerHTML = `<h3 class="visual-title">Precedence Graph</h3><div class="slot"></div>`;
      renderDirectedGraph(graphCard.querySelector(".slot"), {
        nodes: stepFrame.nodes,
        edges: stepFrame.edges,
        cycleEdges: stepFrame.cycleEdges,
        emptyText: "No conflict edges yet."
      });
      focusWrap.appendChild(graphCard);

      addNav({
        canBack: scanIdx > 0,
        onBack: () => {
          scanIdx = Math.max(0, scanIdx - 1);
          renderGuided();
        },
        nextLabel: scanIdx === 0 ? "Find conflicts" : "Next",
        onNext: () => {
          if (scanIdx < cycleAnalysis.frames.length - 1) {
            scanIdx++;
          } else {
            stage = "problem";
          }
          renderGuided();
        }
      });
      return;
    }

    if (stage === "problem") {
      const f = cycleAnalysis.frames[cycleAnalysis.frames.length - 1];
      instruction.textContent = "T1 -> T2 and T2 -> T1 form a cycle.";

      const graphCard = document.createElement("div");
      graphCard.className = "visual-card";
      renderDirectedGraph(graphCard, { nodes: f.nodes, edges: f.edges, cycleEdges: f.cycleEdges });
      focusWrap.appendChild(graphCard);

      const backdrop = document.createElement("div");
      backdrop.className = "problem-overlay";
      const popup = document.createElement("div");
      popup.className = "problem-modal";
      popup.setAttribute("role", "dialog");
      popup.setAttribute("aria-modal", "true");
      popup.setAttribute("aria-labelledby", "cycle-problem-title");
      popup.innerHTML = `
        <div class="problem-badge">Cycle detected</div>
        <h3 id="cycle-problem-title" class="problem-title">T1 &harr; T2 in the precedence graph</h3>
        <div id="problem-predict-wrap"></div>
        <div class="problem-next-wrap" style="display:flex;gap:10px;align-items:center;">
          <button id="btn-problem-back" type="button" class="btn btn-secondary btn-sm">Back</button>
          <button id="btn-try-serializable" type="button" class="btn btn-primary btn-lg" style="flex:1;" disabled>Compare with a serializable schedule</button>
        </div>
      `;
      backdrop.appendChild(popup);
      shell.appendChild(backdrop);

      renderPredictCard({
        container: popup.querySelector("#problem-predict-wrap"),
        promptText: LAB3_CONTENT.predict.prompt,
        options: LAB3_CONTENT.predict.options,
        concepts,
        onCorrect: () => {
          const btn = popup.querySelector("#btn-try-serializable");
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
          closeProblem("scan");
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
        closeProblem("scan");
      });

      popup.querySelector("#btn-try-serializable").addEventListener("click", () => {
        closeProblem("fix", () => {
          fixIdx = 0;
        });
      });

      popup.querySelector(".option-btn, button:not([disabled])")?.focus();
      return;
    }

    if (stage === "fix") {
      const f = goodAnalysis.frames[fixIdx];
      instruction.textContent = f.note;

      const stripCard = document.createElement("div");
      stripCard.className = "visual-card";
      stripCard.innerHTML = `<h3 class="visual-title">Serializable Schedule</h3><div class="slot"></div>`;
      renderScheduleStrip(stripCard.querySelector(".slot"), goodAnalysis.ops, f.highlightIndices || []);
      focusWrap.appendChild(stripCard);

      const graphCard = document.createElement("div");
      graphCard.className = "visual-card";
      graphCard.innerHTML = `<h3 class="visual-title">Precedence Graph${fixIdx === goodAnalysis.frames.length - 1 ? ` (Order: ${(goodAnalysis.serialOrder || []).join(" -> ")})` : ""}</h3><div class="slot"></div>`;
      renderDirectedGraph(graphCard.querySelector(".slot"), {
        nodes: f.nodes,
        edges: f.edges,
        cycleEdges: f.cycleEdges || [],
        emptyText: "No conflict edges yet."
      });
      focusWrap.appendChild(graphCard);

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
          if (fixIdx < goodAnalysis.frames.length - 1) {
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
      onCompleteLab?.(3);
      instruction.textContent = "Serializability checks conflict cycles; recoverability checks abort safety separately.";

      const noteBox = document.createElement("div");
      noteBox.className = "visual-card";
      noteBox.innerHTML = `
        <h3 class="visual-title">Containment Rule</h3>
        <p class="two-line-explain"><strong>Strict &sub; Cascadeless (ACA) &sub; Recoverable.</strong> Serializability is a separate property: a schedule can be conflict serializable yet unrecoverable (for example W1(A) R2(A) C2 C1).</p>
      `;
      focusWrap.appendChild(noteBox);

      const explainWrap = document.createElement("div");
      renderExplainPanel({
        container: explainWrap,
        explain: LAB3_CONTENT.explain,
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
        nextLabel: "Open schedule detective",
        onNext: () => {
          stage = "playground";
          renderPlayground();
        }
      });
    }
  }

  function renderPlayground() {
    clearPlayer();
    let currentOps = parseSchedule(SCHEDULE_PRESETS[0].schedule);
    let analysis = analyzeScheduleTrace(currentOps);

    mainEl.innerHTML = `
      <div class="sandbox-layout">
        <div class="lab-stage">
          <div class="lab-header-bar">
            <div>
              <h2 class="lab-title">${LAB3_CONTENT.title}</h2>
              <p class="lab-subtitle">${LAB3_CONTENT.subtitle}</p>
            </div>
            <button id="btn-replay-guided" type="button" class="btn btn-secondary btn-sm">Replay guided story</button>
          </div>

          <div class="controls-strip" data-tour="lab3-builder">
            <div class="sandbox-inputs">
              <label class="field-inline">
                <span>Preset</span>
                <select id="sel-sched-preset" class="select-input">
                  ${SCHEDULE_PRESETS.map((p) => `<option value="${p.id}">${p.label}: ${p.schedule}</option>`).join("")}
                  <option value="custom">Custom schedule</option>
                </select>
              </label>
            </div>

            <div class="chip-builder" role="group" aria-label="Build custom schedule chip">
              <select id="sel-chip-txn" class="select-input" aria-label="Transaction">
                <option value="T1">T1</option>
                <option value="T2">T2</option>
                <option value="T3">T3</option>
              </select>
              <select id="sel-chip-op" class="select-input" aria-label="Operation">
                <option value="R">R</option>
                <option value="W">W</option>
                <option value="C">Commit</option>
                <option value="A">Abort</option>
              </select>
              <select id="sel-chip-item" class="select-input" aria-label="Data item">
                <option value="A">A</option>
                <option value="B">B</option>
              </select>
              <button id="btn-add-chip" type="button" class="btn btn-secondary btn-sm">+ Add</button>
              <button id="btn-clear-chips" type="button" class="btn btn-ghost btn-sm">Clear</button>
            </div>
          </div>

          <div class="player-bar">
            <div class="player-buttons" data-tour="lab3-player">
              <button id="btn-back" type="button" class="btn btn-secondary btn-sm">&#9664; Back</button>
              <button id="btn-play" type="button" class="btn btn-primary btn-sm">Play</button>
              <button id="btn-next" type="button" class="btn btn-secondary btn-sm">Next &#9654;</button>
              <button id="btn-lab-reset" type="button" class="btn btn-ghost btn-sm">Reset</button>
              <button id="btn-lab-speed" type="button" class="btn btn-secondary btn-sm">1x</button>
            </div>
            <span id="player-step-label" class="step-pill">1 / 1</span>
          </div>

          <div id="frame-banner" class="frame-banner">
            <span id="frame-op" class="op-badge">scan</span>
            <span id="frame-note" class="frame-note"></span>
          </div>

          <div class="visual-card">
            <h3 class="visual-title">Schedule Strip (click &times; on a chip to remove)</h3>
            <div id="sched-strip-wrap"></div>
          </div>

          <div class="iso-playground-grid">
            <div class="visual-card">
              <h3 class="visual-title">Precedence Graph</h3>
              <div id="graph-wrap"></div>
            </div>
            <div class="visual-card" data-tour="lab3-results">
              <h3 class="visual-title">Schedule Classification</h3>
              <div id="classify-wrap"></div>
            </div>
          </div>

          <div id="playground-explain-wrap"></div>
        </div>
      </div>
    `;

    const selPreset = mainEl.querySelector("#sel-sched-preset");
    const selTxn = mainEl.querySelector("#sel-chip-txn");
    const selOp = mainEl.querySelector("#sel-chip-op");
    const selItem = mainEl.querySelector("#sel-chip-item");
    const btnAddChip = mainEl.querySelector("#btn-add-chip");
    const btnClear = mainEl.querySelector("#btn-clear-chips");

    const btnBack = mainEl.querySelector("#btn-back");
    const btnPlay = mainEl.querySelector("#btn-play");
    const btnNext = mainEl.querySelector("#btn-next");
    const btnReset = mainEl.querySelector("#btn-lab-reset");
    const btnSpeed = mainEl.querySelector("#btn-lab-speed");
    const stepLabel = mainEl.querySelector("#player-step-label");
    const frameBanner = mainEl.querySelector("#frame-banner");
    const frameOp = mainEl.querySelector("#frame-op");
    const frameNote = mainEl.querySelector("#frame-note");
    const stripWrap = mainEl.querySelector("#sched-strip-wrap");
    const graphWrap = mainEl.querySelector("#graph-wrap");
    const classifyWrap = mainEl.querySelector("#classify-wrap");

    function updateAnalysis(jumpToEnd = false) {
      analysis = analyzeScheduleTrace(currentOps);
      const startAt = jumpToEnd ? Math.max(0, analysis.frames.length - 1) : 0;
      activePlayer.setFrames(analysis.frames, startAt);
    }

    activePlayer = new TracePlayer({
      onChange({ frame, index, total, playing, speed, canBack, canNext }) {
        btnBack.disabled = !canBack;
        btnNext.disabled = !canNext;
        btnReset.disabled = !canBack;
        btnClear.disabled = currentOps.length === 0;
        btnAddChip.disabled = currentOps.length >= 16;
        btnPlay.textContent = playing ? "Pause" : "Play";
        btnSpeed.textContent = `${speed}x`;
        stepLabel.textContent = `${index + 1} / ${total}`;

        if (!frame) return;
        frameOp.textContent = frame.op;
        frameNote.textContent = frame.note;
        frameBanner.className = `frame-banner is-${frame.status}`;

        renderScheduleStrip(stripWrap, analysis.ops, frame.highlightIndices || [], (removeIdx) => {
          selPreset.value = "custom";
          currentOps.splice(removeIdx, 1);
          updateAnalysis(false);
        });

        renderDirectedGraph(graphWrap, {
          nodes: frame.nodes.length ? frame.nodes : ["T1", "T2"],
          edges: frame.edges || [],
          cycleEdges: frame.cycleEdges || [],
          emptyText: frame.edges?.length === 0 ? "No conflict edges added yet." : ""
        });

        renderClassificationBadges(classifyWrap, analysis, frame);
        if (index === total - 1 && analysis.ops.length > 0) onCompleteLab?.(3);
      }
    });

    selOp.addEventListener("change", () => {
      const needsItem = selOp.value === "R" || selOp.value === "W";
      selItem.disabled = !needsItem;
    });

    selPreset.addEventListener("change", () => {
      const preset = SCHEDULE_PRESETS.find((p) => p.id === selPreset.value);
      if (preset) {
        currentOps = parseSchedule(preset.schedule);
        updateAnalysis(false);
      }
    });

    btnAddChip.addEventListener("click", () => {
      selPreset.value = "custom";
      const kind = selOp.value;
      const txn = selTxn.value;
      const item = kind === "R" || kind === "W" ? selItem.value : null;
      currentOps.push({ kind, txn, item });
      updateAnalysis(false);
    });

    btnClear.addEventListener("click", () => {
      selPreset.value = "custom";
      currentOps = [];
      updateAnalysis(false);
    });

    btnBack.addEventListener("click", () => activePlayer.back());
    btnNext.addEventListener("click", () => activePlayer.next());
    btnPlay.addEventListener("click", () => activePlayer.togglePlay());
    btnSpeed.addEventListener("click", () => activePlayer.toggleSpeed());
    btnReset.addEventListener("click", () => activePlayer.reset());
    mainEl.querySelector("#btn-replay-guided").addEventListener("click", () => {
      onExitWorkbench?.();
      scanIdx = 0;
      stage = "scan";
      renderGuided();
    });

    renderExplainPanel({
      container: mainEl.querySelector("#playground-explain-wrap"),
      explain: LAB3_CONTENT.explain,
      concepts,
      open: false
    });

    updateAnalysis(false);
    onEnterWorkbench?.();
  }

  renderGuided();

  return {
    destroy() {
      clearPlayer();
    }
  };
}
