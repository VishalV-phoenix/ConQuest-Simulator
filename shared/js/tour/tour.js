const DEFAULT_STORAGE_KEY = "cq.sd.tourSeen";
const VIEWPORT_PAD = 12;
const RING_PAD = 4;
const MASCOT_DESKTOP_SIZE = 72;
const MASCOT_OVERLAP = 20;
const TAN_30 = Math.tan((30 * Math.PI) / 180);

export function getLayoutMode(width = window.innerWidth) {
  if (width < 700) return "phone";
  if (width < 1100) return "tablet";
  return "desktop";
}

function readSeenFlag(key) {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeSeenFlag(key) {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Ignore storage errors (private mode / blocked quota)
  }
}

function isElementVisible(el) {
  if (!el) return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function getHighlightElements(step) {
  if (!step || !step.target) return [];
  const names = Array.isArray(step.highlightTargets) && step.highlightTargets.length
    ? step.highlightTargets
    : [step.target];
  const els = [];
  for (const name of names) {
    const el = document.querySelector(`[data-tour="${name}"]`);
    if (el && isElementVisible(el)) {
      els.push(el);
    }
  }
  if (!els.length && step.fallbackTarget) {
    const fb = document.querySelector(`[data-tour="${step.fallbackTarget}"]`);
    if (fb && isElementVisible(fb)) {
      els.push(fb);
    }
  }
  return els;
}

function getUnionRect(elements) {
  if (!elements.length) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;

  for (const el of elements) {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    left = Math.min(left, r.left);
    top = Math.min(top, r.top);
    right = Math.max(right, r.right);
    bottom = Math.max(bottom, r.bottom);
  }

  if (!Number.isFinite(left)) return null;
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  };
}

function clamp(val, min, max) {
  if (max < min) return min;
  return Math.max(min, Math.min(max, val));
}

