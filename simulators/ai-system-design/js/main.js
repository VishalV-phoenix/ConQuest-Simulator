import { concepts } from "./data/concepts.js?v=5";
import { stages } from "./data/stages.js?v=12";
import { effects } from "./engine/effects.js?v=12";
import { ArchitectureGraph, buildTopology } from "./engine/graph.js?v=15";
import { TrafficSimulator } from "./engine/traffic.js?v=14";
import { PHASES, SimulationState } from "/shared/js/state.js?v=1";
import { initThemeToggle } from "/shared/js/theme.js?v=1";
import { initTour } from "/shared/js/tour/tour.js?v=3";
import { TOUR_STEPS } from "./tour/tour-steps.js?v=2";
import { InfoDrawer, trapFocusKeydown } from "/shared/js/ui/infoDrawer.js?v=3";
import { FinaleModal } from "./ui/finale.js?v=13";
import { SidePanelUI } from "./ui/panel.js?v=16";
import { TimelineUI } from "/shared/js/ui/timeline.js?v=1";

const RUNNING_DURATION_MS = 4500;
const FIXING_DURATION_MS = 2200;
const PANEL_PREF_KEY = "cq.ai.sidePanelHidden";

const state = new SimulationState({
  storageKey: "cq.ai.v1"
});
const svgEl = document.getElementById("architecture-svg");
const minimapEl = document.getElementById("diagram-minimap");
const dotsLayer = document.getElementById("svg-dots");

const workspaceEl = document.getElementById("workspace");
const btnToggleTimeline = document.getElementById("btn-toggle-timeline");
const btnExpandTimeline = document.getElementById("btn-expand-timeline");
const btnPanLeft = document.getElementById("btn-pan-left");
const btnPanRight = document.getElementById("btn-pan-right");
const btnFitAll = document.getElementById("btn-fit-all");
const btnTogglePanel = document.getElementById("btn-toggle-panel");
const btnExpandPanel = document.getElementById("btn-expand-panel");
const meterLatencyEl = document.getElementById("meter-latency");
const meterErrorsEl = document.getElementById("meter-errors");
const meterCostEl = document.getElementById("meter-cost");

const crashModalBackdropEl = document.getElementById("crash-modal-backdrop");
const crashModalTitleEl = document.getElementById("crash-modal-title");
const crashModalTextEl = document.getElementById("crash-modal-text");
const btnCloseCrashModal = document.getElementById("btn-close-crash-modal");
const btnCrashInspect = document.getElementById("btn-crash-inspect");
const btnCrashFix = document.getElementById("btn-crash-fix");

const stageProgressEl = document.getElementById("stage-progress-label");
const glossaryCountEl = document.getElementById("glossary-count");
const btnSpeed = document.getElementById("btn-speed");
const btnGlossary = document.getElementById("btn-glossary");
const btnReset = document.getElementById("btn-reset");
const btnTheme = document.getElementById("btn-theme");
const btnHelp = document.getElementById("btn-help");

initThemeToggle(btnTheme);

let speed = 1;
let activePhaseTimer = null;
let phaseTimerCallback = null;
let phaseTimerDeadline = 0;
let phaseTimerRemaining = 0;
let simPaused = false;
let activeEffectCleanup = null;

function updateMeters({ latencyMs, latencyText, wrongPct, costText }) {
  meterLatencyEl.textContent = latencyText;
  meterErrorsEl.textContent = `${wrongPct}%`;
  if (meterCostEl) meterCostEl.textContent = costText;

  meterLatencyEl.classList.remove("is-ok", "is-warn", "is-error");
  if (latencyMs >= 3000) meterLatencyEl.classList.add("is-error");
  else if (latencyMs >= 1800) meterLatencyEl.classList.add("is-warn");
  else meterLatencyEl.classList.add("is-ok");

  meterErrorsEl.classList.remove("is-ok", "is-warn", "is-error");
  if (wrongPct >= 30) meterErrorsEl.classList.add("is-error");
  else if (wrongPct >= 15) meterErrorsEl.classList.add("is-warn");
  else meterErrorsEl.classList.add("is-ok");
}

function setPhaseBadge() {}

