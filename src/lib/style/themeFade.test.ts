import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { THEME_FADE_CLASS, THEME_FADE_MS, fadeTheme } from "./themeFade";

function fakeRoot() {
  const classes = new Set<string>();
  return {
    classes,
    root: {
      classList: {
        add: (name: string) => classes.add(name),
        remove: (name: string) => classes.delete(name),
      },
    },
  };
}

describe("fadeTheme", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("marks the page while the colours fade, then lets go", () => {
    const { classes, root } = fakeRoot();
    fadeTheme(root, false);
    expect(classes.has(THEME_FADE_CLASS)).toBe(true);
    vi.advanceTimersByTime(THEME_FADE_MS - 1);
    expect(classes.has(THEME_FADE_CLASS)).toBe(true);
    vi.advanceTimersByTime(2);
    expect(classes.has(THEME_FADE_CLASS)).toBe(false);
  });

  it("a second switch in a hurry keeps the fade going for a full turn", () => {
    const { classes, root } = fakeRoot();
    fadeTheme(root, false);
    vi.advanceTimersByTime(THEME_FADE_MS - 50);
    fadeTheme(root, false);
    vi.advanceTimersByTime(THEME_FADE_MS - 50);
    expect(classes.has(THEME_FADE_CLASS)).toBe(true);
    vi.advanceTimersByTime(100);
    expect(classes.has(THEME_FADE_CLASS)).toBe(false);
  });

  it("does nothing for someone who asked for less motion", () => {
    const { classes, root } = fakeRoot();
    fadeTheme(root, true);
    expect(classes.size).toBe(0);
  });
});
