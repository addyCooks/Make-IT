import { create } from "zustand";
import { prefersReducedMotion } from "@/lib/motion/reduced";
import type { Theme } from "@/lib/style/theme";
import { fadeTheme } from "@/lib/style/themeFade";
import { THEME_STORAGE_KEY } from "@/lib/style/themePreference";

interface ThemeState {
  /** The theme the board is drawn in. */
  theme: Theme;
}

interface ThemeActions {
  /** Switches theme: the page gets (or loses) the `dark` class and the choice is remembered. */
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  /**
   * Reads the theme that the script in the page head already applied. The store starts in "light"
   * because the server renders the page without knowing the theme; this is called once the page
   * has loaded in the browser.
   */
  syncFromPage: () => void;
}

export const initialThemeState: ThemeState = { theme: "light" };

/** Puts the theme on the page and remembers it. Blocked storage is fine: the theme still changes. */
function applyToPage(theme: Theme): void {
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    fadeTheme(root, prefersReducedMotion()); // the colours ease over instead of jumping
    root.classList.toggle("dark", theme === "dark");
    root.style.colorScheme = theme;
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // the choice just will not be remembered
  }
}

export const useThemeStore = create<ThemeState & ThemeActions>((set, get) => ({
  ...initialThemeState,

  setTheme: (theme) => {
    applyToPage(theme);
    set({ theme });
  },

  toggleTheme: () => get().setTheme(get().theme === "dark" ? "light" : "dark"),

  syncFromPage: () => {
    if (typeof document === "undefined") return;
    set({ theme: document.documentElement.classList.contains("dark") ? "dark" : "light" });
  },
}));
