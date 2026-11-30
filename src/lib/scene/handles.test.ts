import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import {
  FRAME_PAD_PX,
  HANDLE_HIT_RADIUS_PX,
  ROTATE_OFFSET_PX,
  getHandles,
  getSelectionFrame,
  handleHitRadius,
  TOUCH_HANDLE_HIT_RADIUS_PX,
  handleKindsFor,
  handleLayout,
  hitHandle,
  resizeCursor,
} from "./handles";

describe("handleLayout", () => {
  it("keeps the handles the same size on screen, whatever the zoom", () => {
    expect(handleLayout(1, "all")).toEqual({
      pad: FRAME_PAD_PX,
      rotateOffset: ROTATE_OFFSET_PX,
      kinds: "all",
    });
    expect(handleLayout(2, "corners")).toEqual({
      pad: FRAME_PAD_PX / 2,
      rotateOffset: ROTATE_OFFSET_PX / 2,
      kinds: "corners",
    });
    expect(handleLayout(0.5, "all").pad).toBe(FRAME_PAD_PX * 2);
  });

  it("has a click reach that is also the same on screen", () => {
    expect(handleHitRadius(1)).toBe(HANDLE_HIT_RADIUS_PX);
    expect(handleHitRadius(4)).toBe(HANDLE_HIT_RADIUS_PX / 4);
  });

  it("can have a bigger reach, for a finger, which is also the same on screen", () => {
    expect(handleHitRadius(1, 20)).toBe(20);
    expect(handleHitRadius(4, 20)).toBe(5);
    expect(TOUCH_HANDLE_HIT_RADIUS_PX).toBeGreaterThan(HANDLE_HIT_RADIUS_PX * 2);
  });
});

const rect = (props: { x: number; y: number; width: number; height: number; angle?: number }) =>
  createElement("rectangle", props);

describe("getSelectionFrame", () => {
  it("is null when nothing is selected", () => {
    expect(getSelectionFrame([])).toBeNull();
  });

  it("is the element's own box and angle for a single element, so the handles turn with it", () => {
    const frame = getSelectionFrame([rect({ x: 10, y: 20, width: 100, height: 50, angle: 0.5 })]);
    expect(frame).toEqual({ box: { x: 10, y: 20, width: 100, height: 50 }, angle: 0.5 });
  });

  it("is the upright box around everything for several elements", () => {
    const frame = getSelectionFrame([
      rect({ x: 0, y: 0, width: 10, height: 10 }),
      rect({ x: 100, y: 50, width: 20, height: 20, angle: 0.3 }),
    ]);
    expect(frame).not.toBeNull();
    const { box, angle } = frame!;
    expect(angle).toBe(0);
    expect(box.x).toBeLessThanOrEqual(0);
    expect(box.x + box.width).toBeGreaterThanOrEqual(120);
  });
});

describe("getHandles", () => {
  const frame = { box: { x: 0, y: 0, width: 100, height: 50 }, angle: 0 };
  const options = { pad: 10, rotateOffset: 20, kinds: "all" as const };
  const positions = (frameArg = frame, opts = options) =>
    Object.fromEntries(getHandles(frameArg, opts).map((h) => [h.name, h.position]));

  it("puts eight resize handles around the padded box, and the rotation handle above it", () => {
    expect(positions()).toEqual({
      nw: { x: -10, y: -10 },
      n: { x: 50, y: -10 },
      ne: { x: 110, y: -10 },
      e: { x: 110, y: 25 },
      se: { x: 110, y: 60 },
      s: { x: 50, y: 60 },
      sw: { x: -10, y: 60 },
      w: { x: -10, y: 25 },
      rotate: { x: 50, y: -30 },
    });
  });

  it("turns the handles with the frame, around its centre", () => {
    const turned = positions({ ...frame, angle: Math.PI / 2 });
    expect(turned.nw.x).toBeCloseTo(85);
    expect(turned.nw.y).toBeCloseTo(-35);
    // the rotation handle was straight above the centre; a quarter turn puts it to the right
    expect(turned.rotate.x).toBeCloseTo(50 + 25 + 20 + 10);
    expect(turned.rotate.y).toBeCloseTo(25);
  });

  it("can leave out the side handles (text can only be resized from its corners)", () => {
    const names = getHandles(frame, { ...options, kinds: "corners" }).map((h) => h.name);
    expect(names).toEqual(["nw", "ne", "se", "sw", "rotate"]);
  });
});

describe("hitHandle", () => {
  const frame = { box: { x: 0, y: 0, width: 100, height: 50 }, angle: 0 };
  const options = { pad: 10, rotateOffset: 20, kinds: "all" as const, radius: 6 };

  it("finds the handle under the pointer", () => {
    expect(hitHandle(frame, { x: 112, y: -8 }, options)).toBe("ne");
    expect(hitHandle(frame, { x: 50, y: -31 }, options)).toBe("rotate");
    expect(hitHandle(frame, { x: -10, y: 26 }, options)).toBe("w");
  });

  it("is null away from every handle", () => {
    expect(hitHandle(frame, { x: 50, y: 25 }, options)).toBeNull();
    expect(hitHandle(frame, { x: 130, y: 25 }, options)).toBeNull();
  });

  it("is null for a side handle when only the corners are allowed", () => {
    expect(hitHandle(frame, { x: 50, y: -10 }, { ...options, kinds: "corners" })).toBeNull();
  });

  it("finds handles of a turned frame where they are drawn", () => {
    const turned = { ...frame, angle: Math.PI / 2 };
    expect(hitHandle(turned, { x: 85, y: -35 }, options)).toBe("nw");
  });
});

describe("handleKindsFor", () => {
  it("lets text be resized from the corners only, and everything else from all sides", () => {
    const text = createElement("text", { x: 0, y: 0, width: 50, height: 20, text: "hi" });
    expect(handleKindsFor([text])).toBe("corners");
    expect(handleKindsFor([rect({ x: 0, y: 0, width: 5, height: 5 })])).toBe("all");
    expect(handleKindsFor([text, rect({ x: 0, y: 0, width: 5, height: 5 })])).toBe("all");
  });
});

describe("resizeCursor", () => {
  it("points along the way the handle pulls", () => {
    expect(resizeCursor("n", 0)).toBe("ns-resize");
    expect(resizeCursor("s", 0)).toBe("ns-resize");
    expect(resizeCursor("e", 0)).toBe("ew-resize");
    expect(resizeCursor("w", 0)).toBe("ew-resize");
    expect(resizeCursor("nw", 0)).toBe("nwse-resize");
    expect(resizeCursor("se", 0)).toBe("nwse-resize");
    expect(resizeCursor("ne", 0)).toBe("nesw-resize");
    expect(resizeCursor("sw", 0)).toBe("nesw-resize");
  });

  it("turns with a rotated frame", () => {
    expect(resizeCursor("e", Math.PI / 2)).toBe("ns-resize");
    expect(resizeCursor("n", Math.PI / 2)).toBe("ew-resize");
    expect(resizeCursor("se", Math.PI / 2)).toBe("nesw-resize");
    expect(resizeCursor("e", Math.PI)).toBe("ew-resize");
    expect(resizeCursor("se", Math.PI / 4)).toBe("ns-resize");
  });

  it("is a grabbing hand for the rotation handle", () => {
    expect(resizeCursor("rotate", 1.2)).toBe("grab");
  });
});
