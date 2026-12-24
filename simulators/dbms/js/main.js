import { initThemeToggle } from "/shared/js/theme.js?v=1";
import { InfoDrawer, trapFocusKeydown } from "/shared/js/ui/infoDrawer.js?v=3";
import { concepts } from "./content/concepts.js";
import { LAB1_CONTENT } from "./content/lab1.js";
import { mountLab1 } from "./labs/lab1Transfer.js";
import { mountLab2 } from "./labs/lab2Isolation.js";
import { mountLab3 } from "./labs/lab3Schedule.js";
import { mountLab4 } from "./labs/lab4LockManager.js";
import { mountLab5 } from "./labs/lab5Recovery.js";
import { mountLab6 } from "./labs/lab6Normalize.js";
import { createWorkbenchTour } from "./ui/workbenchTour.js";

const STORAGE_KEY = "cq.dbms.v1";

const LABS = [
  { id: 1, title: "1. Bank transfer (ACID)", implemented: true },
  { id: 2, title: "2. Isolation playground", implemented: true },
  { id: 3, title: "3. Schedule detective", implemented: true },
  { id: 4, title: "4. Lock manager", implemented: true },
  { id: 5, title: "5. Crash & recover", implemented: true },
  { id: 6, title: "6. Normalization", implemented: true }
];

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { activeLab: 1, completedLabs: [], unlockedConcepts: [...LAB1_CONTENT.concepts] };
    const parsed = JSON.parse(raw);
    return {
      activeLab: Number(parsed.activeLab) || 1,
      completedLabs: Array.isArray(parsed.completedLabs) ? parsed.completedLabs : [],
      unlockedConcepts: Array.isArray(parsed.unlockedConcepts) && parsed.unlockedConcepts.length
        ? parsed.unlockedConcepts
        : [...LAB1_CONTENT.concepts]
    };
  } catch {
    return { activeLab: 1, completedLabs: [], unlockedConcepts: [...LAB1_CONTENT.concepts] };
  }
}

function saveProgress(progress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage failures
  }
}

const progress = loadProgress();
const btnLabsMenu = document.getElementById("btn-labs-menu");
const labsPopover = document.getElementById("labs-menu-popover");
const mainEl = document.getElementById("lab-main");
const btnGlossary = document.getElementById("btn-glossary");
const btnReset = document.getElementById("btn-reset");
const glossaryCountEl = document.getElementById("glossary-count");

initThemeToggle(document.getElementById("btn-theme"));
const drawer = new InfoDrawer(concepts);

let activeMount = null;

function renderLabsMenu() {
  labsPopover.innerHTML = "";
  for (const lab of LABS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "labs-menu-item";
    btn.setAttribute("role", "menuitem");
    if (lab.id === progress.activeLab) btn.classList.add("is-active");
    if (!lab.implemented) {
      btn.classList.add("is-soon");
      btn.disabled = true;
    }

    const title = document.createElement("span");
    title.textContent = lab.title;
    btn.appendChild(title);

    if (!lab.implemented) {
      const badge = document.createElement("span");
      badge.className = "lab-tab-badge";
      badge.textContent = lab.phase;
      btn.appendChild(badge);
    } else if (progress.completedLabs.includes(lab.id)) {
      const badge = document.createElement("span");
      badge.className = "lab-tab-badge is-done";
      badge.textContent = "Done";
      btn.appendChild(badge);
    }

    if (lab.implemented) {
      btn.addEventListener("click", () => {
        closeLabsMenu();
        selectLab(lab.id);
      });
    }
    labsPopover.appendChild(btn);
  }

  const divider = document.createElement("div");
  divider.className = "labs-menu-divider";
  divider.setAttribute("role", "separator");
  labsPopover.appendChild(divider);

  const resetItem = document.createElement("button");
  resetItem.type = "button";
  resetItem.className = "labs-menu-item labs-menu-reset";
  resetItem.setAttribute("role", "menuitem");
  resetItem.textContent = "Reset progress";
  resetItem.addEventListener("click", () => {
    closeLabsMenu({ restoreFocus: false });
    resetProgress();
  });
  labsPopover.appendChild(resetItem);
}

function isLabsMenuOpen() {
  return !labsPopover.classList.contains("hidden");
}

function getLabsMenuItems() {
  return [...labsPopover.querySelectorAll('[role="menuitem"]:not([disabled])')];
}

function openLabsMenu() {
  renderLabsMenu();
  labsPopover.classList.remove("hidden");
  btnLabsMenu.setAttribute("aria-expanded", "true");
  const activeItem = labsPopover.querySelector('[role="menuitem"].is-active:not([disabled])');
  (activeItem || getLabsMenuItems()[0])?.focus();
}

