import { describe, expect, it } from "vitest";
import { generateStressShapes, stressArea } from "@/lib/dev/stress";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { boxesOverlap } from "@/lib/geometry/box";
import { paddedBounds } from "@/lib/spatial/grid";
import { visibleElements, visibleSceneBox } from "./culling";

const ids = (list: readonly SceneElement[]) => list.map((e) => e.id);
const rect = (id: string, x: number, y: number, props: Partial<SceneElement> = {}) =>
  createElement("rectangle", { id, x, y, width: 50, height: 40, ...props });
const screen = { x: 0, y: 0, width: 800, height: 600 };

describe("visibleSceneBox", () => {
  it("is the part of the scene that is on screen", () => {
    expect(visibleSceneBox({ x: 100, y: 50, zoom: 1 }, { width: 800, height: 600 })).toEqual({
      x: 100,
      y: 50,
      width: 800,
      height: 600,
    });
  });

  it("covers more of the scene when zoomed out and less when zoomed in", () => {
    const out = visibleSceneBox({ x: 0, y: 0, zoom: 0.5 }, { width: 800, height: 600 });
    expect(out).toMatchObject({ width: 1600, height: 1200 });
    const near = visibleSceneBox({ x: 0, y: 0, zoom: 2 }, { width: 800, height: 600 });
    expect(near).toMatchObject({ width: 400, height: 300 });
  });
});

describe("visibleElements", () => {
  it("keeps what is on screen, in order, and drops what is far away", () => {
    const list = [rect("a", 10, 10), rect("far", 9000, 9000), rect("b", 700, 500), rect("c", 0, 0)];
    expect(ids(visibleElements(list, screen))).toEqual(["a", "b", "c"]);
  });

  it("keeps an element that is only partly on screen", () => {
    const list = [rect("left", -40, 100), rect("right", 790, 100), rect("below", 100, 590)];
    expect(ids(visibleElements(list, screen))).toEqual(["left", "right", "below"]);
  });

  it("keeps an element just off screen whose thick line or wobble still reaches in", () => {
    const list = [rect("edge", 805, 100, { strokeWidth: 4 }), rect("gone", 1200, 100)];
    expect(ids(visibleElements(list, screen))).toEqual(["edge"]);
  });

  it("keeps an arrow whose head reaches in from off screen", () => {
    const arrow = createElement("arrow", { id: "arrow", x: 820, y: 100, width: 100, height: 0 });
    expect(ids(visibleElements([arrow], screen))).toEqual(["arrow"]);
  });

  it("goes by the turned box of a turned element", () => {
    // 300 x 10, a quarter turn about its middle (x 150..160 after turning and y -140 .. 160 )
    const turned = rect("turned", 1000, 300, { width: 300, height: 10, angle: Math.PI / 2 });
    const flat = rect("flat", 1000, 300, { width: 300, height: 10 });
    // the turned one reaches left to x = 1000 + 150 - 5 = 1145, so neither reaches the screen
    expect(visibleElements([turned, flat], screen)).toEqual([]);
    const moved = { ...turned, x: 650 };
    expect(ids(visibleElements([moved], screen))).toEqual(["turned"]);
  });

  it("keeps an element that is much bigger than the screen", () => {
    const huge = rect("huge", -50_000, -50_000, { width: 100_000, height: 100_000 });
    expect(ids(visibleElements([huge], screen))).toEqual(["huge"]);
  });

  it("never keeps deleted elements", () => {
    const list = [rect("a", 10, 10), rect("gone", 20, 20, { isDeleted: true })];
    expect(ids(visibleElements(list, screen))).toEqual(["a"]);
  });

  it("is empty for an empty board", () => {
    expect(visibleElements([], screen)).toEqual([]);
  });

  describe("on a big board (it uses the grid)", () => {
    const area = stressArea(3000, { x: 0, y: 0 });
    const shapes = generateStressShapes(3000, { seed: 8, area });
    const withDeleted = shapes.map((s, i) => (i % 50 === 0 ? { ...s, isDeleted: true } : s));
    const plain = (box: typeof screen) =>
      withDeleted.filter((e) => !e.isDeleted && boxesOverlap(paddedBounds(e), box));

    it("gives exactly what looking at every element gives, in scene order", () => {
      const views = [
        screen,
        { x: -800, y: -600, width: 800, height: 600 },
        { x: -3000, y: -3000, width: 6000, height: 6000 },
        { x: 5000, y: 5000, width: 800, height: 600 },
      ];
      for (const view of views) {
        expect(ids(visibleElements(withDeleted, view))).toEqual(ids(plain(view)));
      }
      expect(plain(screen).length).toBeGreaterThan(10);
    });

    it("keeps only a small part of the board for a screen-sized view", () => {
      expect(visibleElements(withDeleted, screen).length).toBeLessThan(withDeleted.length / 10);
    });
  });
});
