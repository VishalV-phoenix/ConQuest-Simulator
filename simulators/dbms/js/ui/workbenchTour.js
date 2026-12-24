import { initTour } from "/shared/js/tour/tour.js?v=3";
import { LAB4_DEADLOCK_STEP, WORKBENCH_TOURS } from "../content/workbenchTours.js";

const TOUR_KEY_PREFIX = "cq.dbms.tour.lab";

function hasSeenTourKey(flagId, memorySeen) {
  if (memorySeen.has(flagId)) return true;
  try {
    return window.localStorage.getItem(`${TOUR_KEY_PREFIX}${flagId}`) === "1";
  } catch {
    return false;
  }
}

function markSeenTourKey(flagId, memorySeen) {
  memorySeen.add(flagId);
  try {
    window.localStorage.setItem(`${TOUR_KEY_PREFIX}${flagId}`, "1");
  } catch {
    // Ignore storage errors (private mode / blocked quota)
  }
}

export function createWorkbenchTour({ helpBtn }) {
  // Relies on /shared/js/tour/tour.js holding a reference to this shared steps array
  // and re-reading it on each startTour() call, since initTour() is a singleton.
  const sharedSteps = [];
  const memorySeen = new Set();

  let currentWorkbenchLabId = null;
  let activeTourFlagId = null;
  let pendingRaf = null;

  const controller = initTour({
    storageKey: "cq.dbms.tour.scratch",
    steps: sharedSteps,
    hasSavedProgress: () => false,
    pauseSim: () => {},
    resumeSim: () => {
      // Mark the lab/feature flag that actually started, even if the user switched labs mid-guide.
      if (activeTourFlagId !== null) {
        markSeenTourKey(activeTourFlagId, memorySeen);
        activeTourFlagId = null;
      }
    }
  });

  function cancelPendingOpen() {
    if (pendingRaf !== null) {
      window.cancelAnimationFrame(pendingRaf);
      pendingRaf = null;
    }
  }

  function startSteps(flagId, stepsList) {
    if (!stepsList || !stepsList.length) return;
    if (controller.isActive()) {
      controller.skip();
    }
    sharedSteps.splice(0, sharedSteps.length, ...stepsList);
    activeTourFlagId = String(flagId);
    controller.startTour();
    if (!controller.isActive()) {
      activeTourFlagId = null;
    }
  }

  function enterWorkbench(labId) {
    cancelPendingOpen();
    currentWorkbenchLabId = labId;
    if (helpBtn) helpBtn.classList.remove("hidden");

    if (!hasSeenTourKey(String(labId), memorySeen)) {
      pendingRaf = window.requestAnimationFrame(() => {
        pendingRaf = null;
        if (currentWorkbenchLabId === labId && !controller.isActive()) {
          startSteps(labId, WORKBENCH_TOURS[labId]);
        }
      });
    }
  }

  function maybeShowLab4DeadlockTip() {
    if (currentWorkbenchLabId !== 4) return;
    if (hasSeenTourKey("4dl", memorySeen)) return;
    if (controller.isActive()) return;
    window.requestAnimationFrame(() => {
      if (currentWorkbenchLabId === 4 && !controller.isActive() && !hasSeenTourKey("4dl", memorySeen)) {
        startSteps("4dl", LAB4_DEADLOCK_STEP);
      }
    });
  }

  function exitWorkbench() {
    cancelPendingOpen();
    currentWorkbenchLabId = null;
    if (helpBtn) helpBtn.classList.add("hidden");
    if (controller.isActive()) {
      controller.skip();
    }
  }

  function replayCurrent() {
    if (currentWorkbenchLabId === null) return;
    startSteps(currentWorkbenchLabId, WORKBENCH_TOURS[currentWorkbenchLabId]);
  }

  if (helpBtn) {
    helpBtn.addEventListener("click", replayCurrent);
  }

  return {
    enterWorkbench,
    exitWorkbench,
    replayCurrent,
    maybeShowLab4DeadlockTip,
    isActive: () => controller.isActive()
  };
}
