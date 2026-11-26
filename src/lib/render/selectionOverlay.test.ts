import { describe, expect, it, vi } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import type { Viewport } from "@/lib/geometry/viewport";
import { FRAME_PAD_PX, ROTATE_OFFSET_PX } from "@/lib/scene/handles";
import type { DrawingContext } from "./renderBoard";
import { buildOverlay, drawOverlay, type OverlayModel } from "./selectionOverlay";

const view: Viewport = { x: 0, y: 0, zoom: 1 };
const rect = (id: string, x: number, y: number, props = {}) =>
  createElement("rectangle", { id, x, y, width: 100, height: 50, ...props });

describe("buildOverlay", () => {
  it("shows nothing when nothing is selected", () => {
    const model = buildOverlay({ viewport: view, selected: [], marquee: null });
    expect(model).toEqual({ frame: null, outlines: [], handles: [], marquee: null });
  });

  it("frames a single element a few pixels outside its box, with eight handles and a rotation handle", () => {
    const model = buildOverlay({ viewport: view, selected: [rect("a", 0, 0)], marquee: null });
    const pad = FRAME_PAD_PX;
    expect(model.frame?.dashed).toBe(false);
    expect(model.frame?.corners).toEqual([
      { x: -pad, y: -pad },
      { x: 100 + pad, y: -pad },
      { x: 100 + pad, y: 50 + pad },
      { x: -pad, y: 50 + pad },
    ]);
    expect(model.handles.map((h) => h.name)).toEqual([
      "nw",
      "n",
      "ne",
      "e",
      "se",
      "s",
      "sw",
      "w",
      "rotate",
    ]);
    const rotate = model.handles.find((h) => h.name === "rotate")!;
    expect(rotate.position).toEqual({ x: 50, y: -pad - ROTATE_OFFSET_PX });
    expect(model.outlines).toEqual([]); // one element: the frame is its outline
  });

  it("keeps the frame the same distance from the shape on screen when zoomed, and moves it with the shape", () => {
    const zoomed: Viewport = { x: 10, y: 20, zoom: 2 };
    const model = buildOverlay({
      viewport: zoomed,
      selected: [rect("a", 110, 120)],
      marquee: null,
    });
    // the shape's top-left is at screen (200, 200); the frame sits FRAME_PAD_PX outside it
    expect(model.frame?.corners[0]).toEqual({ x: 200 - FRAME_PAD_PX, y: 200 - FRAME_PAD_PX });
    // the shape is 200 x 100 on screen
    expect(model.frame?.corners[2]).toEqual({ x: 400 + FRAME_PAD_PX, y: 300 + FRAME_PAD_PX });
  });

  it("turns the frame with a rotated element", () => {
    const turned = rect("a", 0, 0, { angle: Math.PI / 2 }); // 100 x 50 turned a quarter
    const model = buildOverlay({ viewport: view, selected: [turned], marquee: null });
    const xs = model.frame!.corners.map((c) => c.x);
    const ys = model.frame!.corners.map((c) => c.y);
    expect(Math.min(...xs)).toBeCloseTo(25 - FRAME_PAD_PX); // 50 wide, centred on x = 50
    expect(Math.max(...xs)).toBeCloseTo(75 + FRAME_PAD_PX);
    expect(Math.min(...ys)).toBeCloseTo(-25 - FRAME_PAD_PX); // 100 tall, centred on y = 25
    expect(Math.max(...ys)).toBeCloseTo(75 + FRAME_PAD_PX);
  });

  it("gives text corner handles only", () => {
    const text = createElement("text", { id: "t", x: 0, y: 0, width: 80, height: 25, text: "hi" });
    const model = buildOverlay({ viewport: view, selected: [text], marquee: null });
    expect(model.handles.map((h) => h.name)).toEqual(["nw", "ne", "se", "sw", "rotate"]);
  });

  it("outlines every element separately when several are selected, plus one frame around all", () => {
    const selected = [rect("a", 0, 0), rect("b", 300, 100)];
    const model = buildOverlay({ viewport: view, selected, marquee: null });
    expect(model.outlines).toHaveLength(2);
    expect(model.frame?.dashed).toBe(false);
    expect(model.frame?.corners[0]).toEqual({ x: -FRAME_PAD_PX, y: -FRAME_PAD_PX });
    expect(model.frame?.corners[2]).toEqual({ x: 400 + FRAME_PAD_PX, y: 150 + FRAME_PAD_PX });
  });

  it("shows a group as one dashed frame, without outlines for the shapes inside", () => {
    const selected: SceneElement[] = [
      rect("a", 0, 0, { groupIds: ["g"] }),
      rect("b", 300, 100, { groupIds: ["g"] }),
    ];
    const model = buildOverlay({ viewport: view, selected, marquee: null });
    expect(model.frame?.dashed).toBe(true);
    expect(model.outlines).toEqual([]);
    expect(model.handles).toHaveLength(9);
  });

  it("turns the box being dragged on empty canvas into screen pixels", () => {
    const zoomed: Viewport = { x: 10, y: 10, zoom: 2 };
    const model = buildOverlay({
      viewport: zoomed,
      selected: [],
      marquee: { x: 20, y: 30, width: 50, height: 25 },
    });
    expect(model.marquee).toEqual({ x: 20, y: 40, width: 100, height: 50 });
    expect(model.frame).toBeNull();
  });
});

function fakeContext() {
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
  };
  return { ctx, drawing: ctx as unknown as DrawingContext };
}

const square = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

describe("drawOverlay", () => {
  it("draws nothing for an empty overlay", () => {
    const { ctx, drawing } = fakeContext();
    drawOverlay(drawing, { frame: null, outlines: [], handles: [], marquee: null });
    expect(ctx.stroke).not.toHaveBeenCalled();
    expect(ctx.fill).not.toHaveBeenCalled();
  });

  it("draws the frame, a square for each side handle and a circle for the rotation handle", () => {
    const { ctx, drawing } = fakeContext();
    const model = buildOverlay({ viewport: view, selected: [rect("a", 0, 0)], marquee: null });
    drawOverlay(drawing, model);
    expect(ctx.arc).toHaveBeenCalledTimes(1); // the rotation handle is round
    expect(ctx.stroke.mock.calls.length).toBeGreaterThanOrEqual(10); // frame + 9 handles
    expect(ctx.save).toHaveBeenCalledTimes(ctx.restore.mock.calls.length);
  });

  it("draws a group's frame dashed, and a single element's frame without dashes", () => {
    const empty: Omit<OverlayModel, "frame"> = { outlines: [], handles: [], marquee: null };

    const dashed = fakeContext();
    drawOverlay(dashed.drawing, { ...empty, frame: { corners: square, dashed: true } });
    expect(dashed.ctx.setLineDash).toHaveBeenCalledWith([6, 4]);

    const solid = fakeContext();
    drawOverlay(solid.drawing, { ...empty, frame: { corners: square, dashed: false } });
    expect(solid.ctx.setLineDash).not.toHaveBeenCalledWith([6, 4]);
  });

  it("fills and outlines the selection box", () => {
    const { ctx, drawing } = fakeContext();
    drawOverlay(drawing, {
      frame: null,
      outlines: [],
      handles: [],
      marquee: { x: 5, y: 5, width: 40, height: 30 },
    });
    expect(ctx.fill).toHaveBeenCalledTimes(1);
    expect(ctx.stroke).toHaveBeenCalledTimes(1);
  });
});
