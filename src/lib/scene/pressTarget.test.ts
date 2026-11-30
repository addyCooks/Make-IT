import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { FRAME_PAD_PX, ROTATE_OFFSET_PX, TOUCH_HANDLE_HIT_RADIUS_PX } from "./handles";
import { pressTarget } from "./pressTarget";

const rect = (id: string, x: number, y: number, props = {}) =>
  createElement("rectangle", { id, x, y, width: 200, height: 100, ...props });

describe("pressTarget", () => {
  const a = rect("a", 100, 100); // spans 100..300 by 100..200, not filled
  const scene: SceneElement[] = [a];

  it("is the element when the press is on its outline", () => {
    const target = pressTarget(scene, [], { x: 100, y: 150 }, 1);
    expect(target.type).toBe("element");
    expect(target.type === "element" && target.element.id).toBe("a");
  });

  it("is empty canvas when nothing is there", () => {
    expect(pressTarget(scene, [], { x: 600, y: 600 }, 1)).toEqual({ type: "empty" });
  });

  it("is empty canvas inside an unfilled shape that is not selected (you can click through it)", () => {
    expect(pressTarget(scene, [], { x: 200, y: 150 }, 1)).toEqual({ type: "empty" });
  });

  it("is the topmost element when several are under the press", () => {
    const top = rect("top", 100, 100);
    const target = pressTarget([a, top], [], { x: 100, y: 150 }, 1);
    expect(target.type === "element" && target.element.id).toBe("top");
  });

  it("is a handle when the press is on one of the selection's handles", () => {
    // the se handle sits FRAME_PAD_PX outside the bottom-right corner (300, 200)
    const point = { x: 300 + FRAME_PAD_PX, y: 200 + FRAME_PAD_PX };
    const target = pressTarget(scene, ["a"], point, 1);
    expect(target.type).toBe("handle");
    if (target.type === "handle") {
      expect(target.handle).toBe("se");
      expect(target.handlePosition).toEqual(point);
      expect(target.frame.box).toEqual({ x: 100, y: 100, width: 200, height: 100 });
    }
  });

  it("takes a handle that is a fingertip away, only when asked to reach that far", () => {
    const near = { x: 300 + FRAME_PAD_PX + 14, y: 200 + FRAME_PAD_PX + 14 }; // about 20 px from the handle
    expect(pressTarget(scene, ["a"], near, 1).type).not.toBe("handle"); // a mouse has to be right on it
    const target = pressTarget(scene, ["a"], near, 1, {
      handleReachPx: TOUCH_HANDLE_HIT_RADIUS_PX,
    });
    expect(target.type === "handle" && target.handle).toBe("se");
  });

  it("is the rotation handle when the press is on it", () => {
    const point = { x: 200, y: 100 - FRAME_PAD_PX - ROTATE_OFFSET_PX };
    const target = pressTarget(scene, ["a"], point, 1);
    expect(target.type === "handle" && target.handle).toBe("rotate");
  });

  it("prefers a handle over an element that is under it", () => {
    const under = rect("under", 290, 190, { width: 60, height: 60, backgroundColor: "#ff0000" }); // a filled shape covering the se handle
    const point = { x: 300 + FRAME_PAD_PX, y: 200 + FRAME_PAD_PX };
    const target = pressTarget([a, under], ["a"], point, 1);
    expect(target.type).toBe("handle");
  });

  it("has no handles when nothing is selected", () => {
    const point = { x: 300 + FRAME_PAD_PX, y: 200 + FRAME_PAD_PX };
    expect(pressTarget(scene, [], point, 1)).toEqual({ type: "empty" });
  });

  it("is the selection when the press is inside the frame of the selection but on nothing", () => {
    expect(pressTarget(scene, ["a"], { x: 200, y: 150 }, 1)).toEqual({ type: "selection" });
  });

  it("is still empty canvas outside the frame", () => {
    expect(pressTarget(scene, ["a"], { x: 500, y: 150 }, 1)).toEqual({ type: "empty" });
  });

  it("is an element, not the selection, when another element is in the way inside the frame", () => {
    const inside = rect("inside", 150, 120, { width: 40, height: 40 });
    const target = pressTarget([a, inside], ["a"], { x: 150, y: 140 }, 1);
    expect(target.type === "element" && target.element.id).toBe("inside");
  });

  it("measures handles in screen pixels, so zooming in makes them smaller on the canvas", () => {
    // 5 scene units away from the handle: close at zoom 1 (8px reach), far at zoom 4 (2 units)
    const handle = { x: 300 + FRAME_PAD_PX, y: 200 + FRAME_PAD_PX };
    expect(pressTarget(scene, ["a"], { x: handle.x + 5, y: handle.y }, 1).type).toBe("handle");
    const zoomedHandle = { x: 300 + FRAME_PAD_PX / 4, y: 200 + FRAME_PAD_PX / 4 };
    expect(
      pressTarget(scene, ["a"], { x: zoomedHandle.x + 5, y: zoomedHandle.y }, 4).type,
    ).not.toBe("handle");
  });

  it("grabs the shape, not a handle, when the press is on the middle of its own edge", () => {
    // a selected shape's side handles sit outside its edges; the edge itself must stay draggable
    for (const zoom of [0.5, 1, 4]) {
      for (const point of [
        { x: 100, y: 150 }, // left edge
        { x: 300, y: 150 }, // right edge
        { x: 200, y: 100 }, // top edge
        { x: 200, y: 200 }, // bottom edge
      ]) {
        const target = pressTarget(scene, ["a"], point, zoom);
        expect(target.type).toBe("element");
      }
    }
  });

  it("ignores selected ids that are deleted or unknown", () => {
    const gone = rect("gone", 100, 100, { isDeleted: true });
    expect(pressTarget([gone], ["gone", "zzz"], { x: 200, y: 150 }, 1)).toEqual({ type: "empty" });
  });
});