function clearTimersAndEffects() {
  if (activePhaseTimer) {
    clearTimeout(activePhaseTimer);
    activePhaseTimer = null;
  }
  phaseTimerCallback = null;
  phaseTimerDeadline = 0;
  phaseTimerRemaining = 0;
  if (activeEffectCleanup) {
    activeEffectCleanup();
    activeEffectCleanup = null;
  }
}

function schedulePhaseTimer(callback, delayMs) {
  if (activePhaseTimer) {
    clearTimeout(activePhaseTimer);
    activePhaseTimer = null;
  }
  phaseTimerCallback = callback;
  phaseTimerRemaining = Math.max(0, Number(delayMs) || 0);
  if (simPaused) {
    phaseTimerDeadline = 0;
    return;
  }
  phaseTimerDeadline = performance.now() + phaseTimerRemaining;
  activePhaseTimer = setTimeout(() => {
    activePhaseTimer = null;
    const fn = phaseTimerCallback;
    phaseTimerCallback = null;
    phaseTimerDeadline = 0;
    phaseTimerRemaining = 0;
    if (fn) fn();
  }, phaseTimerRemaining);
}

function pauseSim() {
  if (simPaused) return;
  simPaused = true;
  state.pause();
  simulator.pause();
  if (activePhaseTimer) {
    clearTimeout(activePhaseTimer);
    activePhaseTimer = null;
    phaseTimerRemaining = Math.max(0, phaseTimerDeadline - performance.now());
  }
}

function resumeSim() {
  if (!simPaused) return;
  simPaused = false;
  state.resume();
  simulator.resume();
  if (phaseTimerCallback) {
    schedulePhaseTimer(phaseTimerCallback, phaseTimerRemaining);
  }
}

const graph = new ArchitectureGraph(svgEl, {
  minimapEl,
  onFitAllChange: (isFit) => {
    btnFitAll?.setAttribute("aria-pressed", isFit ? "true" : "false");
  },
  onGeometryFrame: () => simulator?.syncDotsToUpdatedPaths()
});
const simulator = new TrafficSimulator(graph, dotsLayer, updateMeters);
const drawer = new InfoDrawer(concepts);

function getStage(id) {
  return stages.find((s) => s.id === id) || stages[0];
}

function getStageIndex(id) {
  const idx = stages.findIndex((s) => s.id === id);
  return idx >= 0 ? idx : 0;
}

function getFixFocusNodes(stage) {
  const removed = new Set(stage.fix?.removeNodes || []);
  const added = stage.fix?.addNodes || [];
  const updated = Object.keys(stage.fix?.updateNodes || {});
  const highlighted = (stage.fix?.highlightEdges || []).flat();
  const base = (stage.focus || []).filter((id) => !removed.has(id));
  const combined = Array.from(new Set([...added, ...updated, ...highlighted, ...base]));
  return combined.length ? combined : stage.focus || [];
}

const timelineUI = new TimelineUI({
  listEl: document.getElementById("timeline-list"),
  mobileSelectEl: document.getElementById("mobile-stage-select"),
  stages,
  onSelectStage: (stageId) => {
    const s = state.get();
    if (stageId === s.currentStage && s.reviewing === null) return;
    if (stageId === s.currentStage) {
      exitReviewMode();
    } else if (s.completed.includes(stageId)) {
      enterReviewMode(stageId);
    }
  }
});

const finaleModal = new FinaleModal({
  onReplayStage: (stageId) => enterReviewMode(stageId)
});

const sidePanelUI = new SidePanelUI(document.getElementById("side-panel-content"), {
  widgetContext: { simulator, graph },
  onStart: startSimulation,
  onProceedToQuestion: enterQuestionPhase,
  onAnswer: handleAnswer,
  onApplyFix: applyFixPhase,
  onContinue: continueToNextStage,
  onReplayStage: replayCurrentOrReviewedStage,
  onExitReview: exitReviewMode,
  onOpenFinale: () => finaleModal.open(stages)
});

let crashModalPrevFocus = null;

function hideCrashModal({ restoreFocus = true } = {}) {
  crashModalBackdropEl?.classList.add("hidden");
  if (restoreFocus && crashModalPrevFocus && document.contains(crashModalPrevFocus) && typeof crashModalPrevFocus.focus === "function") {
    crashModalPrevFocus.focus();
  }
  crashModalPrevFocus = null;
}

