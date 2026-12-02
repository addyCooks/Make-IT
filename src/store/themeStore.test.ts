import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { THEME_FADE_CLASS, THEME_FADE_MS } from "@/lib/style/themeFade";
import { THEME_STORAGE_KEY } from "@/lib/style/themePreference";
import { initialThemeState, useThemeStore } from "./themeStore";

const store = () => useThemeStore.getState();

/** A pretend page: the <html> element's classes and style, and localStorage. */
function pretendPage(options: { startsDark?: boolean; storageThrows?: boolean } = {}) {
  const classes = new Set<string>(options.startsDark ? ["dark"] : []);
  const style: Record<string, string> = {};
  const saved = new Map<string, string>();
  vi.stubGlobal("document", {
    documentElement: {
      style,
      classList: {
        toggle: (name: string, force: boolean) =>
          force ? classes.add(name) : classes.delete(name),
        add: (name: string) => classes.add(name),
        remove: (name: string) => classes.delete(name),
        contains: (name: string) => classes.has(name),
      },
    },
  });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (options.storageThrows) throw new Error("blocked");
      saved.set(key, value);
    },
  });
  return { classes, style, saved };
}

describe("themeStore", () => {
  beforeEach(() => {
    useThemeStore.setState(initialThemeState);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("starts in the light theme (the page sets the real one, see syncFromPage)", () => {
    expect(store().theme).toBe("light");
  });

  it("switches to dark: the state, the page and the saved choice all follow", () => {
    const page = pretendPage();
    store().setTheme("dark");
    expect(store().theme).toBe("dark");
    expect(page.classes.has("dark")).toBe(true);
    expect(page.style.colorScheme).toBe("dark");
    expect(page.saved.get(THEME_STORAGE_KEY)).toBe("dark");
  });

  it("lets the colours fade while it switches, then lets go", () => {
    vi.useFakeTimers();
    try {
      const page = pretendPage();
      store().setTheme("dark");
      expect(page.classes.has(THEME_FADE_CLASS)).toBe(true);
      vi.advanceTimersByTime(THEME_FADE_MS + 10);
      expect(page.classes.has(THEME_FADE_CLASS)).toBe(false);
      expect(page.classes.has("dark")).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not fade for someone who asked for less motion", () => {
    const page = pretendPage();
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
    store().setTheme("dark");
    expect(page.classes.has(THEME_FADE_CLASS)).toBe(false);
    expect(page.classes.has("dark")).toBe(true);
  });

  it("switches back to light", () => {
    const page = pretendPage({ startsDark: true });
    store().setTheme("dark");
    store().setTheme("light");
    expect(page.classes.has("dark")).toBe(false);
    expect(page.style.colorScheme).toBe("light");
    expect(page.saved.get(THEME_STORAGE_KEY)).toBe("light");
  });

  it("toggles between the two", () => {
    pretendPage();
    store().toggleTheme();
    expect(store().theme).toBe("dark");
    store().toggleTheme();
    expect(store().theme).toBe("light");
  });

  it("still switches when the browser blocks storage", () => {
    const page = pretendPage({ storageThrows: true });
    expect(() => store().setTheme("dark")).not.toThrow();
    expect(store().theme).toBe("dark");
    expect(page.classes.has("dark")).toBe(true);
  });

  it("syncFromPage picks up the theme the head script set before anything was drawn", () => {
    pretendPage({ startsDark: true });
    store().syncFromPage();
    expect(store().theme).toBe("dark");
    pretendPage({ startsDark: false });
    store().syncFromPage();
    expect(store().theme).toBe("light");
  });

  it("syncFromPage changes nothing about the page or the saved choice", () => {
    const page = pretendPage({ startsDark: true });
    store().syncFromPage();
    expect(page.saved.size).toBe(0);
  });
});
