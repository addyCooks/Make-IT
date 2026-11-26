import { describe, expect, it, vi } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import type { ElementRenderer } from "@/lib/render/elementRenderer";
import { exportBounds } from "./bounds";
import { MAX_CANVAS_AREA, MAX_CANVAS_SIDE, renderToCanvas } from "./png";

const rect = (props: Partial<SceneElement> = {}) =>
  createElement("rectangle", { id: "r", x: 100, y: 50, width: 200, height: 80, ...props });

/** Fakes for the canvas and the renderer, recording what happens and in which order. */
function setup() {
  const events: string[] = [];
  const ctx = {
    fillStyle: "",
    setTransform: vi.fn((...args: number[]) => events.push(`transform ${args.join(",")}`)),
    fillRect: vi.fn((...args: number[]) =>
      events.push(`fillRect ${args.join(",")} ${ctx.fillStyle}`),
    ),
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
  const renderer = {
    setTheme: vi.fn((theme: string) => events.push(`theme ${theme}`)),
    renderElements: vi.fn(() => events.push("draw")),
    cacheSize: () => 0,
  } as unknown as ElementRenderer;
  const deps = {
    createCanvas: (width: number, height: number) => {
      canvas.width = width; // like the real thing: a new canvas of the size that was asked for
      canvas.height = height;
      return canvas;
    },
    createRenderer: () => renderer,
  };
  return { events, ctx, canvas, renderer, deps };
}

const options = { background: true, theme: "light" as const, scale: 1 };

describe("renderToCanvas", () => {
  it("makes a canvas as big as the picture, times the scale", () => {
    const bounds = exportBounds([rect()])!;
    for (const scale of [1, 2, 3]) {
      const { deps } = setup();
      const result = renderToCanvas([rect()], { ...options, scale }, deps);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.canvas.width).toBe(Math.ceil(bounds.width * scale));
      expect(result.canvas.height).toBe(Math.ceil(bounds.height * scale));
    }
  });

  it("paints the paper colour first, then the drawing, in the right place and size", () => {
    const { events, deps } = setup();
    renderToCanvas([rect()], { ...options, scale: 2 }, deps);
    const bounds = exportBounds([rect()])!;
    expect(events[0]).toMatch(/^theme light$/);
    expect(events[1]).toBe(
      `fillRect 0,0,${Math.ceil(bounds.width * 2)},${Math.ceil(bounds.height * 2)} #ffffff`,
    );
    // the drawing is moved so its top-left corner is the corner of the picture, and doubled
    expect(events[2]).toBe(`transform 2,0,0,2,${-bounds.x * 2},${-bounds.y * 2}`);
    expect(events[3]).toBe("draw");
  });

  it("uses the dark paper colour and the dark theme for the dark theme", () => {
    const { events, deps } = setup();
    renderToCanvas([rect()], { ...options, theme: "dark" }, deps);
    expect(events[0]).toBe("theme dark");
    expect(events[1]).toMatch(/#121212$/);
  });

  it("leaves the picture see-through when the background is switched off", () => {
    const { events, ctx, deps } = setup();
    renderToCanvas([rect()], { ...options, background: false }, deps);
    expect(ctx.fillRect).not.toHaveBeenCalled();
    expect(events).toContain("draw");
  });

  it("draws every element it is given", () => {
    const { renderer, deps } = setup();
    const elements = [rect({ id: "a" }), rect({ id: "b" })];
    renderToCanvas(elements, options, deps);
    expect(renderer.renderElements).toHaveBeenCalledWith(expect.anything(), elements);
  });

  it("says there is nothing to export for an empty scene", () => {
    const { deps } = setup();
    const result = renderToCanvas([], options, deps);
    expect(result).toEqual({ ok: false, error: expect.stringMatching(/nothing to export/i) });
    expect(renderToCanvas([rect({ isDeleted: true })], options, deps).ok).toBe(false);
  });

  it("refuses a picture too big for the browser to make, and suggests a smaller scale", () => {
    const { deps } = setup();
    const huge = rect({ width: MAX_CANVAS_SIDE, height: 100 });
    const result = renderToCanvas([huge], { ...options, scale: 1 }, deps);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/too big/i);

    const wide = rect({
      width: Math.sqrt(MAX_CANVAS_AREA) + 500,
      height: Math.sqrt(MAX_CANVAS_AREA),
    });
    expect(renderToCanvas([wide], options, deps).ok).toBe(false);
    // the same picture at a smaller scale is fine
    expect(
      renderToCanvas([rect({ width: 6000, height: 4000 })], { ...options, scale: 1 }, deps).ok,
    ).toBe(true);
    expect(
      renderToCanvas([rect({ width: 6000, height: 4000 })], { ...options, scale: 3 }, deps).ok,
    ).toBe(false);
  });
});