function showCrashModal(stage, { isReview = false } = {}) {
  if (!crashModalBackdropEl) return;
  if (crashModalBackdropEl.classList.contains("hidden")) {
    crashModalPrevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  crashModalTitleEl.textContent = stage.incident.title;
  crashModalTextEl.textContent = stage.incident.text.replace(
    /\{\{([a-z0-9-]+)(?:\|([^}]+))?\}\}/gi,
    (_, id, label) => label || id
  );
  btnCrashFix?.classList.toggle("hidden", isReview);
  crashModalBackdropEl.classList.remove("hidden");
  btnCloseCrashModal?.focus();
}

function configureTrafficOptions(stage, mode = "normal", { instant = false } = {}) {
  const base = stage.traffic || {};
  const postOpts = mode === "fixed" ? (stage.postFixTraffic?.opts || {}) : {};
  const flowOpts = { ...(base.opts || {}), ...postOpts };
  simulator.setFlowOptions({
    toolShare: flowOpts.toolShare ?? 0,
    skipRetrieval: flowOpts.skipRetrieval ?? 0,
    cacheHit: flowOpts.cacheHit ?? 0,
    easyShare: flowOpts.easyShare ?? 0,
    riskyShare: flowOpts.riskyShare ?? 0,
    attackRate: flowOpts.attackRate ?? 0,
    accessFilter: flowOpts.accessFilter ?? false,
    ingestionRate: flowOpts.ingestionRate ?? 0.7
  });

  const outcomes = stage.outcomes || {};
  const targetOutcome =
    mode === "fixed"
      ? (outcomes.fixed || { grounded: 0.85, wrong: 0.15 })
      : mode === "incident"
        ? (outcomes.incident || { grounded: 0.55, wrong: 0.45 })
        : (outcomes.normal || outcomes.fixed || { grounded: 0.90, wrong: 0.10 });
  simulator.setOutcomeTarget(targetOutcome, { instant });

  const metrics = stage.metrics || {};
  const latencyMs =
    mode === "fixed"
      ? (metrics.latencyMs?.fixed ?? 1800)
      : mode === "incident"
        ? (metrics.latencyMs?.incident ?? 2400)
        : (metrics.latencyMs?.normal ?? metrics.latencyMs?.fixed ?? 1500);
  const costPerDay =
    mode === "fixed"
      ? (metrics.costPerDay?.fixed ?? 270)
      : mode === "incident"
        ? (metrics.costPerDay?.incident ?? 300)
        : (metrics.costPerDay?.normal ?? metrics.costPerDay?.fixed ?? 220);
  simulator.setMetricTargets({ latencyMs, costPerDay }, { instant });

  const rate = mode === "fixed" ? (stage.postFixTraffic?.rate ?? base.rate ?? base.baseRate ?? 3) : (base.rate ?? base.baseRate ?? 3);
  return { rate, flowOpts };
}

function startSimulation() {
  const s = state.get();
  const stage = getStage(s.currentStage);
  clearTimersAndEffects();
  sidePanelUI.resetQuestionSelection();
  hideCrashModal();

  const idx = getStageIndex(stage.id);
  graph.enableAutoFollow();
  graph.renderTopology(buildTopology(stages, idx, false));
  graph.resetAllStatuses("ok", "OK");
  graph.setFocus(stage.focus);

  state.update({ phase: PHASES.RUNNING, reviewing: null });
  setPhaseBadge("Normal", "ok");
  simulator.clearOverrides();
  const cfg = configureTrafficOptions(stage, "normal", { instant: true });
  simulator.start(cfg.rate);

  schedulePhaseTimer(() => {
    enterIncidentPhase();
  }, RUNNING_DURATION_MS / speed);
}

function enterIncidentPhase() {
  const s = state.get();
  const stage = getStage(s.currentStage);
  clearTimersAndEffects();

  state.update({ phase: PHASES.INCIDENT });
  setPhaseBadge("Error", "error");
  graph.setFocus(stage.incidentFocus || stage.focus);

  const effectFn = effects[stage.incident.effect];
  if (effectFn) {
    activeEffectCleanup = effectFn({
      simulator,
      graph,
      stage,
      speed,
      onIncidentReady: () => showCrashModal(stage)
    });
  } else {
    showCrashModal(stage);
  }
}

