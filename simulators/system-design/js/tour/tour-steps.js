function isElementVisible(el) {
  if (!el) return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function ensureSidePanelOpen(ctx) {
  const panel = document.querySelector('[data-tour="panel"]');
  const expandBtn = document.getElementById("btn-expand-panel");
  if (panel && !isElementVisible(panel) && expandBtn && isElementVisible(expandBtn)) {
    ctx.restoredSidePanel = true;
    expandBtn.click();
  }
}

function restoreSidePanel(ctx) {
  if (!ctx || !ctx.restoredSidePanel) return;
  const panel = document.querySelector('[data-tour="panel"]');
  const toggleBtn = document.getElementById("btn-toggle-panel");
  if (panel && isElementVisible(panel) && toggleBtn && isElementVisible(toggleBtn)) {
    toggleBtn.click();
  }
  ctx.restoredSidePanel = false;
}

function ensureStagesDrawerOpen(ctx) {
  const stages = document.querySelector('[data-tour="stages"]');
  const expandBtn = document.getElementById("btn-expand-timeline");
  if (stages && !isElementVisible(stages) && expandBtn && isElementVisible(expandBtn)) {
    ctx.restoredStagesDrawer = true;
    expandBtn.click();
  }
}

function restoreStagesDrawer(ctx) {
  if (!ctx || !ctx.restoredStagesDrawer) return;
  const stages = document.querySelector('[data-tour="stages"]');
  const toggleBtn = document.getElementById("btn-toggle-timeline");
  if (stages && isElementVisible(stages) && toggleBtn && isElementVisible(toggleBtn)) {
    toggleBtn.click();
  }
  ctx.restoredStagesDrawer = false;
}

export const TOUR_STEPS = [
  // Desktop and tablet (6 steps)
  {
    id: "welcome",
    target: null,
    title: "Welcome!",
    text: "Each stage breaks something in a real system. You choose the fix, and the architecture grows.",
    placement: ["right", "left", "bottom", "top"],
    profiles: ["desktop", "tablet"],
  },
  {
    id: "simulation",
    target: "diagram",
    highlightTargets: ["diagram", "legend"],
    title: "The simulation",
    text: "Dots are requests flowing through the system. Watch their colours and the status badges to see what is healthy and what is failing.",
    placement: ["right", "left", "bottom", "top"],
    before: ensureSidePanelOpen,
    after: restoreSidePanel,
    profiles: ["desktop", "tablet"],
  },
  {
    id: "navigation",
    target: "minimap",
    fallbackTarget: "fit-all",
    title: "Moving around",
    text: "Drag or scroll sideways to explore. The mini-map jumps anywhere, and Fit all shows the whole system.",
    placement: ["top", "right", "left", "bottom"],
    profiles: ["desktop", "tablet"],
  },
  {
    id: "panel",
    target: "panel",
    title: "Incidents and questions",
    text: "Here you see what went wrong, then pick the fix. Tap \u24D8 on any underlined term to learn it.",
    placement: ["left", "top", "bottom", "right"],
    before: ensureSidePanelOpen,
    after: restoreSidePanel,
    profiles: ["desktop", "tablet"],
  },
  {
    id: "stages",
    target: "stages",
    title: "Your progress",
    text: "Finished stages stay here. Open one to replay its problem and review its concepts.",
    placement: ["right", "bottom", "top", "left"],
    before: ensureStagesDrawerOpen,
    after: restoreStagesDrawer,
    profiles: ["desktop", "tablet"],
  },
  {
    id: "glossary",
    target: "glossary",
    title: "Glossary and help",
    text: "Every concept you unlock is saved in the Glossary, and ? replays this tour. Grab the Overview PDF for offline reading.",
    placement: ["bottom", "left", "right", "top"],
    pose: "eyes_open",
    profiles: ["desktop", "tablet"],
  },

  // Phone (3 steps, target null, presentation "docked")
  {
    id: "phone-diagram",
    target: null,
    presentation: "docked",
    title: "The simulation",
    text: "Dots are requests. Swipe the diagram to pan, and tap Fit all for an overview.",
    placement: ["top"],
    profiles: ["phone"],
  },
  {
    id: "phone-guide",
    target: null,
    presentation: "docked",
    title: "Problems and questions",
    text: "The diagram stays at the top while you answer. Problems and questions appear below it. Tap an underlined term to learn it.",
    placement: ["top"],
    profiles: ["phone"],
  },
  {
    id: "phone-menu",
    target: null,
    presentation: "docked",
    title: "Stages, Glossary & help",
    text: "Use the Stage menu to revisit finished stages. Glossary holds every concept you unlock, and ? replays this tour.",
    placement: ["top"],
    profiles: ["phone"],
  },
];
