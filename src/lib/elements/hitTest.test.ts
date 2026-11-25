import { describe, expect, it } from "vitest";
import { createElement } from "./create";
import { getElementAtPoint, hitTestElement } from "./hitTest";
import { normalizePoints } from "./linear";
import type { SceneElement } from "./types";

const FILL = "#ff0000";
const box = { x: 100, y: 100, width: 200, height: 100 }; // centre (200, 150)

describe("hitTestElement: rectangle", () => {
  const outline = createElement("rectangle", { ...box });
  const filled = createElement("rectangle", { ...box, backgroundColor: FILL });

  it("hits the outline of an unfilled rectangle", () => {
    expect(hitTestElement(outline, { x: 100, y: 150 })).toBe(true); // left edge
    expect(hitTestElement(outline, { x: 200, y: 200 })).toBe(true); // bottom edge
  });

  it("does not hit the empty inside of an unfilled rectangle", () => {
    expect(hitTestElement(outline, { x: 200, y: 150 })).toBe(false);
  });

  it("hits the inside of a filled rectangle", () => {
    expect(hitTestElement(filled, { x: 200, y: 150 })).toBe(true);
  });

  it("misses points outside", () => {
    expect(hitTestElement(outline, { x: 50, y: 150 })).toBe(false);
    expect(hitTestElement(filled, { x: 50, y: 150 })).toBe(false);
    expect(hitTestElement(filled, { x: 200, y: 250 })).toBe(false);
  });

  it("counts half the stroke width as part of the line", () => {
    // default stroke width is 2, so the line reaches 1 unit out from the edge
    expect(hitTestElement(outline, { x: 99, y: 150 })).toBe(true);
    expect(hitTestElement(outline, { x: 98, y: 150 })).toBe(false);
    const thick = createElement("rectangle", { ...box, strokeWidth: 10 });
    expect(hitTestElement(thick, { x: 95, y: 150 })).toBe(true);
  });

  it("adds the tolerance, so thin lines are easy to click", () => {
    expect(hitTestElement(outline, { x: 94, y: 150 }, 0)).toBe(false);
    expect(hitTestElement(outline, { x: 94, y: 150 }, 5)).toBe(true);
  });

  it("follows the rotation", () => {
    // turned a quarter turn around (200, 150) the box covers x 150..250 and y 50..250
    const turned = createElement("rectangle", { ...box, angle: Math.PI / 2 });
    expect(hitTestElement(turned, { x: 150, y: 150 })).toBe(true); // its new left edge
    expect(hitTestElement(turned, { x: 200, y: 60 })).toBe(false); // inside the new shape, but empty
    expect(hitTestElement(turned, { x: 200, y: 50 })).toBe(true); // its new top edge
    expect(hitTestElement(turned, { x: 110, y: 150 })).toBe(false); // where the old left edge was
  });
});

describe("hitTestElement: diamond", () => {
  const outline = createElement("diamond", { ...box });
  const filled = createElement("diamond", { ...box, backgroundColor: FILL });

  it("hits the corners and the slanted edges", () => {
    expect(hitTestElement(outline, { x: 200, y: 100 })).toBe(true); // top corner
    expect(hitTestElement(outline, { x: 300, y: 150 })).toBe(true); // right corner
    expect(hitTestElement(outline, { x: 250, y: 125 })).toBe(true); // middle of an edge
  });

  it("does not hit the empty inside of an unfilled diamond", () => {
    expect(hitTestElement(outline, { x: 200, y: 150 })).toBe(false);
  });

  it("hits the inside of a filled diamond but not the corners of its box", () => {
    expect(hitTestElement(filled, { x: 200, y: 150 })).toBe(true);
    expect(hitTestElement(filled, { x: 105, y: 105 })).toBe(false);
    expect(hitTestElement(filled, { x: 295, y: 195 })).toBe(false);
  });
});

describe("hitTestElement: ellipse", () => {
  const outline = createElement("ellipse", { ...box });
  const filled = createElement("ellipse", { ...box, backgroundColor: FILL });

  it("hits the outline", () => {
    expect(hitTestElement(outline, { x: 300, y: 150 })).toBe(true);
    expect(hitTestElement(outline, { x: 200, y: 100 })).toBe(true);
    expect(hitTestElement(outline, { x: 200 + 100 * Math.cos(1), y: 150 + 50 * Math.sin(1) })).toBe(
      true,
    );
  });

  it("does not hit the empty inside of an unfilled ellipse", () => {
    expect(hitTestElement(outline, { x: 200, y: 150 })).toBe(false);
  });

  it("hits the inside of a filled ellipse but not the corners of its box", () => {
    expect(hitTestElement(filled, { x: 200, y: 150 })).toBe(true);
    expect(hitTestElement(filled, { x: 102, y: 102 })).toBe(false);
  });
});

