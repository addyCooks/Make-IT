import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { LinearElement, SceneElement } from "@/lib/elements/types";
import { cloneElements, parseClipboard, serializeElements, shiftToCenter } from "./clipboard";

const rect = (id: string, x: number, y: number, props = {}) =>
  createElement("rectangle", { id, x, y, width: 100, height: 50, ...props });

describe("serializeElements", () => {
  const a = rect("a", 0, 0);
  const b = rect("b", 200, 0);
  const c = rect("c", 400, 0, { isDeleted: true });

  it("writes the picked, live elements as JSON, in scene order", () => {
    const text = serializeElements([a, b, c], ["b", "a", "c"])!;
    const data = JSON.parse(text);
    expect(data.type).toBe("rea/elements");
    expect(data.elements.map((e: SceneElement) => e.id)).toEqual(["a", "b"]);
  });

  it("is null when nothing is picked", () => {
    expect(serializeElements([a, b], [])).toBeNull();
    expect(serializeElements([a, b], ["zzz"])).toBeNull();
    expect(serializeElements([c], ["c"])).toBeNull();
  });
});

describe("parseClipboard", () => {
  const a = rect("a", 10, 20, { strokeColor: "#ff0000" });
  const text = createElement("text", { id: "t", x: 5, y: 5, width: 40, height: 25, text: "hi" });
  const line = createElement("line", {
    id: "l",
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    points: [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
    ],
  });

  it("reads back what serializeElements wrote", () => {
    const written = serializeElements([a, text, line], ["a", "t", "l"])!;
    expect(parseClipboard(written)).toEqual([a, text, line]);
  });

  it("is null for text that is not ours: plain words, other JSON, a wrong tag", () => {
    expect(parseClipboard("hello world")).toBeNull();
    expect(parseClipboard("")).toBeNull();
    expect(parseClipboard('{"foo":1}')).toBeNull();
    expect(parseClipboard('{"type":"something/else","elements":[]}')).toBeNull();
    expect(parseClipboard("[1,2,3]")).toBeNull();
    expect(parseClipboard("null")).toBeNull();
  });

  it("is null when the elements are not a list, or the list is empty", () => {
    expect(parseClipboard('{"type":"rea/elements","elements":5}')).toBeNull();
    expect(parseClipboard('{"type":"rea/elements","elements":[]}')).toBeNull();
  });

  it("refuses the whole paste when one element is broken", () => {
    const bad = (el: unknown) =>
      JSON.stringify({
        type: "rea/elements",
        version: 1,
        elements: [JSON.parse(JSON.stringify(a)), el],
      });
    expect(parseClipboard(bad({ ...a, type: "sparkle" }))).toBeNull();
    expect(parseClipboard(bad({ ...a, x: "ten" }))).toBeNull();
    expect(parseClipboard(bad({ ...a, width: null }))).toBeNull();
    expect(parseClipboard(bad({ ...line, points: "nope" }))).toBeNull();
    expect(parseClipboard(bad({ ...line, points: [{ x: 1 }] }))).toBeNull();
    expect(parseClipboard(bad({ ...text, text: 42 }))).toBeNull();
    expect(parseClipboard(bad({ ...a, id: 7 }))).toBeNull();
    expect(parseClipboard(bad(5))).toBeNull();
  });

  it("fills in style fields that are missing, so older or smaller copies still paste", () => {
    const minimal = JSON.stringify({
      type: "rea/elements",
      version: 1,
      elements: [{ id: "m", type: "ellipse", x: 1, y: 2, width: 30, height: 40 }],
    });
    const [element] = parseClipboard(minimal)!;
    expect(element).toMatchObject({
      id: "m",
      type: "ellipse",
      x: 1,
      y: 2,
      strokeColor: "#1e1e1e",
      opacity: 100,
      angle: 0,
      groupIds: [],
      isDeleted: false,
    });
  });
});

describe("cloneElements", () => {
  let counter = 0;
  const newId = () => `new-${++counter}`;
  const a = rect("a", 0, 0);
  const b = rect("b", 200, 0);

  it("makes copies with new ids, moved by the shift, as fresh elements", () => {
    const worn = { ...a, version: 7 };
    const copies = cloneElements([worn, b], { x: 30, y: -10 }, newId);
    expect(copies.map((c) => c.id)).toEqual(["new-1", "new-2"]);
    expect(copies[0]).toMatchObject({ x: 30, y: -10, width: 100, version: 1, isDeleted: false });
    expect(copies[1]).toMatchObject({ x: 230, y: -10 });
  });

  it("does not touch the originals or share their lists", () => {
    const line = createElement("line", {
      id: "l",
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ],
    });
    const [copy] = cloneElements([line], { x: 5, y: 5 }, newId) as LinearElement[];
    expect(line.x).toBe(0);
    expect(copy.points).toEqual(line.points);
    expect(copy.points).not.toBe(line.points);
    expect(copy.points[0]).not.toBe(line.points[0]);
  });

  it("gives copied groups new group ids, shared by their copies", () => {
    const g1 = rect("g1", 0, 0, { groupIds: ["inner", "outer"] });
    const g2 = rect("g2", 100, 0, { groupIds: ["inner", "outer"] });
    const g3 = rect("g3", 200, 0, { groupIds: ["outer"] });
    const [c1, c2, c3] = cloneElements([g1, g2, g3], { x: 0, y: 0 }, newId);
    expect(c1.groupIds).toHaveLength(2);
    expect(c1.groupIds).toEqual(c2.groupIds);
    expect(c3.groupIds).toEqual([c1.groupIds[1]]);
    expect(c1.groupIds).not.toContain("inner");
    expect(c1.groupIds).not.toContain("outer");
  });

  it("keeps an arrow attached to a copied shape, pointing at the copy", () => {
    const arrow = createElement("arrow", {
      id: "arr",
      x: 0,
      y: 0,
      width: 10,
      height: 0,
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ],
      startBinding: { elementId: "a" },
      endBinding: { elementId: "outside" },
    });
    const copies = cloneElements([a, arrow], { x: 0, y: 0 }, newId);
    const copiedArrow = copies[1] as LinearElement;
    expect(copiedArrow.startBinding).toEqual({ elementId: copies[0].id });
    // a shape that was not copied cannot be pointed at any more
    expect(copiedArrow.endBinding).toBeNull();
  });
});

describe("shiftToCenter", () => {
  it("is how far to move the elements so that the box around them is centred on the point", () => {
    const elements = [rect("a", 0, 0), rect("b", 100, 50)]; // together x 0..200, y 0..100: centre (100, 50)
    expect(shiftToCenter(elements, { x: 500, y: 300 })).toEqual({ x: 400, y: 250 });
  });

  it("is zero for no elements", () => {
    expect(shiftToCenter([], { x: 5, y: 5 })).toEqual({ x: 0, y: 0 });
  });
});
