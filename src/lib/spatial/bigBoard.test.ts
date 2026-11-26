import { describe, expect, it } from "vitest";
import { generateStressShapes, createRandom } from "@/lib/dev/stress";
import { findBindTarget, isBindable } from "@/lib/elements/binding";
import { getElementBounds } from "@/lib/elements/bounds";
import { getElementAtPoint, hitTestElement } from "@/lib/elements/hitTest";
import type { SceneElement } from "@/lib/elements/types";
import { boxContainsBox, type Box } from "@/lib/geometry/box";
import type { Point } from "@/lib/geometry/viewport";
import { outermostGroupId } from "@/lib/scene/groups";
import { idsInBox } from "@/lib/scene/selection";

/**
 * On a big board the three "what is here?" questions use the grid instead of looking at every
 * element. These tests make sure the answers stay exactly the same as looking at every element
 * (the plain versions are written out here), and that the grid really saves work.
 */

const area: Box = { x: -3000, y: -2000, width: 6000, height: 4000 };
const shapes = generateStressShapes(2500, { seed: 21, area });
// some of them in groups of three, and a few groups inside bigger groups
const board: SceneElement[] = shapes.map((shape, i) => {
  if (i >= 300) return shape;
  const small = `g${Math.floor(i / 3)}`;
  const groupIds = i < 60 ? [small, `outer${Math.floor(i / 12)}`] : [small];
  return { ...shape, groupIds };
});
// a few deleted ones that sit where others are
const withDeleted = board.map((e, i) => (i % 97 === 0 ? { ...e, isDeleted: true } : e));

function plainElementAt(list: readonly SceneElement[], point: Point, tolerance: number) {
  for (let i = list.length - 1; i >= 0; i--) {
    if (hitTestElement(list[i], point, tolerance)) return list[i];
  }
  return null;
}

function plainBindTarget(
  list: readonly SceneElement[],
  point: Point,
  tolerance: number,
  exclude: readonly string[] = [],
) {
  for (let i = list.length - 1; i >= 0; i--) {
    const element = list[i];
    if (!isBindable(element) || exclude.includes(element.id)) continue;
    const solid =
      element.backgroundColor === "transparent"
        ? { ...element, backgroundColor: "#000000" }
        : element;
    if (hitTestElement(solid, point, tolerance)) return element;
  }
  return null;
}

function plainIdsInBox(elements: readonly SceneElement[], box: Box): string[] {
  const live = elements.filter((element) => !element.isDeleted);
  const inside = new Set(
    live.filter((element) => boxContainsBox(box, getElementBounds(element))).map((el) => el.id),
  );
  return live
    .filter((element) => {
      if (!inside.has(element.id)) return false;
      const group = outermostGroupId(element);
      if (group === null) return true;
      return live.every((other) => outermostGroupId(other) !== group || inside.has(other.id));
    })
    .map((element) => element.id);
}

/** Points on and around the shapes (so there are real hits), plus points on empty canvas. */
function samplePoints(list: readonly SceneElement[], count: number, seed: number): Point[] {
  const random = createRandom(seed);
  const points: Point[] = [];
  for (let i = 0; i < count; i++) {
    const element = list[Math.floor(random() * list.length)];
    const pick = random();
    if (pick < 0.3) {
      points.push({ x: element.x + element.width / 2, y: element.y + element.height / 2 });
    } else if (pick < 0.6) {
      // on or just off the outline of its box
      points.push({
        x: element.x + random() * element.width,
        y: element.y + (random() < 0.5 ? -3 : element.height + 3) * (random() < 0.5 ? 0 : 1),
      });
    } else if (pick < 0.8) {
      points.push({ x: element.x + element.width + random() * 40, y: element.y + random() * 40 });
    } else {
      points.push({
        x: area.x + random() * area.width,
        y: area.y + random() * area.height,
      });
    }
  }
  return points;
}

describe("getElementAtPoint on a big board", () => {
  it("gives the same element as looking at every element, at any zoom", () => {
    let hits = 0;
    for (const tolerance of [0, 6, 60]) {
      for (const point of samplePoints(withDeleted, 250, 1)) {
        const found = getElementAtPoint(withDeleted, point, tolerance);
        expect(found?.id ?? null).toBe(plainElementAt(withDeleted, point, tolerance)?.id ?? null);
        if (found) hits++;
      }
    }
    expect(hits).toBeGreaterThan(200); // the test really did find things
  });

  it("looks at only a few elements instead of all of them", () => {
    let reads = 0;
    const counted = withDeleted.map((element) => {
      const copy = { ...element };
      Object.defineProperty(copy, "backgroundColor", {
        enumerable: true,
        get() {
          reads++;
          return element.backgroundColor;
        },
      });
      return copy as SceneElement;
    });
    getElementAtPoint(counted, { x: 10, y: 10 }, 6); // the first question builds the grid
    reads = 0;
    getElementAtPoint(counted, { x: 500, y: -300 }, 6);
    expect(reads).toBeLessThan(150);
  });
});

describe("findBindTarget on a big board", () => {
  it("gives the same shape as looking at every element", () => {
    let hits = 0;
    for (const tolerance of [6, 40]) {
      for (const point of samplePoints(withDeleted, 250, 2)) {
        const found = findBindTarget(withDeleted, point, tolerance);
        expect(found?.id ?? null).toBe(plainBindTarget(withDeleted, point, tolerance)?.id ?? null);
        if (found) hits++;
        const skip = found ? [found.id] : [];
        expect(findBindTarget(withDeleted, point, tolerance, skip)?.id ?? null).toBe(
          plainBindTarget(withDeleted, point, tolerance, skip)?.id ?? null,
        );
      }
    }
    expect(hits).toBeGreaterThan(100);
  });
});

describe("idsInBox on a big board", () => {
  const random = createRandom(3);
  const boxes: Box[] = Array.from({ length: 120 }, () => ({
    x: area.x + random() * area.width - 300,
    y: area.y + random() * area.height - 300,
    width: random() * 900,
    height: random() * 600,
  }));

  it("gives the same ids, in the same order, as looking at every element", () => {
    let total = 0;
    for (const box of boxes) {
      const found = idsInBox(withDeleted, box);
      expect(found).toEqual(plainIdsInBox(withDeleted, box));
      total += found.length;
    }
    expect(total).toBeGreaterThan(50);
  });

  it("takes a group only when all of it is inside, also when the box is big", () => {
    const wide: Box = { x: -400, y: -300, width: 5000, height: 3500 };
    expect(idsInBox(withDeleted, wide)).toEqual(plainIdsInBox(withDeleted, wide));
    const everything: Box = { x: -1e6, y: -1e6, width: 2e6, height: 2e6 };
    expect(idsInBox(withDeleted, everything)).toEqual(plainIdsInBox(withDeleted, everything));
    expect(idsInBox(withDeleted, everything)).toHaveLength(
      withDeleted.filter((e) => !e.isDeleted).length,
    );
  });

  it("looks at only a few elements instead of all of them", () => {
    let reads = 0;
    const counted = withDeleted.map((element) => {
      const copy = { ...element };
      Object.defineProperty(copy, "angle", {
        enumerable: true,
        get() {
          reads++;
          return element.angle;
        },
      });
      return copy as SceneElement;
    });
    const box = { x: 400, y: 300, width: 300, height: 200 };
    idsInBox(counted, box); // builds the grid
    reads = 0;
    idsInBox(counted, { x: 410, y: 310, width: 300, height: 200 });
    expect(reads).toBeLessThan(200);
  });
});
