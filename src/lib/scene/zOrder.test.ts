import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { reorder } from "./zOrder";

const el = (id: string, isDeleted = false) =>
  createElement("rectangle", { id, x: 0, y: 0, width: 10, height: 10, isDeleted });
const ids = (list: readonly SceneElement[]) => list.map((e) => e.id);
const scene = (...names: string[]) => names.map((name) => el(name));

describe("reorder: bring to front", () => {
  it("moves the picked element to the end of the list", () => {
    expect(ids(reorder(scene("a", "b", "c", "d"), ["b"], "front"))).toEqual(["a", "c", "d", "b"]);
  });

  it("keeps the picked elements in their old order", () => {
    expect(ids(reorder(scene("a", "b", "c", "d"), ["d", "a"], "front"))).toEqual([
      "b",
      "c",
      "a",
      "d",
    ]);
  });
});

describe("reorder: send to back", () => {
  it("moves the picked element to the start of the list", () => {
    expect(ids(reorder(scene("a", "b", "c", "d"), ["c"], "back"))).toEqual(["c", "a", "b", "d"]);
  });

  it("keeps the picked elements in their old order", () => {
    expect(ids(reorder(scene("a", "b", "c", "d"), ["d", "b"], "back"))).toEqual([
      "b",
      "d",
      "a",
      "c",
    ]);
  });
});

describe("reorder: bring forward", () => {
  it("moves the picked element one step up", () => {
    expect(ids(reorder(scene("a", "b", "c"), ["a"], "forward"))).toEqual(["b", "a", "c"]);
  });

  it("moves a block of picked elements past the next element together", () => {
    expect(ids(reorder(scene("a", "b", "c", "d"), ["a", "b"], "forward"))).toEqual([
      "c",
      "a",
      "b",
      "d",
    ]);
  });

  it("does nothing for an element that is already on top", () => {
    const list = scene("a", "b");
    expect(reorder(list, ["b"], "forward")).toBe(list);
  });

  it("does not pass an element that is also picked", () => {
    expect(ids(reorder(scene("a", "b", "c"), ["a", "c"], "forward"))).toEqual(["b", "a", "c"]);
  });
});

describe("reorder: send backward", () => {
  it("moves the picked element one step down", () => {
    expect(ids(reorder(scene("a", "b", "c"), ["c"], "backward"))).toEqual(["a", "c", "b"]);
  });

  it("moves a block of picked elements past the previous element together", () => {
    expect(ids(reorder(scene("a", "b", "c", "d"), ["c", "d"], "backward"))).toEqual([
      "a",
      "c",
      "d",
      "b",
    ]);
  });

  it("does nothing for an element that is already at the bottom", () => {
    const list = scene("a", "b");
    expect(reorder(list, ["a"], "backward")).toBe(list);
  });
});

describe("reorder: general rules", () => {
  it("returns the same list when nothing is picked or the ids are unknown", () => {
    const list = scene("a", "b");
    expect(reorder(list, [], "front")).toBe(list);
    expect(reorder(list, ["zzz"], "front")).toBe(list);
  });

  it("returns the same list when the order would not change", () => {
    const list = scene("a", "b", "c");
    expect(reorder(list, ["c"], "front")).toBe(list);
    expect(reorder(list, ["a"], "back")).toBe(list);
  });

  it("steps over deleted elements, because nobody can see them", () => {
    const list = [el("a"), el("gone", true), el("b")];
    const result = reorder(list, ["a"], "forward");
    expect(ids(result.filter((e) => !e.isDeleted))).toEqual(["b", "a"]);
  });

  it("leaves deleted elements where they were", () => {
    const list = [el("a"), el("gone", true), el("b")];
    expect(ids(reorder(list, ["a"], "forward"))[1]).toBe("gone");
  });

  it("does not change the elements themselves", () => {
    const list = scene("a", "b");
    const result = reorder(list, ["a"], "front");
    expect(result[1]).toBe(list[0]);
    expect(result[1].version).toBe(1);
  });
});
