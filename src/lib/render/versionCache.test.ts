import { describe, expect, it, vi } from "vitest";
import { createElement, updateElement } from "@/lib/elements/create";
import { createVersionCache } from "./versionCache";

const rect = (id: string) => createElement("rectangle", { x: 0, y: 0, width: 10, height: 10, id });

describe("createVersionCache", () => {
  it("builds the value the first time and reuses it after that", () => {
    const build = vi.fn((el) => ({ for: el.id }));
    const cache = createVersionCache(build);
    const el = rect("a");
    const first = cache.get(el);
    const second = cache.get(el);
    expect(build).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);
  });

  it("builds again when the element's version changes", () => {
    const build = vi.fn((el) => ({ width: el.width }));
    const cache = createVersionCache(build);
    const v1 = rect("a");
    const v2 = updateElement(v1, { width: 99 });
    expect(cache.get(v1)).toEqual({ width: 10 });
    expect(cache.get(v2)).toEqual({ width: 99 });
    expect(build).toHaveBeenCalledTimes(2);
  });

  it("keeps one entry per element id, so old versions do not pile up", () => {
    const cache = createVersionCache((el) => el.version);
    let el = rect("a");
    for (let i = 0; i < 5; i++) {
      cache.get(el);
      el = updateElement(el, { x: i + 1 });
    }
    expect(cache.size).toBe(1);
  });

  it("keeps different elements apart", () => {
    const build = vi.fn((el) => `drawing of ${el.id}`);
    const cache = createVersionCache(build);
    expect(cache.get(rect("a"))).toBe("drawing of a");
    expect(cache.get(rect("b"))).toBe("drawing of b");
    expect(cache.get(rect("a"))).toBe("drawing of a");
    expect(build).toHaveBeenCalledTimes(2);
    expect(cache.size).toBe(2);
  });

  it("goes by id and version, not by object identity", () => {
    const build = vi.fn(() => ({}));
    const cache = createVersionCache(build);
    const el = rect("a");
    cache.get(el);
    cache.get({ ...el }); // a copy with the same id and version, e.g. after a store update elsewhere
    expect(build).toHaveBeenCalledTimes(1);
  });

  it("forgets the elements that are not in the list of ones still alive", () => {
    const build = vi.fn((el) => el.id);
    const cache = createVersionCache(build);
    cache.get(rect("a"));
    cache.get(rect("b"));
    cache.get(rect("c"));
    cache.prune(new Set(["b"]));
    expect(cache.size).toBe(1);
    cache.get(rect("b")); // still cached
    expect(build).toHaveBeenCalledTimes(3);
    cache.get(rect("a")); // had to be rebuilt
    expect(build).toHaveBeenCalledTimes(4);
  });

  it("can be emptied", () => {
    const cache = createVersionCache((el) => el.id);
    cache.get(rect("a"));
    cache.clear();
    expect(cache.size).toBe(0);
  });
});