function enterQuestionPhase() {
  clearTimersAndEffects();
  simulator.freeze();
  hideCrashModal();
  state.update({ phase: PHASES.QUESTION });
  setPhaseBadge("Diagnose", "warn");
}

function handleAnswer(option) {
  const s = state.get();
  state.recordAttempt(s.currentStage);
  renderUI();
}

function applyFixPhase() {
  const s = state.get();
  const stage = getStage(s.currentStage);
  clearTimersAndEffects();
  hideCrashModal();

  state.update({ phase: PHASES.FIXING });
  setPhaseBadge("Fixing", "fixing");

  graph.applyFix(stage.fix);
  graph.setPartitionOverlay(Boolean(stage.showPartitionLine));
  graph.setFocus(getFixFocusNodes(stage));
  simulator.clearOverrides();
  const postTraffic = configureTrafficOptions(stage, "fixed", { instant: false });
  simulator.clearDots();
  simulator.start(postTraffic.rate);

  if (stage.fixEffect && effects[stage.fixEffect]) {
    activeEffectCleanup = effects[stage.fixEffect]({ simulator, graph, stage, speed });
  }

  const fixDuration = stage.fixDurationMs || FIXING_DURATION_MS;
  schedulePhaseTimer(() => {
    if (activeEffectCleanup) {
      activeEffectCleanup();
      activeEffectCleanup = null;
    }
    if (!stage.widget) {
      simulator.clearOverrides();
    }
    state.markStageCompleted(stage.id, stage.learnConcepts || stage.concepts);
    state.update({ phase: PHASES.DONE });
    setPhaseBadge("Healthy", "ok");
  }, fixDuration / speed);
}

function continueToNextStage() {
  const s = state.get();
  const nextStage = getStage(s.currentStage + 1);
  if (!nextStage || !nextStage.implemented) return;

  clearTimersAndEffects();
  simulator.stop();
  sidePanelUI.resetQuestionSelection();
  state.update({ currentStage: nextStage.id, phase: PHASES.INTRO, reviewing: null });
  syncViewToState();
}

function replayCurrentOrReviewedStage() {
  const s = state.get();
  if (s.reviewing !== null) {
    replayReviewedIncident(s.reviewing);
    return;
  }

  clearTimersAndEffects();
  simulator.stop();
  sidePanelUI.resetQuestionSelection();
  state.update({ phase: PHASES.INTRO, reviewing: null });
  startSimulation();
}

function replayReviewedIncident(stageId) {
  const stage = getStage(stageId);
  const idx = getStageIndex(stage.id);
  clearTimersAndEffects();
  hideCrashModal();

  graph.enableAutoFollow();
  graph.renderTopology(buildTopology(stages, idx, false));
  graph.resetAllStatuses("ok", "OK");
  graph.setFocus(stage.focus, { force: true, instant: true });
  setPhaseBadge("Replaying", "ok");
  simulator.clearOverrides();
  const cfg = configureTrafficOptions(stage, "normal", { instant: true });
  simulator.start(cfg.rate);

  schedulePhaseTimer(() => {
    setPhaseBadge("Error", "error");
    graph.setFocus(stage.incidentFocus || stage.focus);
    const effectFn = effects[stage.incident.effect];
    if (effectFn) {
      activeEffectCleanup = effectFn({
        simulator,
        graph,
        stage,
        speed,
        onIncidentReady: () => showCrashModal(stage, { isReview: true })
      });
    } else {
      showCrashModal(stage, { isReview: true });
    }
  }, (RUNNING_DURATION_MS * 0.7) / speed);
}

function enterReviewMode(stageId) {
  clearTimersAndEffects();
  simulator.stop();
  hideCrashModal();
  state.update({ reviewing: stageId });

  const idx = getStageIndex(stageId);
  const stage = getStage(stageId);
  graph.enableAutoFollow();
  graph.renderTopology(buildTopology(stages, idx, true));
  graph.resetAllStatuses("ok", "OK");
  graph.setPartitionOverlay(Boolean(stage.showPartitionLine));
  graph.setFocus(getFixFocusNodes(stage), { force: true, instant: true });
  setPhaseBadge("Review", "idle");
}

