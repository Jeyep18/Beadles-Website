import { useCallback, useSyncExternalStore } from "react";

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

const STORAGE_KEY = "beadle-theme";
const LIGHT_THEME_COLOR = "#f7f8fa";
const DARK_THEME_COLOR = "#13151b";

const listeners = new Set<() => void>();
let mediaQuery: MediaQueryList | null = null;
let mediaListenerAttached = false;
let transitionTimerFrameA: number | null = null;
let transitionTimerFrameB: number | null = null;

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

function getSystemDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference === "light" || preference === "dark") {
    return preference;
  }
  return getSystemDark() ? "dark" : "light";
}

function cancelTransitionRestore() {
  if (typeof window === "undefined" || typeof window.cancelAnimationFrame !== "function") {
    return;
  }
  if (transitionTimerFrameA !== null) {
    window.cancelAnimationFrame(transitionTimerFrameA);
    transitionTimerFrameA = null;
  }
  if (transitionTimerFrameB !== null) {
    window.cancelAnimationFrame(transitionTimerFrameB);
    transitionTimerFrameB = null;
  }
}

function applyTheme(resolved: ResolvedTheme, suppressTransitions: boolean) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (suppressTransitions) {
    cancelTransitionRestore();
    root.classList.add("no-transitions");
  }
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute(
      "content",
      resolved === "dark" ? DARK_THEME_COLOR : LIGHT_THEME_COLOR,
    );
  }

  if (suppressTransitions) {
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      transitionTimerFrameA = window.requestAnimationFrame(() => {
        transitionTimerFrameA = null;
        transitionTimerFrameB = window.requestAnimationFrame(() => {
          transitionTimerFrameB = null;
          root.classList.remove("no-transitions");
        });
      });
    } else {
      root.classList.remove("no-transitions");
    }
  }
}

function handleMediaChange() {
  if (getThemePreference() !== "system") return;
  applyTheme(resolveTheme("system"), false);
  notify();
}

function attachMediaListener() {
  if (mediaListenerAttached) return;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return;
  }
  mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  mediaQuery.addEventListener?.("change", handleMediaChange);
  mediaListenerAttached = true;
}

export function getThemePreference(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") {
      return raw;
    }
  } catch {
    /* restricted storage */
  }
  return "system";
}

export function setThemePreference(pref: ThemePreference): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, pref);
    } catch {
      /* restricted storage */
    }
  }
  attachMediaListener();
  applyTheme(resolveTheme(pref), true);
  notify();
}

export function initTheme(): void {
  attachMediaListener();
  applyTheme(resolveTheme(getThemePreference()), false);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getResolvedSnapshot(): ResolvedTheme {
  return resolveTheme(getThemePreference());
}

export function useTheme() {
  const preference = useSyncExternalStore(
    subscribe,
    getThemePreference,
    () => "system" as const,
  );
  const resolvedTheme = useSyncExternalStore(
    subscribe,
    getResolvedSnapshot,
    () => "light" as const,
  );

  const toggle = useCallback(() => {
    setThemePreference(resolveTheme(getThemePreference()) === "dark" ? "light" : "dark");
  }, []);

  return {
    preference,
    resolvedTheme,
    setThemePreference,
    toggle,
  };
}
