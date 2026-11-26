import type { Theme } from "./theme";

/** Where the person's choice of theme is remembered (in localStorage). */
export const THEME_STORAGE_KEY = "rea-theme";

/**
 * The theme to start in: the one the person chose (a saved "light" or "dark"), or else whatever the
 * system is set to.
 */
export function resolveTheme(saved: string | null, systemPrefersDark: boolean): Theme {
  if (saved === "dark" || saved === "light") return saved;
  return systemPrefersDark ? "dark" : "light";
}

/**
 * A small script for the page head. It runs before anything is drawn and puts the `dark` class on
 * the page when the dark theme applies, so there is no flash of the light page first. It is the
 * same rule as `resolveTheme` (kept as plain text because it runs outside the app); a test runs it.
 * Blocked storage or a missing matchMedia never stops it.
 */
export const THEME_INIT_SCRIPT = `(function () {
  var saved = null;
  try { saved = localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)}); } catch (e) {}
  var dark;
  try {
    dark = saved === "dark" || (saved !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  } catch (e) {
    dark = saved === "dark";
  }
  var root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
})();`;
