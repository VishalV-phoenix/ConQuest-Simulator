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
    text: "Each stage breaks something in an AI application. You choose the fix, and the system grows.",
    placement: ["right", "left", "bottom", "top"],
    profiles: ["desktop", "tablet"],
  },
  {
    id: "simulation",
    target: "diagram",
    highlightTargets: ["diagram", "legend"],
    title: "The simulation",
    text: "Two lanes run here: offline document prep and live questions. Dot colours show grounded, wrong, bad-format, cached, or blocked outcomes.",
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
    text: "Drag or scroll to pan in both directions. The mini-map jumps anywhere, and Fit all shows the whole system.",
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
    id: "labs",
    target: "panel",
    title: "Try it mini-labs",
    text: "Small calculators appear after fixes. Change the numbers and watch how chunks, budgets, cost, latency, or MRR respond.",
    placement: ["left", "top", "bottom", "right"],
    before: ensureSidePanelOpen,
    after: restoreSidePanel,
    profiles: ["desktop", "tablet"],
  },
  {
    id: "glossary",
    target: "stages",
    highlightTargets: ["stages", "glossary", "overview-pdf"],
    title: "Stages, Glossary & PDF",
    text: "Revisit finished stages here, browse terms in Glossary, grab the Overview PDF, or press ? to replay this tour.",
    placement: ["right", "bottom", "top", "left"],
    before: ensureStagesDrawerOpen,
    after: restoreStagesDrawer,
    pose: "eyes_open",
    profiles: ["desktop", "tablet"],
  },

  // Phone (3 steps, target null, presentation "docked")
  {
    id: "phone-diagram",
    target: null,
    presentation: "docked",
    title: "The simulation",
    text: "Dots show outcomes across offline prep and live questions while the diagram stays sticky at the top. Swipe to pan, or tap Fit all.",
    placement: ["top"],
    profiles: ["phone"],
  },
  {
    id: "phone-guide",
    target: null,
    presentation: "docked",
    title: "Problems, questions & labs",
    text: "Incidents, multiple-choice fixes, and Try it calculators appear below the diagram. Tap any underlined term to learn it.",
    placement: ["top"],
    profiles: ["phone"],
  },
  {
    id: "phone-menu",
    target: null,
    presentation: "docked",
    title: "Stages, Glossary & help",
    text: "Use the Stage menu to revisit finished stages. Glossary holds unlocked terms, and ? has Overview PDF and this tour.",
    placement: ["top"],
    profiles: ["phone"],
  },
];
