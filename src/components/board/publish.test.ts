import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { MAX_PUBLISHED_ELEMENTS, publishedScene } from "./publish";

const rect = (id: string, props: Partial<SceneElement> = {}) =>
  createElement("rectangle", { id, x: 0, y: 0, width: 10, height: 10, ...props });
const many = (count: number) => Array.from({ length: count }, (_, i) => rect(`r${i}`));

describe("publishedScene", () => {
  it("describes every live element on a small board, and counts them", () => {
    const elements = [rect("a"), rect("gone", { isDeleted: true }), rect("b")];
    const published = publishedScene(elements, ["b"]);
    expect(published.count).toBe(2);
    expect(published.summaries).toHaveLength(2);
    expect(published.summaries.map((s) => s.selected)).toEqual([false, true]);
  });

  it("still describes everything at the limit", () => {
    const published = publishedScene(many(MAX_PUBLISHED_ELEMENTS), []);
    expect(published.count).toBe(MAX_PUBLISHED_ELEMENTS);
    expect(published.summaries).toHaveLength(MAX_PUBLISHED_ELEMENTS);
  });

  it("describes only the selected elements on a big board: writing thousands of them out every frame would slow the board down", () => {
    const elements = many(MAX_PUBLISHED_ELEMENTS + 1);
    const published = publishedScene(elements, ["r3", "r40"]);
    expect(published.count).toBe(MAX_PUBLISHED_ELEMENTS + 1);
    expect(published.summaries).toHaveLength(2);
    expect(published.summaries.every((s) => s.selected)).toBe(true);
  });

  it("counts only live elements when deciding", () => {
    const elements = [...many(MAX_PUBLISHED_ELEMENTS), rect("gone", { isDeleted: true })];
    const published = publishedScene(elements, []);
    expect(published.count).toBe(MAX_PUBLISHED_ELEMENTS);
    expect(published.summaries).toHaveLength(MAX_PUBLISHED_ELEMENTS);
  });

  it("is empty for an empty board", () => {
    expect(publishedScene([], [])).toEqual({ count: 0, summaries: [] });
  });
});