function rectsOverlap(a, b) {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

function selectMascotSpec(step, cardRect, targetRect, placedEdge, isDocked) {
  if (isDocked || !targetRect) {
    return {
      src: "/assets/mascots/cloud_mascot.webp",
      width: 180,
      height: 118,
      edge: isDocked ? "inline" : null,
      mirrored: false,
    };
  }

  if (step.pose === "eyes_open") {
    return {
      src: "/assets/mascots/cloud_eyes_open.webp",
      width: 180,
      height: 159,
      edge: placedEdge || "top",
      mirrored: false,
    };
  }

  const cardCx = (cardRect.left + cardRect.right) / 2;
  const cardCy = (cardRect.top + cardRect.bottom) / 2;
  const targetCx = (targetRect.left + targetRect.right) / 2;
  const targetCy = (targetRect.top + targetRect.bottom) / 2;

  const dx = targetCx - cardCx;
  const dy = targetCy - cardCy;

  if (Math.abs(dy) <= Math.abs(dx) * TAN_30 && (dx !== 0 || dy !== 0)) {
    return {
      src: dx >= 0 ? "/assets/mascots/cloud_pointing_right.webp" : "/assets/mascots/cloud_pointing_left.webp",
      width: 180,
      height: dx >= 0 ? 128 : 137,
      edge: placedEdge || (dx >= 0 ? "right" : "left"),
      mirrored: false,
    };
  }

  if (dy < 0) {
    return {
      src: "/assets/mascots/cloud_pointing_top_left.webp",
      width: 180,
      height: 170,
      edge: placedEdge || "top",
      mirrored: dx > 0,
    };
  }

  return {
    src: "/assets/mascots/cloud_pointing_down_right.webp",
    width: 180,
    height: 124,
    edge: placedEdge || "bottom",
    mirrored: dx < 0,
  };
}

let controller = null;

export function initTour(deps = {}) {
  if (controller) return controller;

  const storageKey = deps.storageKey || DEFAULT_STORAGE_KEY;
  const allSteps = Array.isArray(deps.steps) ? deps.steps : [];
  let memorySeen = false;
  let active = false;
  let activeProfile = null;
  let steps = [];
  let currentIndex = 0;
  let stepCtx = {};
  let previousFocus = null;
  let repositionTimer = null;
  let targetObserver = null;

  let dimEl = null;
  let highlightEl = null;
  let cardEl = null;
  let stepCounterEl = null;
  let titleEl = null;
  let textEl = null;
  let headerSlotEl = null;
  let mascotEl = null;
  let backBtn = null;
  let skipBtn = null;
  let nextBtn = null;

  function buildElements() {
    dimEl = document.createElement("div");
    dimEl.className = "tour-backdrop-dim hidden";
    dimEl.setAttribute("aria-hidden", "true");

    highlightEl = document.createElement("div");
    highlightEl.className = "tour-highlight hidden";
    highlightEl.setAttribute("aria-hidden", "true");

    cardEl = document.createElement("div");
    cardEl.className = "tour-card hidden";
    cardEl.setAttribute("role", "dialog");
    cardEl.setAttribute("aria-modal", "false");
    cardEl.setAttribute("aria-labelledby", "tour-card-title");

    mascotEl = document.createElement("img");
    mascotEl.className = "tour-mascot";
    mascotEl.width = 180;
    mascotEl.height = 118;
    mascotEl.alt = "";
    mascotEl.setAttribute("aria-hidden", "true");

    const bodyEl = document.createElement("div");
    bodyEl.className = "tour-card-body";

    headerSlotEl = document.createElement("div");
    headerSlotEl.className = "tour-card-header-slot";

    const metaEl = document.createElement("div");
    metaEl.className = "tour-card-meta";

    stepCounterEl = document.createElement("span");
    stepCounterEl.className = "tour-step-counter";
    stepCounterEl.setAttribute("aria-live", "polite");
    stepCounterEl.setAttribute("aria-atomic", "true");

    metaEl.appendChild(stepCounterEl);

    titleEl = document.createElement("h3");
    titleEl.id = "tour-card-title";
    titleEl.className = "tour-card-title";

    textEl = document.createElement("p");
    textEl.className = "tour-card-text";

    const actionsEl = document.createElement("div");
    actionsEl.className = "tour-card-actions";

    skipBtn = document.createElement("button");
    skipBtn.type = "button";
    skipBtn.className = "tour-btn tour-btn-skip";
    skipBtn.textContent = "Skip";
    skipBtn.addEventListener("click", () => skip());

    const navEl = document.createElement("div");
    navEl.className = "tour-card-nav";

    backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "tour-btn tour-btn-back";
    backBtn.textContent = "Back";
    backBtn.addEventListener("click", () => back());

    nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "tour-btn tour-btn-next";
    nextBtn.textContent = "Next";
    nextBtn.addEventListener("click", () => next());

    navEl.appendChild(backBtn);
    navEl.appendChild(nextBtn);
    actionsEl.appendChild(skipBtn);
    actionsEl.appendChild(navEl);

    bodyEl.appendChild(metaEl);
    bodyEl.appendChild(headerSlotEl);
    bodyEl.appendChild(titleEl);
    bodyEl.appendChild(textEl);
    bodyEl.appendChild(actionsEl);

    cardEl.appendChild(mascotEl);
    cardEl.appendChild(bodyEl);

    document.body.appendChild(dimEl);
    document.body.appendChild(highlightEl);
    document.body.appendChild(cardEl);
  }

  function filterStepsForProfile(profile) {
    const candidates = allSteps.filter((s) => s.profiles.includes(profile));
    return candidates.filter((step) => {
      if (!step.target) return true;
      const direct = document.querySelector(`[data-tour="${step.target}"]`);
      const fallback = step.fallbackTarget
        ? document.querySelector(`[data-tour="${step.fallbackTarget}"]`)
        : null;
      if (!direct && !fallback) return false;
      if (isElementVisible(direct) || isElementVisible(fallback)) return true;

      if (typeof step.before === "function") {
        const probeCtx = {};
        step.before(probeCtx);
        const visibleAfterBefore = isElementVisible(direct) || isElementVisible(fallback);
        if (typeof step.after === "function") {
          step.after(probeCtx);
        }
        return visibleAfterBefore;
      }

      return false;
    });
  }

  function clearTargetObserver() {
    if (targetObserver) {
      targetObserver.disconnect();
      targetObserver = null;
    }
  }

  function clearRepositionTimer() {
    if (repositionTimer !== null) {
      window.clearTimeout(repositionTimer);
      repositionTimer = null;
    }
  }

  function attachMascot(spec, isDocked) {
    mascotEl.className = "tour-mascot";
    if (!spec || !spec.src) {
      mascotEl.classList.add("hidden");
      return;
    }

    if (mascotEl.getAttribute("src") !== spec.src) {
      mascotEl.setAttribute("src", spec.src);
    }
    if (spec.width && spec.height) {
      mascotEl.width = spec.width;
      mascotEl.height = spec.height;
    }
    mascotEl.classList.remove("hidden");

    if (isDocked) {
      if (mascotEl.parentElement !== headerSlotEl) {
        headerSlotEl.appendChild(mascotEl);
      }
      return;
    }

    if (mascotEl.parentElement !== cardEl) {
      cardEl.insertBefore(mascotEl, cardEl.firstChild);
    }

    if (spec.edge) {
      mascotEl.classList.add(`tour-mascot-${spec.edge}`);
    } else {
      mascotEl.classList.add("tour-mascot-top");
    }

    if (spec.mirrored) {
      mascotEl.classList.add("tour-mascot-mirrored");
    }
  }

  function placeDockedCard() {
    cardEl.classList.add("is-docked");
    cardEl.style.left = "";
    cardEl.style.right = "";
    cardEl.style.top = "";
    cardEl.style.width = "";
    cardEl.style.bottom = "calc(12px + env(safe-area-inset-bottom, 0px))";
  }

  function placeCenteredCard() {
    cardEl.classList.remove("is-docked");
    cardEl.style.bottom = "";
    cardEl.style.right = "";
    cardEl.style.width = "";

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardRect = cardEl.getBoundingClientRect();
    const left = clamp(Math.round((vw - cardRect.width) / 2), VIEWPORT_PAD, vw - VIEWPORT_PAD - cardRect.width);
    const top = clamp(Math.round((vh - cardRect.height) / 2), VIEWPORT_PAD, vh - VIEWPORT_PAD - cardRect.height);
    cardEl.style.left = `${left}px`;
    cardEl.style.top = `${top}px`;
  }

  function tryPlaceSide(side, targetRect, cardH, defaultWidth, strictOffset) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const targetCx = (targetRect.left + targetRect.right) / 2;
    const targetCy = (targetRect.top + targetRect.bottom) / 2;
    const mascotProtrude = MASCOT_DESKTOP_SIZE - MASCOT_OVERLAP;
    const gapWithMascot = RING_PAD + 4 + mascotProtrude;
    const compactGap = RING_PAD + 8;

    let cardW = defaultWidth;
    const offset = strictOffset ? gapWithMascot : compactGap;

    if (side === "right" || side === "left") {
      const sideSpace = side === "right"
        ? vw - VIEWPORT_PAD - targetRect.right
        : targetRect.left - VIEWPORT_PAD;
      if (sideSpace < 230) return null;
      if (sideSpace < defaultWidth + offset) {
        const fitted = sideSpace - offset;
        if (fitted >= 240) {
          cardW = Math.min(defaultWidth, fitted);
        } else if (!strictOffset && sideSpace - compactGap >= 230) {
          cardW = Math.min(defaultWidth, sideSpace - compactGap);
        } else {
          return null;
        }
      }
    }

    cardEl.style.width = `${Math.round(cardW)}px`;
    const measured = cardEl.getBoundingClientRect();
    const h = measured.height || cardH;
    const w = measured.width || cardW;

    let left = 0;
    let top = 0;

    if (side === "right") {
      left = targetRect.right + offset;
      top = clamp(targetCy - h / 2, VIEWPORT_PAD, vh - VIEWPORT_PAD - h);
    } else if (side === "left") {
      left = targetRect.left - offset - w;
      top = clamp(targetCy - h / 2, VIEWPORT_PAD, vh - VIEWPORT_PAD - h);
    } else if (side === "bottom") {
      left = clamp(targetCx - w / 2, VIEWPORT_PAD, vw - VIEWPORT_PAD - w);
      top = targetRect.bottom + offset;
    } else {
      left = clamp(targetCx - w / 2, VIEWPORT_PAD, vw - VIEWPORT_PAD - w);
      top = targetRect.top - offset - h;
    }

    const candidate = {
      left,
      top,
      right: left + w,
      bottom: top + h,
      width: w,
      height: h,
    };

    const fitsViewport =
      candidate.left >= VIEWPORT_PAD - 1 &&
      candidate.top >= VIEWPORT_PAD - 1 &&
      candidate.right <= vw - VIEWPORT_PAD + 1 &&
      candidate.bottom <= vh - VIEWPORT_PAD + 1;

    if (!fitsViewport) return null;
    if (rectsOverlap(candidate, targetRect)) return null;

    const facingEdgeMap = {
      right: "left",
      left: "right",
      bottom: "top",
      top: "bottom",
    };

    return {
      rect: candidate,
      edge: facingEdgeMap[side],
    };
  }

  function positionCurrentStep() {
    if (!active) return;
    const step = steps[currentIndex];
    if (!step) return;

    const profile = getLayoutMode();
    cardEl.classList.toggle("is-phone", profile === "phone");

    const isDocked = profile === "phone" || step.presentation === "docked";

    if (isDocked) {
      highlightEl.classList.add("hidden");
      dimEl.classList.remove("hidden");
      const spec = selectMascotSpec(step, null, null, null, true);
      attachMascot(spec, true);
      placeDockedCard();
      return;
    }

    cardEl.classList.remove("is-docked");
    cardEl.style.bottom = "";
    cardEl.style.right = "";

    if (!step.target) {
      highlightEl.classList.add("hidden");
      dimEl.classList.remove("hidden");
      const spec = selectMascotSpec(step, null, null, null, false);
      attachMascot(spec, false);
      placeCenteredCard();
      return;
    }

    const highlightEls = getHighlightElements(step);
    const targetRect = getUnionRect(highlightEls);

    if (!targetRect) {
      highlightEl.classList.add("hidden");
      dimEl.classList.remove("hidden");
      const spec = selectMascotSpec(step, null, null, null, false);
      attachMascot(spec, false);
      placeCenteredCard();
      return;
    }

    dimEl.classList.add("hidden");
    highlightEl.classList.remove("hidden");
    highlightEl.style.left = `${Math.round(targetRect.left - RING_PAD)}px`;
    highlightEl.style.top = `${Math.round(targetRect.top - RING_PAD)}px`;
    highlightEl.style.width = `${Math.round(targetRect.width + RING_PAD * 2)}px`;
    highlightEl.style.height = `${Math.round(targetRect.height + RING_PAD * 2)}px`;

    const order = Array.isArray(step.placement) && step.placement.length
      ? step.placement
      : ["right", "left", "bottom", "top"];

    const defaultWidth = 296;
    cardEl.style.width = `${defaultWidth}px`;
    const initialHeight = cardEl.getBoundingClientRect().height || 190;

    let chosen = null;
    for (const side of order) {
      chosen = tryPlaceSide(side, targetRect, initialHeight, defaultWidth, true);
      if (chosen) break;
    }
    if (!chosen) {
      for (const side of order) {
        chosen = tryPlaceSide(side, targetRect, initialHeight, defaultWidth, false);
        if (chosen) break;
      }
    }

    if (chosen) {
      cardEl.style.width = `${Math.round(chosen.rect.width)}px`;
      cardEl.style.left = `${Math.round(chosen.rect.left)}px`;
      cardEl.style.top = `${Math.round(chosen.rect.top)}px`;
      const spec = selectMascotSpec(step, chosen.rect, targetRect, chosen.edge, false);
      attachMascot(spec, false);
    } else {
      const spec = selectMascotSpec(step, cardEl.getBoundingClientRect(), targetRect, "top", false);
      attachMascot(spec, false);
      placeCenteredCard();
    }
  }

  function observeStepTarget(step) {
    clearTargetObserver();
    if (!step || !step.target || typeof ResizeObserver !== "function") return;
    const els = getHighlightElements(step);
    if (!els.length) return;
    targetObserver = new ResizeObserver(() => {
      positionCurrentStep();
    });
    for (const el of els) {
      targetObserver.observe(el);
    }
  }

  function runAfterCurrentStep() {
    const step = steps[currentIndex];
    if (step && typeof step.after === "function") {
      step.after(stepCtx);
    }
    stepCtx = {};
  }

  function renderCurrentStep(shouldFocusNext = false) {
    clearRepositionTimer();
    const step = steps[currentIndex];
    if (!step) return;

    stepCtx = {};
    if (typeof step.before === "function") {
      step.before(stepCtx);
    }

    stepCounterEl.textContent = `Step ${currentIndex + 1} of ${steps.length}`;
    titleEl.textContent = step.title;
    textEl.textContent = step.text;

    backBtn.disabled = currentIndex === 0;
    nextBtn.textContent = currentIndex === steps.length - 1 ? "Finish" : "Next";

    cardEl.classList.remove("hidden");
    observeStepTarget(step);
    positionCurrentStep();

    repositionTimer = window.setTimeout(() => {
      observeStepTarget(step);
      positionCurrentStep();
    }, 250);

    if (shouldFocusNext) {
      nextBtn.focus();
    }
  }

  function closeTour() {
    if (!active) return;
    clearRepositionTimer();
    clearTargetObserver();
    runAfterCurrentStep();

    active = false;
    activeProfile = null;
    memorySeen = true;
    writeSeenFlag(storageKey);

    dimEl.classList.add("hidden");
    highlightEl.classList.add("hidden");
    cardEl.classList.add("hidden");
    cardEl.style.left = "";
    cardEl.style.top = "";
    cardEl.style.bottom = "";
    cardEl.style.width = "";

    window.removeEventListener("resize", handleResize);
    window.removeEventListener("scroll", handleScroll, true);
    document.removeEventListener("keydown", handleKeyDown, true);

    if (previousFocus && typeof previousFocus.focus === "function" && document.contains(previousFocus)) {
      previousFocus.focus();
    }
    previousFocus = null;

    if (typeof deps.resumeSim === "function") {
      deps.resumeSim();
    }
  }

  function handleResize() {
    if (!active) return;
    const nextProfile = getLayoutMode();
    if (nextProfile !== activeProfile) {
      runAfterCurrentStep();
      activeProfile = nextProfile;
      steps = filterStepsForProfile(activeProfile);
      if (!steps.length) {
        closeTour();
        return;
      }
      currentIndex = clamp(currentIndex, 0, steps.length - 1);
      renderCurrentStep(false);
      return;
    }
    positionCurrentStep();
  }

  function handleScroll() {
    if (!active) return;
    positionCurrentStep();
  }

  function handleKeyDown(e) {
    if (!active) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      skip();
      return;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      e.stopPropagation();
      next();
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      e.stopPropagation();
      back();
      return;
    }
    if (e.key === "Tab") {
      const focusables = [...cardEl.querySelectorAll("button:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])")];
      if (!focusables.length) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!cardEl.contains(e.target)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
        return;
      }
      if (e.shiftKey && e.target === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && e.target === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    if (e.key === "Enter") {
      const target = e.target;
      if (target && cardEl.contains(target) && target.tagName === "BUTTON") {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      next();
    }
  }

  function startTour() {
    if (active) return;
    if (!cardEl) buildElements();

    activeProfile = getLayoutMode();
    steps = filterStepsForProfile(activeProfile);
    if (!steps.length) return;

    previousFocus = document.activeElement;
    active = true;
    currentIndex = 0;

    if (typeof deps.pauseSim === "function") {
      deps.pauseSim();
    }

    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", handleScroll, true);
    document.addEventListener("keydown", handleKeyDown, true);

    renderCurrentStep(true);
  }

  function next() {
    if (!active) return;
    if (currentIndex >= steps.length - 1) {
      finish();
      return;
    }
    runAfterCurrentStep();
    currentIndex += 1;
    renderCurrentStep(false);
  }

  function back() {
    if (!active || currentIndex <= 0) return;
    runAfterCurrentStep();
    currentIndex -= 1;
    renderCurrentStep(false);
  }

  function skip() {
    closeTour();
  }

  function finish() {
    closeTour();
  }

  function shouldAutoStart() {
    if (memorySeen || readSeenFlag(storageKey)) return false;
    if (typeof deps.hasSavedProgress === "function" && deps.hasSavedProgress()) {
      return false;
    }
    return true;
  }

  controller = {
    startTour,
    next,
    back,
    skip,
    finish,
    shouldAutoStart,
    isActive: () => active,
  };

  return controller;
}
