import { describe, expect, it } from "vitest";
import { getElementBounds } from "@/lib/elements/bounds";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { boxesOverlap, type Box } from "@/lib/geometry/box";
import { generateStressShapes, createRandom } from "@/lib/dev/stress";
import { GridIndex, drawMargin, paddedBounds } from "./grid";

const rect = (
  id: string,
  x: number,
  y: number,
  width = 50,
  height = 50,
  props: Partial<SceneElement> = {},
) => createElement("rectangle", { id, x, y, width, height, ...props });
const ids = (list: readonly SceneElement[]) => list.map((e) => e.id);

describe("drawMargin and paddedBounds", () => {
  it("allow for the line width, the wobble of the hand-drawn look and arrowheads", () => {
    const r = rect("r", 0, 0, 100, 100, { strokeWidth: 4 });
    expect(drawMargin(r)).toBeGreaterThanOrEqual(4 * 2); // at least the thick line
    const arrow = createElement("arrow", { id: "a", x: 0, y: 0, width: 100, height: 0 });
    expect(drawMargin(arrow)).toBeGreaterThan(
      drawMargin({ ...arrow, type: "line" } as SceneElement),
    );
  });

  it("is the element's own bounds grown by the margin", () => {
    const r = rect("r", 100, 200, 50, 30);
    const box = paddedBounds(r);
    const margin = drawMargin(r);
    expect(box).toEqual({
      x: 100 - margin,
      y: 200 - margin,
      width: 50 + 2 * margin,
      height: 30 + 2 * margin,
    });
  });

  it("follows the turned box of a rotated element", () => {
    const turned = rect("t", 0, 0, 100, 10, { angle: Math.PI / 2 });
    const box = paddedBounds(turned);
    const own = getElementBounds(turned);
    expect(box.height).toBeGreaterThan(own.height);
    expect(box.height).toBeCloseTo(own.height + 2 * drawMargin(turned));
  });
});

describe("GridIndex: finding what is in a box", () => {
  it("is empty to begin with", () => {
    const index = new GridIndex();
    expect(index.size).toBe(0);
    expect(index.queryBox({ x: -1e6, y: -1e6, width: 2e6, height: 2e6 })).toEqual([]);
  });

  it("finds the elements in a box, back to front, and not the ones far away", () => {
    const index = new GridIndex();
    index.sync([rect("a", 0, 0), rect("far", 5000, 5000), rect("b", 100, 100), rect("c", 40, 40)]);
    expect(ids(index.queryBox({ x: 0, y: 0, width: 200, height: 200 }))).toEqual(["a", "b", "c"]);
  });

  it("is generous: an element just outside the box whose drawing reaches into it is found", () => {
    const index = new GridIndex();
    index.sync([rect("near", 205, 0)]);
    // the box ends at x = 200, the element starts at 205 but its line and wobble reach in
    expect(ids(index.queryBox({ x: 0, y: 0, width: 200, height: 50 }))).toEqual(["near"]);
  });

  it("finds a turned element by the box it covers when turned", () => {
    const index = new GridIndex();
    // 200 x 10 at (0, 0) turned a quarter turn covers x 95..105 and y -95..105
    index.sync([rect("t", 0, 0, 200, 10, { angle: Math.PI / 2 })]);
    expect(index.queryBox({ x: 90, y: -400, width: 20, height: 20 })).toEqual([]);
    expect(ids(index.queryBox({ x: 90, y: -120, width: 20, height: 40 }))).toEqual(["t"]);
  });

  it("finds an element at negative coordinates, and one exactly on a cell edge", () => {
    const index = new GridIndex(256);
    index.sync([rect("neg", -1000, -700), rect("edge", 256, 512)]);
    expect(ids(index.queryBox({ x: -1010, y: -710, width: 100, height: 100 }))).toEqual(["neg"]);
    expect(ids(index.queryBox({ x: 250, y: 505, width: 20, height: 20 }))).toEqual(["edge"]);
  });

  it("finds a huge element from anywhere inside it, and not from outside", () => {
    const index = new GridIndex(256);
    const huge = rect("huge", 0, 0, 100_000, 100_000);
    index.sync([huge, rect("small", 50_000, 50_000)]);
    expect(ids(index.queryBox({ x: 60_000, y: 10_000, width: 10, height: 10 }))).toEqual(["huge"]);
    expect(ids(index.queryBox({ x: 50_010, y: 50_010, width: 10, height: 10 }))).toEqual([
      "huge",
      "small",
    ]);
    expect(index.queryBox({ x: -5000, y: -5000, width: 10, height: 10 })).toEqual([]);
  });

  it("does not return the same element twice when it covers many cells", () => {
    const index = new GridIndex(64);
    index.sync([rect("wide", 0, 0, 1000, 600)]);
    expect(ids(index.queryBox({ x: 0, y: 0, width: 1000, height: 600 }))).toEqual(["wide"]);
  });

  it("copes with a box that covers almost everything (it is cheaper to look at every element then)", () => {
    const index = new GridIndex(256);
    const many = Array.from({ length: 50 }, (_, i) => rect(`r${i}`, i * 300, 0));
    index.sync(many);
    expect(index.queryBox({ x: -1e7, y: -1e7, width: 2e7, height: 2e7 })).toHaveLength(50);
  });
});