function exitReviewMode() {
  state.update({ reviewing: null });
  syncViewToState();
}

function syncViewToState() {
  const s = state.get();
  const stageId = s.reviewing ?? s.currentStage;
  const stage = getStage(stageId);
  const idx = getStageIndex(stage.id);

  clearTimersAndEffects();
  hideCrashModal();

  graph.enableAutoFollow();
  if (s.reviewing !== null || s.phase === PHASES.LEARN || s.phase === PHASES.DONE) {
    graph.renderTopology(buildTopology(stages, idx, true));
    graph.resetAllStatuses("ok", "OK");
    graph.setPartitionOverlay(Boolean(stage.showPartitionLine));
    graph.setFocus(getFixFocusNodes(stage), { force: true, instant: true });
    if (s.reviewing !== null) {
      configureTrafficOptions(stage, "fixed", { instant: true });
      simulator.stop();
      setPhaseBadge("Review", "idle");
    } else {
      simulator.clearOverrides();
      const postTraffic = configureTrafficOptions(stage, "fixed", { instant: true });
      simulator.start(postTraffic.rate);
      setPhaseBadge("Healthy", "ok");
    }
  } else {
    configureTrafficOptions(stage, "normal", { instant: true });
    simulator.stop();
    graph.renderTopology(buildTopology(stages, idx, false));
    graph.resetAllStatuses("ok", "OK");
    graph.setPartitionOverlay(false);
    graph.setFocus(stage.focus, { force: true, instant: true });
    setPhaseBadge("Ready", "idle");
  }

  renderUI();
}

function renderUI() {
  const s = state.get();
  const isReviewing = s.reviewing !== null;
  const activeStageId = s.reviewing ?? s.currentStage;
  const stage = getStage(activeStageId);
  const nextStage = stages.find((st) => st.id === stage.id + 1);
  const hasNextImplemented = Boolean(nextStage && nextStage.implemented);

  const longSpan = stageProgressEl.querySelector(".stage-label-long");
  const shortSpan = stageProgressEl.querySelector(".stage-label-short");
  if (longSpan && shortSpan) {
    longSpan.textContent = `Stage ${activeStageId} of ${stages.length}`;
    shortSpan.textContent = `${activeStageId}/${stages.length}`;
  } else {
    stageProgressEl.textContent = `Stage ${activeStageId} of ${stages.length}`;
  }
  glossaryCountEl.textContent = String(s.unlocked.length);

  timelineUI.render({
    currentStage: s.currentStage,
    completed: s.completed,
    reviewing: s.reviewing
  });

  sidePanelUI.render({
    stage,
    phase: s.phase,
    isReviewing,
    hasNextImplemented,
    totalStages: stages.length
  });
}

// Global event wiring
document.addEventListener("click", (e) => {
  const infoBtn = e.target.closest(".term-info-btn");
  if (infoBtn && infoBtn.dataset.conceptId) {
    drawer.openConcept(infoBtn.dataset.conceptId);
  }
});

function getScrollBehavior() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? "auto" : "smooth";
}

btnCloseCrashModal?.addEventListener("click", () => hideCrashModal());
btnCrashInspect?.addEventListener("click", () => {
  hideCrashModal({ restoreFocus: false });
  const diagramEl = document.querySelector(".diagram-canvas-wrap");
  if (diagramEl) {
    diagramEl.scrollIntoView({ behavior: getScrollBehavior(), block: "start" });
  }
});
btnCrashFix?.addEventListener("click", () => {
  hideCrashModal({ restoreFocus: false });
  if (workspaceEl?.classList.contains("is-side-collapsed")) {
    setSidePanelHidden(false);
  }
  enterQuestionPhase();
  const questionCard = document.querySelector("#side-panel-content .question-card");
  if (questionCard) {
    questionCard.scrollIntoView({ behavior: getScrollBehavior(), block: "start" });
    const heading = questionCard.querySelector(".stage-heading");
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
  }
});
crashModalBackdropEl?.addEventListener("click", (e) => {
  if (e.target === crashModalBackdropEl) hideCrashModal();
});

