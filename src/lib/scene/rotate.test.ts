import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { applyPatches } from "./patch";
import { normalizeAngle, rotateElements, rotationDelta } from "./rotate";

const DEG = Math.PI / 180;
const rect = (props: { id: string; x: number; y: number; angle?: number }) =>
  createElement("rectangle", { width: 100, height: 100, ...props });

describe("normalizeAngle", () => {
  it("keeps an angle between 0 and a full turn", () => {
    expect(normalizeAngle(-Math.PI / 2)).toBeCloseTo((3 * Math.PI) / 2);
    expect(normalizeAngle(5 * Math.PI)).toBeCloseTo(Math.PI);
    expect(normalizeAngle(1)).toBe(1);
    expect(normalizeAngle(0)).toBe(0);
  });
});

describe("rotationDelta", () => {
  const center = { x: 0, y: 0 };
  const noSnap = { snap: false, startAngle: 0 };

  it("is how far the pointer has gone around the centre (clockwise is positive)", () => {
    // from straight above to straight right: a quarter turn clockwise on screen
    const delta = rotationDelta(center, { x: 0, y: -10 }, { x: 10, y: 0 }, noSnap);
    expect(delta).toBeCloseTo(Math.PI / 2);
  });

  it("is negative when the pointer goes the other way", () => {
    const delta = rotationDelta(center, { x: 0, y: -10 }, { x: -10, y: 0 }, noSnap);
    expect(delta).toBeCloseTo(-Math.PI / 2);
  });

  it("is zero when the pointer has not moved around the centre", () => {
    expect(rotationDelta(center, { x: 0, y: -10 }, { x: 0, y: -50 }, noSnap)).toBeCloseTo(0);
  });

  describe("with Shift (snap to steps of 15 degrees)", () => {
    const start = { x: 0, y: -10 };
    const at = (degrees: number) => ({
      x: Math.sin(degrees * DEG) * 10,
      y: -Math.cos(degrees * DEG) * 10,
    });

    it("rounds the new angle to the nearest 15 degrees", () => {
      expect(rotationDelta(center, start, at(20), { snap: true, startAngle: 0 })).toBeCloseTo(
        15 * DEG,
      );
      expect(rotationDelta(center, start, at(5), { snap: true, startAngle: 0 })).toBeCloseTo(0);
      expect(rotationDelta(center, start, at(100), { snap: true, startAngle: 0 })).toBeCloseTo(
        105 * DEG,
      );
    });

    it("snaps the final angle, not the change, when the element already has an angle", () => {
      // starts at 10 degrees; a 20 degree drag gives 30, which is already a multiple of 15
      expect(
        rotationDelta(center, start, at(20), { snap: true, startAngle: 10 * DEG }),
      ).toBeCloseTo(20 * DEG);
      // a 3 degree drag gives 13, which snaps to 15: a change of 5
      expect(rotationDelta(center, start, at(3), { snap: true, startAngle: 10 * DEG })).toBeCloseTo(
        5 * DEG,
      );
    });
  });
});

describe("rotateElements", () => {
  it("turns a single element around its own centre by changing only its angle", () => {
    const a = rect({ id: "a", x: 10, y: 20 });
    const patches = rotateElements([a], Math.PI / 2);
    expect(patches).toHaveLength(1);
    expect(patches[0].changes).toEqual({ angle: Math.PI / 2 });
  });

  it("adds to the angle the element already has, and wraps around", () => {
    const a = rect({ id: "a", x: 0, y: 0, angle: (3 * Math.PI) / 2 });
    const [next] = applyPatches([a], rotateElements([a], Math.PI));
    expect(next.angle).toBeCloseTo(Math.PI / 2);
  });

  it("turns several elements around the centre of all of them", () => {
    const a = rect({ id: "a", x: 0, y: 0 }); // centre (50, 50)
    const b = rect({ id: "b", x: 200, y: 0 }); // centre (250, 50); together the centre is (150, 50)
    const next: readonly SceneElement[] = applyPatches([a, b], rotateElements([a, b], Math.PI));
    expect(next[0].x).toBeCloseTo(200);
    expect(next[0].y).toBeCloseTo(0);
    expect(next[0].angle).toBeCloseTo(Math.PI);
    expect(next[1].x).toBeCloseTo(0);
    expect(next[1].y).toBeCloseTo(0);
    expect(next[1].angle).toBeCloseTo(Math.PI);
  });

  it("gives no patches for a turn of zero", () => {
    expect(rotateElements([rect({ id: "a", x: 0, y: 0 })], 0)).toEqual([]);
  });
});
