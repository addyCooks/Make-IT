import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { restoreElements } from "./restore";

const el = (id: string, props: Partial<SceneElement> = {}) =>
  createElement("rectangle", { id, x: 0, y: 0, width: 10, height: 10, ...props });
const ids = (list: readonly SceneElement[]) => list.map((e) => e.id);

describe("restoreElements", () => {
  it("brings back the old content of an element that changed, with a version higher than any before", () => {
    const old = el("a", { x: 5, version: 2 });
    const now = el("a", { x: 99, version: 6 });
    const [restored] = restoreElements([now], [old]);
    expect(restored).toMatchObject({ id: "a", x: 5, version: 7 });
  });

  it("keeps elements that did not change as the very same objects", () => {
    const same = el("a");
    const other = el("b", { version: 3 });
    const result = restoreElements([same, el("b", { x: 50, version: 4 })], [same, other]);
    expect(result[0]).toBe(same);
    expect(result[1]).toMatchObject({ id: "b", x: 0, version: 5 });
  });

  it("returns the very same list when nothing differs", () => {
    const list = [el("a"), el("b")];
    expect(restoreElements(list, [...list])).toBe(list);
  });

  it("uses the order of the snapshot (so undoing a layer change works)", () => {
    const a = el("a");
    const b = el("b");
    expect(ids(restoreElements([b, a], [a, b]))).toEqual(["a", "b"]);
  });

  it("hides elements that were added after the snapshot, instead of removing them", () => {
    const a = el("a");
    const added = el("added", { version: 4 });
    const result = restoreElements([a, added], [a]);
    expect(ids(result)).toEqual(["a", "added"]);
    expect(result[0]).toBe(a);
    expect(result[1]).toMatchObject({ id: "added", isDeleted: true, version: 5 });
  });

  it("leaves an element that is already hidden alone", () => {
    const a = el("a");
    const gone = el("gone", { isDeleted: true });
    const result = restoreElements([a, gone], [a]);
    expect(result[1]).toBe(gone);
  });

  it("shows an element again that the snapshot still had (undoing a delete)", () => {
    const visible = el("a", { version: 2 });
    const deleted = el("a", { version: 3, isDeleted: true });
    const [restored] = restoreElements([deleted], [visible]);
    expect(restored).toMatchObject({ isDeleted: false, version: 4 });
  });

  it("can restore forwards too: an element that was hidden by an undo comes back on redo", () => {
    const original = el("a", { version: 1 });
    const hiddenByUndo = { ...original, isDeleted: true, version: 2 };
    const [redone] = restoreElements([hiddenByUndo], [original]);
    expect(redone.isDeleted).toBe(false);
    expect(redone.version).toBe(3);
  });
});