document.addEventListener("keydown", (e) => {
  const modalOpen = crashModalBackdropEl && !crashModalBackdropEl.classList.contains("hidden");
  if (modalOpen) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      hideCrashModal();
      return;
    }
    trapFocusKeydown(crashModalBackdropEl.querySelector(".modal-card") || crashModalBackdropEl, e);
    return;
  }

  const drawerOpen = !document.getElementById("info-drawer").classList.contains("hidden");
  if (drawerOpen || modalOpen) return;

  const s = state.get();
  if (s.phase === PHASES.QUESTION && s.reviewing === null) {
    const num = Number(e.key);
    if (num >= 1 && num <= 4) {
      const optionBtns = document.querySelectorAll(".options-list .option-btn");
      const targetBtn = optionBtns[num - 1];
      if (targetBtn && !targetBtn.disabled) {
        targetBtn.click();
      }
    }
  }
});

function setTimelineCollapsed(collapsed) {
  workspaceEl?.classList.toggle("is-timeline-collapsed", collapsed);
  btnExpandTimeline?.classList.toggle("hidden", !collapsed);
  if (btnToggleTimeline) {
    btnToggleTimeline.setAttribute("aria-expanded", collapsed ? "false" : "true");
    btnToggleTimeline.setAttribute(
      "aria-label",
      collapsed ? "Expand stages list" : "Collapse stages list"
    );
    btnToggleTimeline.title = collapsed ? "Expand stages list" : "Collapse stages list";
    btnToggleTimeline.innerHTML = collapsed ? "&raquo;" : "&laquo;";
  }
}

btnToggleTimeline?.addEventListener("click", () => {
  const isCollapsed = workspaceEl?.classList.contains("is-timeline-collapsed");
  setTimelineCollapsed(!isCollapsed);
});

function setSidePanelHidden(hidden) {
  workspaceEl?.classList.toggle("is-side-collapsed", hidden);
  btnExpandPanel?.classList.toggle("hidden", !hidden);
  btnTogglePanel?.setAttribute("aria-expanded", hidden ? "false" : "true");
  try {
    localStorage.setItem(PANEL_PREF_KEY, hidden ? "1" : "0");
  } catch {
    // Ignore storage quota errors
  }
}

btnPanLeft?.addEventListener("click", () => {
  graph.panBy(200, 0);
});

btnPanRight?.addEventListener("click", () => {
  graph.panBy(-200, 0);
});

btnFitAll?.addEventListener("click", () => {
  graph.toggleFitAll();
});

btnTogglePanel?.addEventListener("click", () => {
  setSidePanelHidden(true);
});

btnExpandPanel?.addEventListener("click", () => {
  setSidePanelHidden(false);
});

try {
  if (localStorage.getItem(PANEL_PREF_KEY) === "1") {
    setSidePanelHidden(true);
  }
} catch {
  // Ignore storage read errors
}

btnExpandTimeline?.addEventListener("click", () => {
  setTimelineCollapsed(false);
});

function toggleSpeed() {
  speed = speed === 1 ? 2 : 1;
  simulator.setSpeed(speed);
  const label = `Speed: ${speed}x`;
  const pressed = speed === 2 ? "true" : "false";
  btnSpeed.textContent = label;
  btnSpeed.setAttribute("aria-pressed", pressed);
  if (helpSpeedBtn) {
    helpSpeedBtn.textContent = label;
    helpSpeedBtn.setAttribute("aria-pressed", pressed);
  }
}

function confirmReset() {
  if (!window.confirm("Reset simulation progress and start from Stage 1?")) return;
  clearTimersAndEffects();
  simulator.stop();
  sidePanelUI.resetQuestionSelection();
  state.reset();
  syncViewToState();
}

btnSpeed.addEventListener("click", toggleSpeed);

btnGlossary.addEventListener("click", () => {
  drawer.openGlossary(state.get().unlocked);
});

btnReset.addEventListener("click", confirmReset);

const tour = initTour({
  steps: TOUR_STEPS,
  storageKey: "cq.ai.tourSeen",
  pauseSim,
  resumeSim,
  hasSavedProgress: () => state.hasSavedProgress(),
});

let helpBackdropEl = null;
let helpMenuEl = null;
let helpSpeedBtn = null;

