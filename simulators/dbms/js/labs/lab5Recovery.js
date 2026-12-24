import { LAB5_CONTENT } from "../content/lab5.js";
import { runRecoveryTrace } from "../engine/recovery.js";
import { TracePlayer } from "../player.js";
import { renderExplainPanel } from "../ui/explainPanel.js";
import { trapFocusKeydown } from "/shared/js/ui/infoDrawer.js?v=3";
import { renderPredictCard } from "../ui/predictCard.js";

function openAriesModal(openerEl) {
  const backdrop = document.createElement("div");
  backdrop.className = "problem-overlay";

  const modal = document.createElement("div");
  modal.className = "problem-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "aries-modal-title");
  modal.innerHTML = `
    <div class="problem-badge">Recovery note</div>
    <h3 id="aries-modal-title" class="problem-title">${LAB5_CONTENT.ariesCard.title}</h3>
    <p class="explain-text">${LAB5_CONTENT.ariesCard.body}</p>
    <div class="problem-next-wrap">
      <button type="button" class="btn btn-primary btn-block" id="btn-close-aries">Close</button>
    </div>
  `;
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  const closeBtn = modal.querySelector("#btn-close-aries");
  const close = () => {
    document.removeEventListener("keydown", onKey);
    backdrop.remove();
    openerEl?.focus();
  };
  const onKey = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    trapFocusKeydown(modal, e);
  };
  document.addEventListener("keydown", onKey);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });
  closeBtn.addEventListener("click", close);
  closeBtn.focus();
}

function renderFourPanels(container, frame) {
  container.innerHTML = "";
  const grid = document.createElement("div");
  grid.className = "recovery-grid";

  // 1. Buffer Pool (Memory)
  const bufCard = document.createElement("div");
  bufCard.className = `rec-panel ${frame.crashed ? "is-wiped is-wiped-compact" : "is-memory"}`;
  bufCard.innerHTML = `<div class="rec-panel-head"><span>Buffer Pool (Memory)</span><span class="rec-tag">${frame.crashed ? "WIPED" : "RAM"}</span></div>`;
  const bufBody = document.createElement("div");
  bufBody.className = "rec-pages-row";
  if (frame.crashed) {
    bufBody.innerHTML = `<p class="muted-note wiped-msg">Cleared by crash.</p>`;
  } else {
    for (const [item, page] of Object.entries(frame.bufferPool)) {
      const card = document.createElement("div");
      card.className = `rec-page ${page.dirty ? "is-dirty" : "is-clean"}`;
      card.innerHTML = `<span class="rec-page-name">Page ${item}</span><strong class="rec-page-val">${page.value}</strong><span class="rec-page-state">${page.dirty ? "Dirty" : "Clean"}</span>`;
      bufBody.appendChild(card);
    }
  }
  bufCard.appendChild(bufBody);

  // 2. Log Buffer (Memory)
  const logBufCard = document.createElement("div");
  logBufCard.className = `rec-panel ${frame.crashed ? "is-wiped is-wiped-compact" : "is-memory"}`;
  logBufCard.innerHTML = `<div class="rec-panel-head"><span>Log Buffer (Memory)</span><span class="rec-tag">${frame.crashed ? "WIPED" : `${frame.logBuffer.length} rec`}</span></div>`;
  if (frame.crashed) {
    const p = document.createElement("p");
    p.className = "muted-note wiped-msg";
    p.textContent = "Unflushed log lost.";
    logBufCard.appendChild(p);
  } else {
    const logBufList = document.createElement("ul");
    logBufList.className = "rec-log-list";
    if (frame.logBuffer.length === 0) {
      logBufList.innerHTML = `<li class="muted-note">Empty (all records flushed).</li>`;
    } else {
      for (const rec of frame.logBuffer) {
        const li = document.createElement("li");
        li.className = "rec-log-item";
        li.textContent = `#${rec.lsn} ${rec.text}`;
        logBufList.appendChild(li);
      }
    }
    logBufCard.appendChild(logBufList);
  }

  // 3. Data Pages (Disk)
  const diskCard = document.createElement("div");
  diskCard.className = "rec-panel is-disk";
  diskCard.innerHTML = `<div class="rec-panel-head"><span>Data Pages (Disk)</span><span class="rec-tag">Stable</span></div>`;
  const diskBody = document.createElement("div");
  diskBody.className = "rec-pages-row";
  for (const [item, val] of Object.entries(frame.diskPages)) {
    const card = document.createElement("div");
    card.className = "rec-page is-disk-page";
    card.innerHTML = `<span class="rec-page-name">Page ${item}</span><strong class="rec-page-val">${val}</strong><span class="rec-page-state">On disk</span>`;
    diskBody.appendChild(card);
  }
  diskCard.appendChild(diskBody);

  // 4. Log (Disk)
  const diskLogCard = document.createElement("div");
  diskLogCard.className = "rec-panel is-disk";
  diskLogCard.innerHTML = `<div class="rec-panel-head"><span>Log (Disk)</span><span class="rec-tag">${frame.diskLog.length} rec</span></div>`;
  const diskLogList = document.createElement("ul");
  diskLogList.className = "rec-log-list";
  let activeLi = null;
  if (frame.diskLog.length === 0) {
    diskLogList.innerHTML = `<li class="muted-note">Disk log is empty.</li>`;
  } else {
    frame.diskLog.forEach((rec, idx) => {
      const li = document.createElement("li");
      const active = frame.activeLogIndex === idx;
      li.className = `rec-log-item${active ? ` is-active phase-${frame.phase}` : ""}`;
      li.textContent = `#${rec.lsn} ${rec.text}`;
      if (active) activeLi = li;
      diskLogList.appendChild(li);
    });
  }
  diskLogCard.appendChild(diskLogList);

  grid.append(bufCard, logBufCard, diskCard, diskLogCard);
  container.appendChild(grid);

  if (activeLi) {
    requestAnimationFrame(() => {
      activeLi.scrollIntoView({ block: "nearest" });
    });
  }
}