describe("hitTestElement: line and arrow", () => {
  const points = [
    { x: 10, y: 10 },
    { x: 110, y: 60 },
  ];
  const line = createElement("line", { ...normalizePoints(points) });
  const arrow = createElement("arrow", { ...normalizePoints(points) });

  it("hits points on the line, for both lines and arrows", () => {
    for (const el of [line, arrow]) {
      expect(hitTestElement(el, { x: 60, y: 35 })).toBe(true); // the middle
      expect(hitTestElement(el, { x: 10, y: 10 })).toBe(true); // the start
      expect(hitTestElement(el, { x: 110, y: 60 })).toBe(true); // the end
    }
  });

  it("misses points beside or beyond the line", () => {
    expect(hitTestElement(line, { x: 60, y: 45 })).toBe(false); // about 9 away
    expect(hitTestElement(line, { x: 130, y: 70 })).toBe(false); // past the end
    expect(hitTestElement(line, { x: -20, y: -5 })).toBe(false); // before the start
  });

  it("uses the tolerance", () => {
    expect(hitTestElement(line, { x: 60, y: 45 }, 10)).toBe(true);
  });

  it("is not hit inside the box around it, only on the line", () => {
    const backgroundOn = createElement("line", {
      ...normalizePoints(points),
      backgroundColor: FILL,
    });
    expect(hitTestElement(backgroundOn, { x: 100, y: 15 })).toBe(false);
  });

  it("follows the rotation", () => {
    // a horizontal line from (0, 100) to (100, 100), turned a quarter turn around (50, 100)
    const horizontal = createElement("line", {
      ...normalizePoints([
        { x: 0, y: 100 },
        { x: 100, y: 100 },
      ]),
      angle: Math.PI / 2,
    });
    expect(hitTestElement(horizontal, { x: 50, y: 50 })).toBe(true); // now vertical, through (50, 100)
    expect(hitTestElement(horizontal, { x: 10, y: 100 })).toBe(false);
  });
});

describe("hitTestElement: pen", () => {
  const stroke = createElement("pen", {
    ...normalizePoints([
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 50 },
    ]),
  });

  it("hits near the stroke", () => {
    expect(hitTestElement(stroke, { x: 25, y: 0 })).toBe(true);
    expect(hitTestElement(stroke, { x: 50, y: 30 })).toBe(true);
  });

  it("misses away from the stroke, even inside its box", () => {
    expect(hitTestElement(stroke, { x: 10, y: 40 })).toBe(false);
  });

  it("hits a single-point dot", () => {
    const dot = createElement("pen", { ...normalizePoints([{ x: 20, y: 20 }]), strokeWidth: 6 });
    expect(hitTestElement(dot, { x: 22, y: 20 })).toBe(true);
    expect(hitTestElement(dot, { x: 40, y: 20 })).toBe(false);
  });

  it("never hits a stroke with no points", () => {
    expect(hitTestElement(createElement("pen", { x: 0, y: 0 }), { x: 0, y: 0 })).toBe(false);
  });
});

describe("hitTestElement: text", () => {
  const text = createElement("text", { x: 50, y: 50, width: 80, height: 25, text: "hello" });

  it("hits anywhere inside the text box", () => {
    expect(hitTestElement(text, { x: 90, y: 60 })).toBe(true);
    expect(hitTestElement(text, { x: 50, y: 50 })).toBe(true);
  });

  it("misses outside it, and the tolerance makes the box a little bigger", () => {
    expect(hitTestElement(text, { x: 45, y: 60 })).toBe(false);
    expect(hitTestElement(text, { x: 45, y: 60 }, 6)).toBe(true);
    expect(hitTestElement(text, { x: 200, y: 60 })).toBe(false);
  });

  it("follows the rotation", () => {
    // 80 wide, 25 tall, centre (90, 62.5); turned a quarter turn it is 25 wide and 80 tall
    const turned = createElement("text", { ...text, angle: Math.PI / 2 });
    expect(hitTestElement(turned, { x: 90, y: 30 })).toBe(true);
    expect(hitTestElement(turned, { x: 55, y: 62 })).toBe(false);
  });
});

describe("hitTestElement: deleted elements", () => {
  it("never hits a deleted element", () => {
    const gone = createElement("rectangle", { ...box, backgroundColor: FILL, isDeleted: true });
    expect(hitTestElement(gone, { x: 200, y: 150 })).toBe(false);
    expect(hitTestElement(gone, { x: 100, y: 150 })).toBe(false);
  });
});

describe("getElementAtPoint", () => {
  const back = createElement("rectangle", { ...box, backgroundColor: FILL, id: "back" });
  const front = createElement("rectangle", {
    x: 150,
    y: 120,
    width: 100,
    height: 60,
    backgroundColor: FILL,
    id: "front",
  });

  it("gives the topmost element: the one later in the list", () => {
    expect(getElementAtPoint([back, front], { x: 200, y: 150 })?.id).toBe("front");
    expect(getElementAtPoint([front, back], { x: 200, y: 150 })?.id).toBe("back");
  });

  it("finds the lower element where the top one does not reach", () => {
    expect(getElementAtPoint([back, front], { x: 110, y: 190 })?.id).toBe("back");
  });

  it("skips deleted elements", () => {
    const deletedFront: SceneElement = { ...front, isDeleted: true };
    expect(getElementAtPoint([back, deletedFront], { x: 200, y: 150 })?.id).toBe("back");
  });

  it("gives null when nothing is there", () => {
    expect(getElementAtPoint([back, front], { x: 0, y: 0 })).toBeNull();
    expect(getElementAtPoint([], { x: 0, y: 0 })).toBeNull();
  });

  it("clicking inside an unfilled shape that has another shape behind it finds the one behind", () => {
    const hollow = createElement("rectangle", {
      x: 0,
      y: 0,
      width: 500,
      height: 500,
      id: "hollow",
    });
    const small = createElement("ellipse", {
      x: 100,
      y: 100,
      width: 50,
      height: 50,
      backgroundColor: FILL,
      id: "small",
    });
    expect(getElementAtPoint([small, hollow], { x: 120, y: 120 })?.id).toBe("small");
    expect(getElementAtPoint([small, hollow], { x: 0, y: 250 })?.id).toBe("hollow");
  });

  it("passes the tolerance on", () => {
    expect(getElementAtPoint([back], { x: 94, y: 150 })).toBeNull();
    expect(getElementAtPoint([back], { x: 94, y: 150 }, 6)?.id).toBe("back");
  });
});