function ensureHelpMenu() {
  if (helpMenuEl) return;

  helpBackdropEl = document.createElement("div");
  helpBackdropEl.className = "help-backdrop hidden";
  helpBackdropEl.addEventListener("click", () => closeHelpMenu());

  helpMenuEl = document.createElement("div");
  helpMenuEl.id = "help-menu";
  helpMenuEl.className = "help-menu hidden";
  helpMenuEl.setAttribute("role", "dialog");
  helpMenuEl.setAttribute("aria-modal", "false");
  helpMenuEl.setAttribute("aria-labelledby", "help-menu-title");

  const head = document.createElement("div");
  head.className = "help-menu-head";

  const title = document.createElement("h3");
  title.id = "help-menu-title";
  title.className = "help-menu-title";
  title.textContent = "Help & Tips";

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "help-close-btn";
  closeBtn.setAttribute("aria-label", "Close help menu");
  closeBtn.innerHTML = "&times;";
  closeBtn.addEventListener("click", () => closeHelpMenu());

  head.appendChild(title);
  head.appendChild(closeBtn);

  const replayBtn = document.createElement("button");
  replayBtn.type = "button";
  replayBtn.className = "help-replay-btn";
  replayBtn.textContent = "Replay tutorial";
  replayBtn.addEventListener("click", () => {
    closeHelpMenu({ restoreFocus: false });
    tour.startTour();
  });

  const phoneActions = document.createElement("div");
  phoneActions.className = "help-phone-actions";

  helpSpeedBtn = document.createElement("button");
  helpSpeedBtn.type = "button";
  helpSpeedBtn.className = "help-action-btn";
  helpSpeedBtn.textContent = `Speed: ${speed}x`;
  helpSpeedBtn.setAttribute("aria-pressed", speed === 2 ? "true" : "false");
  helpSpeedBtn.addEventListener("click", () => {
    closeHelpMenu();
    toggleSpeed();
  });

  const helpResetBtn = document.createElement("button");
  helpResetBtn.type = "button";
  helpResetBtn.className = "help-action-btn help-reset-btn";
  helpResetBtn.textContent = "Reset";
  helpResetBtn.addEventListener("click", () => {
    closeHelpMenu();
    confirmReset();
  });

  phoneActions.appendChild(helpSpeedBtn);
  phoneActions.appendChild(helpResetBtn);

  const helpOverviewLink = document.createElement("a");
  helpOverviewLink.className = "help-action-btn help-download-btn";
  helpOverviewLink.href = "/assets/downloads/ai_system_design_overview.pdf";
  helpOverviewLink.download = "ConQuest-AI-System-Design-Overview.pdf";
  helpOverviewLink.textContent = "Overview PDF";
  helpOverviewLink.addEventListener("click", () => {
    closeHelpMenu();
  });
  phoneActions.appendChild(helpOverviewLink);

  const tipsList = document.createElement("ul");
  tipsList.className = "help-tips-list";
  const tips = [
    "Drag or scroll the diagram to explore, or press Fit all.",
    "Click any underlined term (\u24D8) to open its concept card.",
    "Revisit completed stages anytime from the Stages drawer.",
  ];
  for (const tipText of tips) {
    const li = document.createElement("li");
    li.className = "help-tip-item";
    li.textContent = tipText;
    tipsList.appendChild(li);
  }

  const privacyNote = document.createElement("p");
  privacyNote.className = "help-privacy-note";
  privacyNote.appendChild(document.createTextNode("Saved locally in this browser (no tracking). Feedback: "));
  const mail = document.createElement("a");
  mail.href = "mailto:vishalv6010@gmail.com?subject=ConQuest%20feedback";
  mail.textContent = "Email";
  privacyNote.appendChild(mail);

  helpMenuEl.appendChild(head);
  helpMenuEl.appendChild(replayBtn);
  helpMenuEl.appendChild(phoneActions);
  helpMenuEl.appendChild(tipsList);
  helpMenuEl.appendChild(privacyNote);

  document.body.appendChild(helpBackdropEl);
  document.body.appendChild(helpMenuEl);
}

function positionHelpMenu() {
  if (!helpMenuEl || !btnHelp) return;
  const rect = btnHelp.getBoundingClientRect();
  const top = Math.min(Math.round(rect.bottom + 8), Math.max(12, window.innerHeight - 120));
  const right = Math.max(12, Math.round(window.innerWidth - rect.right));
  helpMenuEl.style.top = `${top}px`;
  helpMenuEl.style.right = `${right}px`;
}

