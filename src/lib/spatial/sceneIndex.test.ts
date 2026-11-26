import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { generateStressShapes, stressArea } from "@/lib/dev/stress";
import { boxesOverlap } from "@/lib/geometry/box";
import { paddedBounds } from "./grid";
import { INDEX_THRESHOLD, candidatesInBox, candidatesNearPoint, getSceneIndex } from "./sceneIndex";

const ids = (list: readonly SceneElement[]) => list.map((e) => e.id);
const small = Array.from({ length: INDEX_THRESHOLD - 1 }, (_, i) =>
  createElement("rectangle", { id: `s${i}`, x: i * 300, y: 0, width: 50, height: 50 }),
);
const big = generateStressShapes(1500, { seed: 4, area: stressArea(1500, { x: 0, y: 0 }) });

describe("getSceneIndex", () => {
  it("gives an index that matches the list it was asked about", () => {
    const index = getSceneIndex(big);
    expect(index.size).toBe(big.length);
    expect(
      ids(getSceneIndex(big.slice(0, 10)).queryBox({ x: -1e6, y: -1e6, width: 2e6, height: 2e6 })),
    ).toEqual(ids(big.slice(0, 10)));
  });

  it("is the same object each time, so it is built once and kept up to date", () => {
    expect(getSceneIndex(big)).toBe(getSceneIndex(big.slice()));
  });
});

describe("candidatesNearPoint and candidatesInBox", () => {
  it("hand back the whole list for a short one: looking at everything is cheap there", () => {
    expect(candidatesNearPoint(small, { x: 0, y: 0 }, 6)).toBe(small);
    expect(candidatesInBox(small, { x: 0, y: 0, width: 10, height: 10 })).toBe(small);
  });

  it("narrow a big list down to the elements that could be there, in scene order", () => {
    const point = { x: 100, y: 100 };
    const near = candidatesNearPoint(big, point, 6);
    expect(near.length).toBeLessThan(big.length / 10);
    const box = { x: 94, y: 94, width: 12, height: 12 };
    expect(ids(near)).toEqual(ids(big.filter((e) => boxesOverlap(paddedBounds(e), box))));
  });

  it("find the elements that could touch a box", () => {
    const box = { x: -300, y: -200, width: 600, height: 400 };
    expect(ids(candidatesInBox(big, box))).toEqual(
      ids(big.filter((e) => boxesOverlap(paddedBounds(e), box))),
    );
  });
});