describe("GridIndex: queryPoint", () => {
  it("finds what could be at a point, allowing for a click tolerance", () => {
    const index = new GridIndex();
    index.sync([rect("a", 100, 100), rect("b", 105, 100)]);
    expect(ids(index.queryPoint({ x: 110, y: 110 }, 0))).toEqual(["a", "b"]);
    expect(index.queryPoint({ x: 3000, y: 3000 }, 6)).toEqual([]);
  });
});

describe("GridIndex: keeping up with the scene", () => {
  it("only looks again at elements that changed (the others are the very same objects)", () => {
    const index = new GridIndex();
    const a = rect("a", 0, 0);
    const b = rect("b", 100, 0);
    index.sync([a, b]);
    expect(index.lastSync).toMatchObject({ inserted: 2, removed: 0 });
    const moved = { ...a, x: 2000, version: 2 };
    index.sync([moved, b]);
    expect(index.lastSync).toMatchObject({ inserted: 1, removed: 0 });
    expect(ids(index.queryBox({ x: 1990, y: -10, width: 100, height: 100 }))).toEqual(["a"]);
    expect(index.queryBox({ x: -10, y: -10, width: 60, height: 60 })).toEqual([]);
  });

  it("does nothing at all for the very same list", () => {
    const index = new GridIndex();
    const list = [rect("a", 0, 0), rect("b", 100, 0)];
    index.sync(list);
    index.sync(list);
    expect(index.lastSync).toMatchObject({ inserted: 0, removed: 0 });
  });

  it("forgets elements that are no longer in the list, and elements that are deleted", () => {
    const index = new GridIndex();
    const a = rect("a", 0, 0);
    const b = rect("b", 100, 0);
    index.sync([a, b]);
    index.sync([a]);
    expect(index.size).toBe(1);
    expect(ids(index.queryBox({ x: 40, y: 0, width: 20, height: 20 }))).toEqual(["a"]);
    expect(index.queryBox({ x: 100, y: 0, width: 50, height: 50 })).toEqual([]); // where b was
    index.sync([{ ...a, isDeleted: true, version: 2 }]);
    expect(index.size).toBe(0);
    expect(index.queryBox({ x: 0, y: 0, width: 50, height: 50 })).toEqual([]);
  });

  it("brings an element back when it is shown again (undo)", () => {
    const index = new GridIndex();
    const a = rect("a", 0, 0);
    index.sync([{ ...a, isDeleted: true, version: 2 }]);
    index.sync([{ ...a, version: 3 }]);
    expect(ids(index.queryBox({ x: 0, y: 0, width: 50, height: 50 }))).toEqual(["a"]);
  });

  it("follows a change of the stacking order without looking at the elements again", () => {
    const index = new GridIndex();
    const a = rect("a", 0, 0);
    const b = rect("b", 10, 10);
    index.sync([a, b]);
    expect(ids(index.queryBox({ x: 0, y: 0, width: 60, height: 60 }))).toEqual(["a", "b"]);
    index.sync([b, a]); // a is on top now
    expect(index.lastSync.inserted).toBe(0);
    expect(ids(index.queryBox({ x: 0, y: 0, width: 60, height: 60 }))).toEqual(["b", "a"]);
  });

  it("can be asked about a different list and then another one, and stays right", () => {
    const index = new GridIndex();
    index.sync([rect("a", 0, 0)]);
    index.sync([rect("z", 0, 0), rect("y", 300, 0)]);
    expect(ids(index.queryBox({ x: 0, y: 0, width: 1000, height: 50 }))).toEqual(["z", "y"]);
    index.sync([rect("a", 0, 0)]);
    expect(ids(index.queryBox({ x: 0, y: 0, width: 1000, height: 50 }))).toEqual(["a"]);
  });
});

describe("GridIndex agrees with looking at every element", () => {
  const area: Box = { x: -3000, y: -2000, width: 6000, height: 4000 };
  const shapes = generateStressShapes(2500, { seed: 99, area });
  const index = new GridIndex();
  index.sync(shapes);

  it("gives exactly the elements whose padded bounds overlap the box, in scene order", () => {
    const random = createRandom(5);
    for (let i = 0; i < 300; i++) {
      const width = random() * 1500;
      const height = random() * 900;
      const box = {
        x: area.x + random() * area.width - 200,
        y: area.y + random() * area.height - 200,
        width,
        height,
      };
      const expected = shapes.filter((s) => boxesOverlap(paddedBounds(s), box));
      expect(ids(index.queryBox(box))).toEqual(ids(expected));
    }
  });

  it("holds every element once", () => {
    expect(index.size).toBe(2500);
    expect(ids(index.queryBox({ x: -1e6, y: -1e6, width: 2e6, height: 2e6 }))).toEqual(ids(shapes));
  });
});