function isHelpMenuOpen() {
  return Boolean(helpMenuEl && !helpMenuEl.classList.contains("hidden"));
}

function openHelpMenu() {
  ensureHelpMenu();
  helpBackdropEl.classList.remove("hidden");
  helpMenuEl.classList.remove("hidden");
  positionHelpMenu();
  btnHelp?.setAttribute("aria-expanded", "true");
  helpMenuEl.querySelector(".help-replay-btn")?.focus();
}

function closeHelpMenu({ restoreFocus = true } = {}) {
  if (!isHelpMenuOpen()) return;
  helpBackdropEl.classList.add("hidden");
  helpMenuEl.classList.add("hidden");
  btnHelp?.setAttribute("aria-expanded", "false");
  if (restoreFocus) {
    btnHelp?.focus();
  }
}

btnHelp?.addEventListener("click", () => {
  if (isHelpMenuOpen()) {
    closeHelpMenu();
  } else {
    openHelpMenu();
  }
});

window.addEventListener("resize", () => {
  if (isHelpMenuOpen()) positionHelpMenu();
});

document.addEventListener("keydown", (e) => {
  if (!isHelpMenuOpen() || tour.isActive()) return;
  if (e.key === "Escape") {
    closeHelpMenu();
    return;
  }
  trapFocusKeydown(helpMenuEl, e);
});

const AUDIT_CHIP_SAMPLES = [
  ["llm-bare", "warn", "No limits"],
  ["llm-bare", "error", "Unbounded"],
  ["llm", "warn", "Free text"],
  ["answer", "warn", "Bad shape"],
  ["answer", "error", "Bad JSON"],
  ["vdb", "warn", "Blurry"],
  ["retriever", "warn", "Miss term"],
  ["retriever", "warn", "Noisy k"],
  ["retriever", "warn", "Vague q"],
  ["orch", "warn", "No memory"],
  ["session", "warn", "Growing"],
  ["llm", "warn", "Ctx full"],
  ["answer", "warn", "Slow..."],
  ["llm", "error", "Overflow"],
  ["answer", "error", "Truncated"],
  ["llm", "warn", "No tools"],
  ["orch", "warn", "Looping"],
  ["tools", "warn", "Retrying"],
  ["answer", "warn", "Stalled"],
  ["orch", "error", "No cap"],
  ["tools", "error", "2x refund"],
  ["answer", "error", "Wrong 45%"],
  ["human", "ok", "Approved"],
  ["orch", "warn", "Bad ctx"],
  ["tools", "warn", "Injected"],
  ["tools", "error", "Bad call"],
  ["answer", "error", "Hijacked"],
  ["guard-in", "ok", "Blocked"],
  ["retriever", "warn", "No filter"],
  ["answer", "warn", "HR doc?"],
  ["answer", "error", "HR leaked"],
  ["retriever", "ok", "Filtered"],
  ["llm", "error", "$270/day*"],
  ["answer", "warn", "Expensive"],
  ["llm", "warn", "30 ms/tok"],
  ["answer", "warn", "Waiting"],
  ["llm", "error", "9.5 s gen"],
  ["answer", "error", "9.5s wait"],
  ["llm", "ok", "Streaming"],
  ["answer", "ok", "0.5s TTFT"],
  ["llm", "error", "429 Limit"],
  ["answer", "warn", "Retrying"],
  ["answer", "error", "Timeouts"],
  ["llm", "warn", "Breaker"],
  ["llm-backup", "ok", "Serving"],
  ["prompt", "warn", "3 tests"],
  ["answer", "error", "Slip 16%"],
  ["llm", "warn", "Drifting"],
  ["answer", "error", "Drift !"]
];

if (new URLSearchParams(window.location.search).get("audit") === "1") {
  graph.auditAllStages(stages, AUDIT_CHIP_SAMPLES);
}

try {
  state.subscribe(() => renderUI());
  syncViewToState();
  if (tour.shouldAutoStart()) {
    tour.startTour();
  }
  window.__cqSimLoaded = true;
} catch (err) {
  console.error(err);
  const errEl = document.getElementById("sim-load-error");
  if (errEl) errEl.hidden = false;
}
