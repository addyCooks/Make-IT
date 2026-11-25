import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { idsInBox, selectAll, selectOnClick, selectOnPress } from "./selection";

const el = (id: string, x = 0, groupIds: string[] = [], isDeleted = false) =>
  createElement("rectangle", { id, x, y: 0, width: 10, height: 10, groupIds, isDeleted });

const none = { shift: false, ctrl: false };
const shift = { shift: true, ctrl: false };
const ctrl = { shift: false, ctrl: true };

describe("selectOnPress (pressing the mouse button)", () => {
  const a = el("a");
  const b = el("b", 20);
  const c = el("c", 40);
  const all = [a, b, c];

  it("selects the element that was pressed", () => {
    expect(selectOnPress(all, [], b, none)).toEqual(["b"]);
  });

  it("replaces an earlier selection", () => {
    expect(selectOnPress(all, ["a"], b, none)).toEqual(["b"]);
  });

  it("keeps the selection when the pressed element is already part of it (so all can be dragged)", () => {
    expect(selectOnPress(all, ["a", "b"], b, none)).toEqual(["a", "b"]);
  });

  it("clears the selection when empty canvas is pressed", () => {
    expect(selectOnPress(all, ["a", "b"], null, none)).toEqual([]);
  });

  it("with Shift, adds the pressed element", () => {
    expect(selectOnPress(all, ["a"], c, shift)).toEqual(["a", "c"]);
  });

  it("with Shift, keeps the selection when empty canvas is pressed", () => {
    expect(selectOnPress(all, ["a"], null, shift)).toEqual(["a"]);
  });

  it("with Shift, does not remove an element yet (that happens on release, if nothing was dragged)", () => {
    expect(selectOnPress(all, ["a", "b"], b, shift)).toEqual(["a", "b"]);
  });

  describe("groups", () => {
    const g1 = el("g1", 0, ["g"]);
    const g2 = el("g2", 20, ["g"]);
    const loose = el("loose", 40);
    const scene: SceneElement[] = [g1, g2, loose];

    it("selects the whole group when one member is pressed", () => {
      expect(selectOnPress(scene, [], g1, none)).toEqual(["g1", "g2"]);
    });

    it("with Ctrl (or Cmd), selects only the member that was pressed", () => {
      expect(selectOnPress(scene, [], g2, ctrl)).toEqual(["g2"]);
    });

    it("with Shift, adds the whole group", () => {
      expect(selectOnPress(scene, ["loose"], g1, shift)).toEqual(["loose", "g1", "g2"]);
    });
  });
});

describe("selectOnClick (releasing the button without having dragged)", () => {
  const a = el("a");
  const b = el("b", 20);
  const all = [a, b];

  it("narrows a selection of several to the element that was clicked", () => {
    expect(selectOnClick(all, ["a", "b"], b, none, true)).toEqual(["b"]);
  });

  it("changes nothing for a plain click on something that was just selected", () => {
    expect(selectOnClick(all, ["b"], b, none, false)).toEqual(["b"]);
  });

  it("with Shift, removes an element that was already selected when pressed", () => {
    expect(selectOnClick(all, ["a", "b"], b, shift, true)).toEqual(["a"]);
  });

  it("with Shift, keeps an element that has only just been added by the press", () => {
    expect(selectOnClick(all, ["a", "b"], b, shift, false)).toEqual(["a", "b"]);
  });

  it("with Shift, removes the whole group", () => {
    const g1 = el("g1", 0, ["g"]);
    const g2 = el("g2", 20, ["g"]);
    expect(selectOnClick([a, g1, g2], ["a", "g1", "g2"], g1, shift, true)).toEqual(["a"]);
  });

  it("changes nothing when the click was on empty canvas", () => {
    expect(selectOnClick(all, [], null, none, false)).toEqual([]);
  });
});

describe("idsInBox (dragging a selection box)", () => {
  const a = el("a", 0);
  const b = el("b", 100);
  const c = el("c", 200);

  it("selects the elements completely inside the box", () => {
    expect(idsInBox([a, b, c], { x: -5, y: -5, width: 130, height: 30 })).toEqual(["a", "b"]);
  });

  it("does not select elements that are only partly inside", () => {
    expect(idsInBox([a, b, c], { x: 5, y: -5, width: 100, height: 30 })).toEqual([]);
  });

  it("ignores deleted elements", () => {
    const gone = el("gone", 0, [], true);
    expect(idsInBox([gone, b], { x: -5, y: -5, width: 130, height: 30 })).toEqual(["b"]);
  });

  it("uses the turned box of a rotated element", () => {
    const turned = createElement("rectangle", {
      id: "turned",
      x: 0,
      y: 0,
      width: 100,
      height: 10,
      angle: Math.PI / 2,
    });
    // turned a quarter, it reaches from y=-45 to y=55 around x=45..55
    expect(idsInBox([turned], { x: 0, y: -10, width: 100, height: 100 })).toEqual([]);
    expect(idsInBox([turned], { x: 0, y: -50, width: 100, height: 120 })).toEqual(["turned"]);
  });

  it("takes a group only when all of its members are inside", () => {
    const g1 = el("g1", 0, ["g"]);
    const g2 = el("g2", 300, ["g"]);
    const box = { x: -5, y: -5, width: 50, height: 30 };
    expect(idsInBox([g1, g2], box)).toEqual([]);
    expect(idsInBox([g1, g2], { x: -5, y: -5, width: 330, height: 30 })).toEqual(["g1", "g2"]);
  });
});

describe("selectAll", () => {
  it("lists every live element in scene order", () => {
    expect(selectAll([el("a"), el("gone", 0, [], true), el("b")])).toEqual(["a", "b"]);
  });
});
