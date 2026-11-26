import { describe, expect, it, vi } from "vitest";
import { THEME_STORAGE_KEY, THEME_INIT_SCRIPT, resolveTheme } from "./themePreference";

describe("resolveTheme", () => {
  it("uses what the person chose, whatever the system prefers", () => {
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
  });

  it("follows the system when nothing was chosen, or the saved value is not a theme", () => {
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme(null, false)).toBe("light");
    expect(resolveTheme("purple", true)).toBe("dark");
    expect(resolveTheme("", false)).toBe("light");
  });
});

/** Runs the script that sits in the page head, against a pretend browser. */
function runInitScript(options: {
  saved?: string | null;
  prefersDark?: boolean;
  storageThrows?: boolean;
}) {
  const classList = { toggle: vi.fn() };
  const style: Record<string, string> = {};
  const fakeWindow = {
    matchMedia: (query: string) => ({ matches: query.includes("dark") && !!options.prefersDark }),
    localStorage: {
      getItem: (key: string) => {
        if (options.storageThrows) throw new Error("blocked");
        return key === THEME_STORAGE_KEY ? (options.saved ?? null) : null;
      },
    },
  };
  const fakeDocument = { documentElement: { classList, style } };
  new Function("window", "document", "localStorage", THEME_INIT_SCRIPT)(
    fakeWindow,
    fakeDocument,
    fakeWindow.localStorage,
  );
  return { classList, style };
}

describe("THEME_INIT_SCRIPT (runs before the page is painted, so there is no flash of the wrong theme)", () => {
  it("makes the page dark when the person chose dark", () => {
    const { classList, style } = runInitScript({ saved: "dark", prefersDark: false });
    expect(classList.toggle).toHaveBeenCalledWith("dark", true);
    expect(style.colorScheme).toBe("dark");
  });

  it("makes the page light when the person chose light, even if the system is dark", () => {
    const { classList, style } = runInitScript({ saved: "light", prefersDark: true });
    expect(classList.toggle).toHaveBeenCalledWith("dark", false);
    expect(style.colorScheme).toBe("light");
  });

  it("follows the system when nothing was chosen", () => {
    expect(runInitScript({ saved: null, prefersDark: true }).classList.toggle).toHaveBeenCalledWith(
      "dark",
      true,
    );
    expect(
      runInitScript({ saved: null, prefersDark: false }).classList.toggle,
    ).toHaveBeenCalledWith("dark", false);
  });

  it("still follows the system when the browser blocks storage, and never throws", () => {
    expect(() => runInitScript({ storageThrows: true, prefersDark: true })).not.toThrow();
    const { classList } = runInitScript({ storageThrows: true, prefersDark: true });
    expect(classList.toggle).toHaveBeenCalledWith("dark", true);
  });
});