function closeLabsMenu({ restoreFocus = false } = {}) {
  if (!isLabsMenuOpen()) return;
  labsPopover.classList.add("hidden");
  btnLabsMenu.setAttribute("aria-expanded", "false");
  if (restoreFocus) {
    btnLabsMenu.focus();
  }
}

function resetProgress() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
  progress.activeLab = 1;
  progress.completedLabs = [];
  progress.unlockedConcepts = [...LAB1_CONTENT.concepts];
  saveProgress(progress);
  updateGlossaryCount();
  selectLab(1);
}

btnReset?.addEventListener("click", resetProgress);

btnLabsMenu.addEventListener("click", (e) => {
  e.stopPropagation();
  if (isLabsMenuOpen()) closeLabsMenu({ restoreFocus: true });
  else openLabsMenu();
});

document.addEventListener("click", (e) => {
  if (isLabsMenuOpen() && !labsPopover.contains(e.target) && e.target !== btnLabsMenu) {
    closeLabsMenu();
  }
});

document.addEventListener("keydown", (e) => {
  if (!isLabsMenuOpen()) return;
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    closeLabsMenu({ restoreFocus: true });
    return;
  }
  const items = getLabsMenuItems();
  if (!items.length) return;
  const idx = items.indexOf(document.activeElement);
  if (e.key === "ArrowDown") {
    e.preventDefault();
    items[(idx + 1) % items.length].focus();
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    items[(idx - 1 + items.length) % items.length].focus();
  } else if (e.key === "Home") {
    e.preventDefault();
    items[0].focus();
  } else if (e.key === "End") {
    e.preventDefault();
    items[items.length - 1].focus();
  } else if (e.key === "Tab") {
    trapFocusKeydown(labsPopover, e);
  }
});

function updateGlossaryCount() {
  glossaryCountEl.textContent = String(progress.unlockedConcepts.length);
}

function openConcept(id) {
  if (!id || !concepts[id]) return;
  if (!progress.unlockedConcepts.includes(id)) {
    progress.unlockedConcepts.push(id);
    saveProgress(progress);
    updateGlossaryCount();
  }
  drawer.openConcept(id);
}

// Click native .term-chip button (or legacy .term-info-btn) to open glossary card
mainEl.addEventListener("click", (e) => {
  const chip = e.target.closest(".term-chip, .term-info-btn");
  if (chip) {
    const id = chip.dataset.conceptId || chip.parentElement?.querySelector(".term-info-btn")?.dataset.conceptId;
    if (id) {
      e.stopPropagation();
      openConcept(id);
    }
  }
});

function markLabCompleted(labId) {
  if (!progress.completedLabs.includes(labId)) {
    progress.completedLabs.push(labId);
    saveProgress(progress);
    renderLabsMenu();
  }
}

function selectLab(labId) {
  workbenchTour.exitWorkbench();
  if (activeMount) {
    activeMount.destroy?.();
    activeMount = null;
  }

  progress.activeLab = labId;
  saveProgress(progress);
  renderLabsMenu();

  const tourHooks = {
    onEnterWorkbench: () => workbenchTour.enterWorkbench(labId),
    onExitWorkbench: () => workbenchTour.exitWorkbench()
  };

  if (labId === 1) {
    activeMount = mountLab1({
      mainEl,
      concepts,
      onCompleteLab: markLabCompleted,
      ...tourHooks,
      onGoLab2: () => {
        selectLab(2);
      }
    });
  } else if (labId === 2) {
    activeMount = mountLab2({
      mainEl,
      concepts,
      onCompleteLab: markLabCompleted,
      ...tourHooks
    });
  } else if (labId === 3) {
    activeMount = mountLab3({
      mainEl,
      concepts,
      onCompleteLab: markLabCompleted,
      ...tourHooks
    });
  } else if (labId === 4) {
    activeMount = mountLab4({
      mainEl,
      concepts,
      onCompleteLab: markLabCompleted,
      onDeadlockSelected: () => workbenchTour.maybeShowLab4DeadlockTip(),
      ...tourHooks
    });
  } else if (labId === 5) {
    activeMount = mountLab5({
      mainEl,
      concepts,
      onCompleteLab: markLabCompleted,
      ...tourHooks
    });
  } else if (labId === 6) {
    activeMount = mountLab6({
      mainEl,
      concepts,
      onCompleteLab: markLabCompleted,
      ...tourHooks
    });
  }
}

const workbenchTour = createWorkbenchTour({
  helpBtn: document.getElementById("btn-help")
});

btnGlossary.addEventListener("click", () => {
  drawer.openGlossary(progress.unlockedConcepts);
});

try {
  updateGlossaryCount();
  const initialLab = LABS.some((l) => l.id === progress.activeLab && l.implemented) ? progress.activeLab : 1;
  selectLab(initialLab);
  window.__cqSimLoaded = true;
} catch (err) {
  console.error(err);
  const errEl = document.getElementById("sim-load-error");
  if (errEl) errEl.hidden = false;
}