export function mountLab5({ mainEl, concepts, onCompleteLab, onEnterWorkbench, onExitWorkbench }) {
  let stage = "wal_off"; // wal_off | problem | wal_on | understand | playground
  let walOffIdx = 0;
  let walOnIdx = 0;
  let problemSolved = false;
  let activePlayer = null;

  const walOffFrames = runRecoveryTrace({
    initialDisk: { A: 100, B: 200 },
    wal: false,
    actions: [
      { type: "write", txn: "T2", item: "B", value: 250 },
      { type: "flushPage", item: "B" },
      { type: "crash" },
      { type: "recover" }
    ]
  });

  const walOnFrames = runRecoveryTrace({
    initialDisk: { A: 100, B: 200 },
    wal: true,
    actions: [
      { type: "write", txn: "T1", item: "A", value: 150 },
      { type: "commit", txn: "T1" },
      { type: "write", txn: "T2", item: "B", value: 250 },
      { type: "flushPage", item: "B" },
      { type: "crash" },
      { type: "recover" }
    ]
  });

  const stopPlayer = () => {
    if (activePlayer) {
      activePlayer.destroy();
      activePlayer = null;
    }
  };

  function render() {
    stopPlayer();
    mainEl.innerHTML = "";

    if (stage === "playground") {
      renderPlayground();
      return;
    }

    const wrap = document.createElement("div");
    wrap.className = "guided-stage";

    const head = document.createElement("div");
    head.className = "guided-head";
    const h2 = document.createElement("h2");
    h2.className = "guided-title";
    const sub = document.createElement("p");
    sub.className = "guided-instruction";
    head.append(h2, sub);

    const visual = document.createElement("div");
    visual.className = "guided-visual rec-guided-visual";
    const actionArea = document.createElement("div");
    actionArea.className = "guided-actions";

    const addNav = ({ canBack, onBack, nextLabel = "Next", nextDisabled = false, onNext }) => {
      actionArea.innerHTML = "";
      if (canBack) {
        const backBtn = document.createElement("button");
        backBtn.type = "button";
        backBtn.className = "btn btn-secondary btn-sm";
        backBtn.textContent = "Back";
        backBtn.addEventListener("click", onBack);
        actionArea.appendChild(backBtn);
      }
      const nextBtn = document.createElement("button");
      nextBtn.type = "button";
      nextBtn.className = "btn btn-primary btn-lg";
      nextBtn.textContent = nextLabel;
      nextBtn.disabled = nextDisabled;
      nextBtn.addEventListener("click", onNext);
      actionArea.appendChild(nextBtn);
    };

    if (stage === "wal_off") {
      const frame = walOffFrames[walOffIdx];
      h2.textContent = LAB5_CONTENT.title;
      sub.textContent = frame.note;

      const panels = document.createElement("div");
      renderFourPanels(panels, frame);
      visual.appendChild(panels);

      addNav({
        canBack: walOffIdx > 0,
        onBack: () => {
          walOffIdx = Math.max(0, walOffIdx - 1);
          render();
        },
        nextLabel: walOffIdx === 0 ? "Start (WAL off)" : "Next",
        onNext: () => {
          if (walOffIdx < walOffFrames.length - 1) {
            walOffIdx++;
          } else {
            problemSolved = false;
            stage = "problem";
          }
          render();
        }
      });
    } else if (stage === "problem") {
      h2.textContent = "Why did B stay 250?";
      sub.textContent = "Choose the right answer to turn on Write-Ahead Logging.";

      const cardBox = document.createElement("div");
      cardBox.className = "guided-predict";
      renderPredictCard({
        container: cardBox,
        promptText: LAB5_CONTENT.predict.prompt,
        options: LAB5_CONTENT.predict.options,
        concepts,
        onCorrect: () => {
          onCompleteLab(5);
          problemSolved = true;
          const nextBtn = actionArea.querySelector(".btn-primary");
          if (nextBtn) {
            nextBtn.disabled = false;
            nextBtn.focus();
          }
        }
      });
      visual.appendChild(cardBox);

      addNav({
        canBack: true,
        onBack: () => {
          stage = "wal_off";
          render();
        },
        nextLabel: "Next",
        nextDisabled: !problemSolved,
        onNext: () => {
          walOnIdx = 0;
          stage = "wal_on";
          render();
        }
      });
    } else if (stage === "wal_on") {
      const frame = walOnFrames[walOnIdx];
      h2.textContent = "With WAL ON: UNDO then REDO";
      sub.textContent = frame.note;

      const panels = document.createElement("div");
      renderFourPanels(panels, frame);
      visual.appendChild(panels);

      addNav({
        canBack: true,
        onBack: () => {
          if (walOnIdx > 0) {
            walOnIdx--;
            render();
          } else {
            stage = "problem";
            render();
          }
        },
        nextLabel: "Next",
        onNext: () => {
          if (walOnIdx < walOnFrames.length - 1) {
            walOnIdx++;
          } else {
            stage = "understand";
          }
          render();
        }
      });
    } else if (stage === "understand") {
      h2.textContent = "Steal, No-Force, and WAL";
      sub.textContent = "Atomicity comes from UNDO; durability comes from REDO; WAL ensures the log hits disk first.";

      const cards = document.createElement("div");
      cards.className = "quick-cards-grid";
      cards.innerHTML = `
        <div class="explain-item">
          <div class="explain-label">Steal -> UNDO</div>
          <p class="explain-text">Dirty pages can hit disk early. WAL writes old values to disk first so UNDO restores them.</p>
        </div>
        <div class="explain-item">
          <div class="explain-label">No-Force -> REDO</div>
          <p class="explain-text">Commit only flushes the log. REDO reapplies committed updates forward from the last checkpoint.</p>
        </div>
      `;

      const ariesBtn = document.createElement("button");
      ariesBtn.type = "button";
      ariesBtn.className = "btn btn-secondary btn-sm";
      ariesBtn.textContent = "Compare with ARIES";
      ariesBtn.addEventListener("click", () => openAriesModal(ariesBtn));

      const explainBox = document.createElement("div");
      explainBox.className = "guided-explain-wrap";
      renderExplainPanel({
        container: explainBox,
        explain: LAB5_CONTENT.explain,
        concepts,
        open: false
      });

      visual.append(cards, ariesBtn, explainBox);

      addNav({
        canBack: true,
        onBack: () => {
          stage = "wal_on";
          render();
        },
        nextLabel: "Open sandbox",
        onNext: () => {
          stage = "playground";
          render();
        }
      });
    }

    wrap.append(head, visual, actionArea);
    mainEl.appendChild(wrap);
  }

  function renderPlayground() {
    let wal = true;
    let initialDisk = { A: 100, B: 200 };
    let actions = [];
    let currentFrame = null;

    const layout = document.createElement("div");
    layout.className = "sandbox-layout";

    const topBar = document.createElement("div");
    topBar.className = "sandbox-header";
    topBar.innerHTML = `
      <div>
        <h2 class="sandbox-title">${LAB5_CONTENT.title}</h2>
        <p class="sandbox-sub">Change data, save logs or pages, crash memory, and watch recovery step by step.</p>
      </div>
    `;
    const topBtns = document.createElement("div");
    topBtns.className = "inline-controls";

    const ariesBtn = document.createElement("button");
    ariesBtn.type = "button";
    ariesBtn.className = "btn btn-secondary btn-sm";
    ariesBtn.textContent = "Compare with ARIES";
    ariesBtn.addEventListener("click", () => openAriesModal(ariesBtn));

    const replayBtn = document.createElement("button");
    replayBtn.type = "button";
    replayBtn.className = "btn btn-secondary btn-sm";
    replayBtn.textContent = "Replay guided lesson";
    replayBtn.addEventListener("click", () => {
      onExitWorkbench?.();
      walOffIdx = 0;
      stage = "wal_off";
      render();
    });
    topBtns.append(ariesBtn, replayBtn);
    topBar.appendChild(topBtns);

    const grid = document.createElement("div");
    grid.className = "rec-sandbox-grid";

    // Left controls (grouped 1, 2, 3)
    const ctrlCol = document.createElement("div");
    ctrlCol.className = "visual-card rec-controls-card";

    const presetsBar = document.createElement("div");
    presetsBar.className = "rec-btn-group";
    presetsBar.innerHTML = `<span class="field-label">Presets</span>`;
    const presetRow = document.createElement("div");
    presetRow.className = "inline-controls";

    const mkBtn = (label, cls = "btn btn-secondary btn-sm") => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = cls;
      b.textContent = label;
      return b;
    };

    const walToggleLabel = document.createElement("label");
    walToggleLabel.className = "toggle-row";
    const walCheck = document.createElement("input");
    walCheck.type = "checkbox";
    walCheck.checked = wal;
    walToggleLabel.append(walCheck, document.createTextNode(" Write-Ahead Logging (WAL) on"));

    // Group 1: Change data
    const group1 = document.createElement("div");
    group1.className = "rec-group-box";
    group1.dataset.tour = "lab5-write";
    group1.innerHTML = `<span class="field-label">1. Change data</span>`;
    const formRow = document.createElement("div");
    formRow.className = "rec-form-row";

    const txnSelect = document.createElement("select");
    txnSelect.className = "select-input";
    txnSelect.setAttribute("aria-label", "Transaction");
    ["T1", "T2", "T3"].forEach((t) => {
      const o = document.createElement("option");
      o.value = t;
      o.textContent = t;
      txnSelect.appendChild(o);
    });

    const itemSelect = document.createElement("select");
    itemSelect.className = "select-input";
    itemSelect.setAttribute("aria-label", "Data item");
    const syncItemOptions = () => {
      const prev = itemSelect.value;
      itemSelect.innerHTML = "";
      Object.keys(initialDisk).forEach((item) => {
        const o = document.createElement("option");
        o.value = item;
        o.textContent = `Item ${item}`;
        itemSelect.appendChild(o);
      });
      if (initialDisk[prev] !== undefined) itemSelect.value = prev;
    };
    syncItemOptions();

    const valInput = document.createElement("input");
    valInput.type = "number";
    valInput.className = "text-input rec-val-input";
    valInput.value = "150";
    valInput.setAttribute("aria-label", "New value");

    const btnWrite = mkBtn("Write");
    formRow.append(txnSelect, itemSelect, valInput);
    group1.append(formRow, btnWrite);

    // Group 2: Save
    const group2 = document.createElement("div");
    group2.className = "rec-group-box";
    group2.dataset.tour = "lab5-save";
    group2.innerHTML = `<span class="field-label">2. Save</span>`;
    const saveRow = document.createElement("div");
    saveRow.className = "inline-controls";
    const btnFlushLog = mkBtn("Flush log");
    const btnFlushPage = mkBtn("Flush page");
    const btnCommit = mkBtn("Commit");
    const btnCkpt = mkBtn("Checkpoint");
    saveRow.append(btnFlushLog, btnFlushPage, btnCommit, btnCkpt);
    group2.appendChild(saveRow);

    // Group 3: Break and repair
    const group3 = document.createElement("div");
    group3.className = "rec-group-box";
    group3.dataset.tour = "lab5-repair";
    group3.innerHTML = `<span class="field-label">3. Break and repair</span>`;
    const repairRow = document.createElement("div");
    repairRow.className = "inline-controls";
    const btnCrash = mkBtn("Crash", "btn btn-secondary btn-sm btn-danger-soft");
    const btnRecover = mkBtn("Recover", "btn btn-primary btn-sm");
    const btnReset = mkBtn("Reset", "btn btn-ghost btn-sm");
    repairRow.append(btnCrash, btnRecover, btnReset);
    group3.appendChild(repairRow);

    const pWalOn = mkBtn("Crash with WAL on");
    pWalOn.addEventListener("click", () => {
      wal = true;
      walCheck.checked = true;
      initialDisk = { A: 100, B: 200 };
      syncItemOptions();
      actions = [
        { type: "write", txn: "T1", item: "A", value: 150 },
        { type: "commit", txn: "T1" },
        { type: "write", txn: "T2", item: "B", value: 250 },
        { type: "flushPage", item: "B" },
        { type: "crash" }
      ];
      rebuild();
    });

    const pWalOff = mkBtn("Crash with WAL off");
    pWalOff.addEventListener("click", () => {
      wal = false;
      walCheck.checked = false;
      initialDisk = { A: 100, B: 200 };
      syncItemOptions();
      actions = [
        { type: "write", txn: "T2", item: "B", value: 250 },
        { type: "flushPage", item: "B" },
        { type: "crash" }
      ];
      rebuild();
    });

    const pCkpt = mkBtn("Crash after a checkpoint");
    pCkpt.addEventListener("click", () => {
      wal = true;
      walCheck.checked = true;
      initialDisk = { A: 100, B: 200, C: 300 };
      syncItemOptions();
      actions = [
        { type: "write", txn: "T1", item: "A", value: 150 },
        { type: "commit", txn: "T1" },
        { type: "write", txn: "T2", item: "B", value: 250 },
        { type: "checkpoint" },
        { type: "write", txn: "T3", item: "C", value: 350 },
        { type: "commit", txn: "T3" },
        { type: "crash" }
      ];
      rebuild();
    });

    presetRow.append(pWalOn, pWalOff, pCkpt);
    presetsBar.appendChild(presetRow);

    const presetsWalGroup = document.createElement("div");
    presetsWalGroup.className = "rec-group-box";
    presetsWalGroup.dataset.tour = "lab5-presets";
    presetsWalGroup.append(presetsBar, walToggleLabel);

    ctrlCol.append(presetsWalGroup, group1, group2, group3);

    // Right: 4 panels + Back / Next trace stepping
    const viewCol = document.createElement("div");
    viewCol.className = "visual-card";

    const banner = document.createElement("div");
    banner.className = "frame-banner";
    const panelsHost = document.createElement("div");
    const playerRow = document.createElement("div");
    playerRow.className = "inline-controls";
    playerRow.style.marginTop = "12px";
    playerRow.dataset.tour = "lab5-player";

    const pBack = mkBtn("Back", "btn btn-secondary btn-sm");
    const pNext = mkBtn("Next", "btn btn-primary btn-sm");
    playerRow.append(pBack, pNext);

    viewCol.append(banner, panelsHost, playerRow);
    grid.append(ctrlCol, viewCol);

    const explainHost = document.createElement("div");
    renderExplainPanel({ container: explainHost, explain: LAB5_CONTENT.explain, concepts, open: false });

    layout.append(topBar, grid, explainHost);
    mainEl.appendChild(layout);

    function syncButtonStates() {
      const f = currentFrame;
      if (!f) return;

      const crashed = Boolean(f.crashed);
      const txn = txnSelect.value;
      const item = itemSelect.value;
      const txnFinished = f.committedTxns.includes(txn) || f.abortedTxns.includes(txn);
      const txnActive = f.activeTxns.includes(txn);
      const itemDirty = Boolean(f.bufferPool[item]?.dirty);
      const anyDirty = Object.values(f.bufferPool).some((p) => p.dirty);

      txnSelect.disabled = crashed;
      itemSelect.disabled = crashed;
      valInput.disabled = crashed;
      btnWrite.disabled = crashed || txnFinished;
      btnFlushLog.disabled = crashed || f.logBuffer.length === 0;
      btnFlushPage.disabled = crashed || !itemDirty;
      btnCommit.disabled = crashed || !txnActive;
      btnCkpt.disabled = crashed || (f.logBuffer.length === 0 && !anyDirty && f.activeTxns.length === 0);
      btnCrash.disabled = crashed || actions.length === 0;
      btnRecover.disabled = !crashed;
      btnReset.disabled = actions.length === 0;

      // Highlight the suggested next action
      for (const b of [btnWrite, btnCommit, btnCrash, btnRecover]) {
        b.classList.remove("is-suggested", "btn-primary");
        if (b !== btnRecover && b !== btnCrash) b.classList.add("btn-secondary");
      }

      if (crashed) {
        btnRecover.classList.add("btn-primary", "is-suggested");
      } else if (actions.length === 0) {
        btnWrite.classList.remove("btn-secondary");
        btnWrite.classList.add("btn-primary", "is-suggested");
      } else if (txnActive) {
        btnCommit.classList.remove("btn-secondary");
        btnCommit.classList.add("btn-primary", "is-suggested");
      } else if (!btnCrash.disabled) {
        btnCrash.classList.add("is-suggested");
      }
    }

    activePlayer = new TracePlayer({
      onChange: ({ frame, index, total, canBack, canNext }) => {
        currentFrame = frame;
        const statusCls = frame.status === "rejected" || frame.status === "aborted" ? "is-bad" : "";
        banner.innerHTML = `<span class="badge-op ${statusCls}">${frame.actor}</span> <span>${frame.note}</span> <span class="step-counter">${index + 1} / ${total}</span>`;
        renderFourPanels(panelsHost, frame);
        pBack.disabled = !canBack;
        pNext.disabled = !canNext;
        syncButtonStates();
      }
    });

    function rebuild(startIdx = null) {
      const frames = runRecoveryTrace({ initialDisk, wal, actions });
      const idx = startIdx === null ? frames.length - 1 : Math.min(startIdx, frames.length - 1);
      activePlayer.setFrames(frames, Math.max(0, idx));
    }

    function pushAction(act, opts = {}) {
      const prevLen = runRecoveryTrace({ initialDisk, wal, actions }).length;
      actions.push(act);
      if (opts.jumpToStartOfNew) {
        rebuild(prevLen);
      } else {
        rebuild();
      }
    }

    btnWrite.addEventListener("click", () =>
      pushAction({ type: "write", txn: txnSelect.value, item: itemSelect.value, value: Number(valInput.value) || 0 })
    );
    btnFlushLog.addEventListener("click", () => pushAction({ type: "flushLog" }));
    btnFlushPage.addEventListener("click", () => pushAction({ type: "flushPage", item: itemSelect.value }));
    btnCommit.addEventListener("click", () => pushAction({ type: "commit", txn: txnSelect.value }));
    btnCkpt.addEventListener("click", () => pushAction({ type: "checkpoint" }));
    btnCrash.addEventListener("click", () => pushAction({ type: "crash" }));
    btnRecover.addEventListener("click", () => pushAction({ type: "recover" }, { jumpToStartOfNew: true }));
    btnReset.addEventListener("click", () => {
      initialDisk = { A: 100, B: 200 };
      syncItemOptions();
      actions = [];
      rebuild(0);
    });

    txnSelect.addEventListener("change", syncButtonStates);
    itemSelect.addEventListener("change", syncButtonStates);
    walCheck.addEventListener("change", () => {
      wal = walCheck.checked;
      rebuild();
    });

    pBack.addEventListener("click", () => activePlayer.back());
    pNext.addEventListener("click", () => activePlayer.next());

    rebuild(0);
    onEnterWorkbench?.();
  }

  render();

  return {
    destroy() {
      stopPlayer();
    }
  };
}
