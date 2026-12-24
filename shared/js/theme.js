export const THEME_STORAGE_KEY = "cq.theme";

function getSystemTheme() {
  try {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

export function getSavedTheme() {
  try {
    const t = localStorage.getItem(THEME_STORAGE_KEY);
    return t === "light" || t === "dark" ? t : null;
  } catch {
    return null;
  }
}

export function getTheme() {
  const attr = document.documentElement.dataset.theme;
  if (attr === "light" || attr === "dark") return attr;
  return getSavedTheme() || getSystemTheme();
}

export function applyTheme(theme) {
  const resolved = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  window.dispatchEvent(new CustomEvent("cq-theme-change", { detail: { theme: resolved } }));
  return resolved;
}

export function initThemeToggle(btnEl, onChange) {
  const syncButton = (theme) => {
    if (!btnEl) return;
    const next = theme === "dark" ? "light" : "dark";
    btnEl.setAttribute("aria-label", `Switch to ${next} mode`);
    btnEl.title = `Switch to ${next} mode`;
    btnEl.setAttribute("aria-pressed", String(theme === "dark"));
  };

  const current = applyTheme(getTheme());
  syncButton(current);

  if (btnEl) {
    btnEl.addEventListener("click", () => {
      const next = getTheme() === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors (e.g. private browsing / blocked storage)
      }
      const resolved = applyTheme(next);
      syncButton(resolved);
      if (typeof onChange === "function") onChange(resolved);
    });
  }

  try {
    const mql = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)");
    if (mql && typeof mql.addEventListener === "function") {
      mql.addEventListener("change", (e) => {
        if (getSavedTheme()) return;
        const resolved = applyTheme(e.matches ? "dark" : "light");
        syncButton(resolved);
        if (typeof onChange === "function") onChange(resolved);
      });
    }
  } catch {
    // Ignore matchMedia errors
  }
}
