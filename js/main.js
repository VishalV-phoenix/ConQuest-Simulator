import { stages } from "./data/stages.js";
import { effects } from "./engine/effects.js";
import { ArchitectureGraph, buildTopology } from "./engine/graph.js";
import { TrafficSimulator } from "./engine/traffic.js";
import { PHASES, SimulationState } from "./state.js";
import { InfoDrawer } from "./ui/infoDrawer.js";
import { FinaleModal } from "./ui/finale.js";
import { SidePanelUI } from "./ui/panel.js";
import { TimelineUI } from "./ui/timeline.js";

const RUNNING_DURATION_MS = 4500;
const FIXING_DURATION_MS = 2200;
const PANEL_PREF_KEY = "sdsim.sidePanelHidden";

const state = new SimulationState();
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

let speed = 1;
let activePhaseTimer = null;
let activeEffectCleanup = null;

function updateMeters({ rps, latencyMs, errorPct }) {
  meterLatencyEl.textContent = `${latencyMs} ms`;
  meterErrorsEl.textContent = `${errorPct}%`;

  meterLatencyEl.classList.remove("is-ok", "is-warn", "is-error");
  if (latencyMs >= 800) meterLatencyEl.classList.add("is-error");
  else if (latencyMs >= 150) meterLatencyEl.classList.add("is-warn");
  else if (rps > 0) meterLatencyEl.classList.add("is-ok");

  meterErrorsEl.classList.remove("is-ok", "is-warn", "is-error");
  if (errorPct >= 25) meterErrorsEl.classList.add("is-error");
  else if (errorPct > 0) meterErrorsEl.classList.add("is-warn");
  else if (rps > 0) meterErrorsEl.classList.add("is-ok");
}

function setPhaseBadge() {}

function clearTimersAndEffects() {
  if (activePhaseTimer) {
    clearTimeout(activePhaseTimer);
    activePhaseTimer = null;
  }
  if (activeEffectCleanup) {
    activeEffectCleanup();
    activeEffectCleanup = null;
  }
}

const graph = new ArchitectureGraph(svgEl, {
  minimapEl,
  onFitAllChange: (isFit) => {
    btnFitAll?.setAttribute("aria-pressed", isFit ? "true" : "false");
  }
});
const simulator = new TrafficSimulator(graph, dotsLayer, updateMeters);
const drawer = new InfoDrawer();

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

function hideCrashModal() {
  crashModalBackdropEl?.classList.add("hidden");
}

function showCrashModal(stage, { isReview = false } = {}) {
  if (!crashModalBackdropEl) return;
  crashModalTitleEl.textContent = stage.incident.title;
  crashModalTextEl.textContent = stage.incident.text.replace(
    /\{\{([a-z0-9-]+)(?:\|([^}]+))?\}\}/gi,
    (_, id, label) => label || id
  );
  btnCrashFix?.classList.toggle("hidden", isReview);
  crashModalBackdropEl.classList.remove("hidden");
  btnCloseCrashModal?.focus();
}

function configureTrafficOptions(stage, postFix = false) {
  const base = stage.traffic || {};
  const overrides = postFix ? (stage.postFixTraffic || {}) : {};
  const merged = { ...base, ...overrides };
  simulator.setReadRatio(merged.readRatio ?? 0.9);
  simulator.setHitRate(merged.hitRate ?? 0.8);
  simulator.setReadYourWrites(Boolean(merged.readYourWrites));
  simulator.setAsyncRate(merged.asyncRate ?? 0);
  simulator.setDedupeEnabled(Boolean(merged.dedupeEnabled));
  simulator.setCapMode(null);
  simulator.setRateLimitActive(Boolean(merged.rateLimitActive));
  simulator.setPaymentCallRate(merged.paymentCallRate ?? 0);
  simulator.setCircuitBreakerState("closed");
  simulator.setCdnHitRate(merged.cdnHitRate ?? 0.65);
  return merged;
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
  configureTrafficOptions(stage, false);
  simulator.start(stage.traffic.baseRate);

  activePhaseTimer = setTimeout(() => {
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
  const postTraffic = configureTrafficOptions(stage, true);
  simulator.clearDots();
  simulator.start(postTraffic.baseRate ?? stage.traffic.baseRate);

  if (stage.fixEffect && effects[stage.fixEffect]) {
    activeEffectCleanup = effects[stage.fixEffect]({ simulator, graph, stage, speed });
  }

  const fixDuration = stage.fixDurationMs || FIXING_DURATION_MS;
  activePhaseTimer = setTimeout(() => {
    if (activeEffectCleanup) {
      activeEffectCleanup();
      activeEffectCleanup = null;
    }
    if (!stage.widget) {
      simulator.clearOverrides();
    }
    state.markStageCompleted(stage.id, stage.learnConcepts);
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
  configureTrafficOptions(stage, false);
  simulator.start(stage.traffic.baseRate);

  activePhaseTimer = setTimeout(() => {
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
      simulator.stop();
      setPhaseBadge("Review", "idle");
    } else {
      simulator.clearOverrides();
      const postTraffic = configureTrafficOptions(stage, true);
      simulator.start(postTraffic.baseRate ?? stage.traffic.baseRate);
      setPhaseBadge("Healthy", "ok");
    }
  } else {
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

  stageProgressEl.textContent = `Stage ${activeStageId} of ${stages.length}`;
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
    hasNextImplemented
  });
}

// Global event wiring
document.addEventListener("click", (e) => {
  const infoBtn = e.target.closest(".term-info-btn");
  if (infoBtn && infoBtn.dataset.conceptId) {
    drawer.openConcept(infoBtn.dataset.conceptId);
  }
});

btnCloseCrashModal?.addEventListener("click", hideCrashModal);
btnCrashInspect?.addEventListener("click", hideCrashModal);
btnCrashFix?.addEventListener("click", enterQuestionPhase);
crashModalBackdropEl?.addEventListener("click", (e) => {
  if (e.target === crashModalBackdropEl) hideCrashModal();
});

document.addEventListener("keydown", (e) => {
  const modalOpen = crashModalBackdropEl && !crashModalBackdropEl.classList.contains("hidden");
  if (e.key === "Escape" && modalOpen) {
    hideCrashModal();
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

btnSpeed.addEventListener("click", () => {
  speed = speed === 1 ? 2 : 1;
  simulator.setSpeed(speed);
  btnSpeed.textContent = `Speed: ${speed}x`;
  btnSpeed.setAttribute("aria-pressed", speed === 2 ? "true" : "false");
});

btnGlossary.addEventListener("click", () => {
  drawer.openGlossary(state.get().unlocked);
});

btnReset.addEventListener("click", () => {
  if (!window.confirm("Reset simulation progress and start from Stage 1?")) return;
  clearTimersAndEffects();
  simulator.stop();
  sidePanelUI.resetQuestionSelection();
  state.reset();
  syncViewToState();
});

state.subscribe(() => renderUI());
syncViewToState();
