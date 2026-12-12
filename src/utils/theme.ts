export type ThemeMode = "light" | "dark";

const SESSION_THEME_KEY = "mieco_theme_session";
const LEGACY_KEYS = ["mieco_theme", "mieco_report_theme"];

function clearLegacyThemeKeys(): void {
  try {
    if (typeof localStorage !== "undefined") {
      for (const key of LEGACY_KEYS) {
        localStorage.removeItem(key);
      }
    }
  } catch {}
}

export function getSystemTheme(): ThemeMode {
  try {
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    ) {
      return "dark";
    }
  } catch {}
  return "light";
}

export function getInitialTheme(): ThemeMode {
  clearLegacyThemeKeys();
  try {
    const override =
      typeof sessionStorage !== "undefined" ? sessionStorage.getItem(SESSION_THEME_KEY) : null;
    if (override === "dark" || override === "light") {
      return override;
    }
  } catch {}
  return getSystemTheme();
}

export function applyTheme(theme: ThemeMode, isManualOverride = false): void {
  clearLegacyThemeKeys();
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", theme);
  }
  if (isManualOverride) {
    try {
      if (typeof sessionStorage !== "undefined") {
        if (theme === getSystemTheme()) {
          sessionStorage.removeItem(SESSION_THEME_KEY);
        } else {
          sessionStorage.setItem(SESSION_THEME_KEY, theme);
        }
      }
    } catch {}
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("mieco-theme-change", { detail: theme }));
  }
}

export function subscribeSystemTheme(onChange: (theme: ThemeMode) => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mql = window.matchMedia("(prefers-color-scheme: dark)");
  const handler = (event: MediaQueryListEvent | MediaQueryList) => {
    const next: ThemeMode = event.matches ? "dark" : "light";
    try {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.removeItem(SESSION_THEME_KEY);
      }
    } catch {}
    applyTheme(next, false);
    onChange(next);
  };
  if (typeof mql.addEventListener === "function") {
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }
  if (typeof mql.addListener === "function") {
    mql.addListener(handler);
    return () => mql.removeListener(handler);
  }
  return () => {};
}
