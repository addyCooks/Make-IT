import { describe, expect, it, vi } from "vitest";
import { createElement } from "@/lib/elements/create";
import { createElementRenderer } from "./elementRenderer";
import type { DrawingContext } from "./renderBoard";
import type { ShapeGenerator } from "./shapeDrawables";

function setup() {
  const ctx = {
    globalAlpha: 1,
    fillStyle: "",
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    fill: vi.fn(),
  };
  const alphaWhenDrawn: number[] = [];
  const generator = Object.fromEntries(
    ["rectangle", "ellipse", "polygon", "linearPath", "curve", "path"].map((method) => [
      method,
      vi.fn(() => ({ fake: method })),
    ]),
  );
  const renderer = createElementRenderer({
    generator: generator as unknown as ShapeGenerator,
    drawDrawable: () => alphaWhenDrawn.push(ctx.globalAlpha),
    createPath: (d) => ({ path: d }) as unknown as Path2D,
    measureText: (text) => text.length * 10,
    fontMetrics: () => ({ ascent: 16, descent: 6 }),
  });
  return { ctx, drawing: ctx as unknown as DrawingContext, alphaWhenDrawn, renderer };
}

// a box at 100,50 that is 200 x 80, so its middle is 200,90
const box = () => createElement("rectangle", { x: 100, y: 50, width: 200, height: 80 });

describe("drawing an element that is appearing", () => {
  it("grows it around its middle", () => {
    const { ctx, drawing, renderer } = setup();
    const el = box();
    renderer.renderElements(drawing, [el], undefined, {
      appear: new Map([[el.id, { scale: 0.5, opacity: 1 }]]),
    });
    expect(ctx.translate).toHaveBeenCalledWith(200, 90);
    expect(ctx.scale).toHaveBeenCalledWith(0.5, 0.5);
    expect(ctx.translate).toHaveBeenCalledWith(-200, -90);
  });

  it("fades it in on top of its own opacity", () => {
    const { drawing, alphaWhenDrawn, renderer } = setup();
    const el = createElement("rectangle", { x: 0, y: 0, width: 50, height: 50, opacity: 80 });
    renderer.renderElements(drawing, [el], undefined, {
      appear: new Map([[el.id, { scale: 1, opacity: 0.5 }]]),
    });
    expect(alphaWhenDrawn[0]).toBeCloseTo(0.4, 5);
  });

  it("leaves other elements alone", () => {
    const { ctx, drawing, alphaWhenDrawn, renderer } = setup();
    const appearing = box();
    const other = createElement("rectangle", { x: 0, y: 0, width: 50, height: 50 });
    renderer.renderElements(drawing, [other, appearing], undefined, {
      appear: new Map([[appearing.id, { scale: 0.5, opacity: 0.5 }]]),
    });
    expect(ctx.scale).toHaveBeenCalledTimes(1);
    expect(alphaWhenDrawn).toEqual([1, 0.5]);
  });

  it("draws normally with no appear list", () => {
    const { ctx, drawing, renderer } = setup();
    renderer.renderElements(drawing, [box()]);
    expect(ctx.scale).not.toHaveBeenCalled();
  });
});
