import { describe, expect, it, vi } from "vitest";
import { createElement, updateElement } from "@/lib/elements/create";
import { normalizePoints } from "@/lib/elements/linear";
import type { SceneElement } from "@/lib/elements/types";
import { themeColor } from "@/lib/style/theme";
import { createElementRenderer } from "./elementRenderer";
import { fontString } from "./fonts";
import type { DrawingContext } from "./renderBoard";
import type { ShapeGenerator } from "./shapeDrawables";

/**
 * `fontMetrics` defaults to a font whose full height (16 + 6 = 22) is a bit more than its size (20),
 * like many handwriting fonts.
 */
function setup(fontMetrics = () => ({ ascent: 16, descent: 6 })) {
  const methodCalls: string[] = [];
  const generator = Object.fromEntries(
    ["rectangle", "ellipse", "polygon", "linearPath", "curve", "path"].map((method) => [
      method,
      vi.fn(() => {
        methodCalls.push(method);
        return { fake: method };
      }),
    ]),
  );

  const ctx = {
    globalAlpha: 1,
    fillStyle: "",
    font: "",
    textAlign: "start",
    textBaseline: "alphabetic",
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fill: vi.fn(),
    fillText: vi.fn(),
  };

  const alphaWhenDrawn: number[] = [];
  const drawn: unknown[] = [];
  const renderer = createElementRenderer({
    generator: generator as unknown as ShapeGenerator,
    drawDrawable: (drawable) => {
      drawn.push(drawable);
      alphaWhenDrawn.push(ctx.globalAlpha);
    },
    createPath: (d) => ({ path: d }) as unknown as Path2D,
    measureText: (text) => text.length * 10,
    fontMetrics,
  });

  return {
    ctx,
    drawing: ctx as unknown as DrawingContext,
    generator,
    methodCalls,
    drawn,
    alphaWhenDrawn,
    renderer,
  };
}

const rect = (props = {}) =>
  createElement("rectangle", { x: 100, y: 50, width: 200, height: 80, edges: "sharp", ...props });

describe("createElementRenderer", () => {
  it("draws a shape with its rough.js drawing", () => {
    const { drawing, drawn, renderer } = setup();
    renderer.renderElements(drawing, [rect()]);
    expect(drawn).toEqual([{ fake: "rectangle" }]);
  });

  it("draws elements in list order: back to front", () => {
    const { drawing, methodCalls, drawn, renderer } = setup();
    renderer.renderElements(drawing, [
      rect(),
      createElement("ellipse", { x: 0, y: 0, width: 50, height: 50 }),
    ]);
    expect(methodCalls).toEqual(["rectangle", "ellipse"]);
    expect(drawn).toEqual([{ fake: "rectangle" }, { fake: "ellipse" }]);
  });

  it("skips deleted elements", () => {
    const { drawing, drawn, renderer } = setup();
    renderer.renderElements(drawing, [rect({ isDeleted: true })]);
    expect(drawn).toEqual([]);
  });

  it("skips the elements it is told to hide (the text being edited)", () => {
    const { drawing, drawn, renderer } = setup();
    renderer.renderElements(drawing, [rect({ id: "a" }), rect({ id: "b" })], new Set(["a"]));
    expect(drawn).toHaveLength(1);
  });

  it("draws the same element again without building its rough.js drawing again", () => {
    const { drawing, generator, drawn, renderer } = setup();
    const el = rect();
    renderer.renderElements(drawing, [el]);
    renderer.renderElements(drawing, [el]);
    renderer.renderElements(drawing, [{ ...el }]); // a copy with the same version
    expect(drawn).toHaveLength(3); // drawn on screen every time...
    expect(generator.rectangle).toHaveBeenCalledTimes(1); // ...but built only once
  });

  it("builds the drawing again after the element changes", () => {
    const { drawing, generator, renderer } = setup();
    const el = rect();
    renderer.renderElements(drawing, [el]);
    renderer.renderElements(drawing, [updateElement(el, { width: 300 })]);
    expect(generator.rectangle).toHaveBeenCalledTimes(2);
  });

  it("forgets the drawings of elements that are gone", () => {
    const { drawing, renderer } = setup();
    const a = rect({ id: "a" });
    const b = rect({ id: "b" });
    renderer.renderElements(drawing, [a, b]);
    expect(renderer.cacheSize()).toBe(2);
    renderer.renderElements(drawing, [a]);
    expect(renderer.cacheSize()).toBe(1);
  });

  it("keeps save and restore in pairs around every element", () => {
    const { ctx, drawing, renderer } = setup();
    renderer.renderElements(drawing, [rect(), rect(), rect({ isDeleted: true })]);
    expect(ctx.save).toHaveBeenCalledTimes(2);
    expect(ctx.restore).toHaveBeenCalledTimes(2);
  });

  it("applies the element's opacity while drawing it", () => {
    const { drawing, alphaWhenDrawn, renderer } = setup();
    renderer.renderElements(drawing, [rect({ opacity: 40 }), rect({ opacity: 100 })]);
    expect(alphaWhenDrawn).toEqual([0.4, 1]);
  });

  it("does not rotate an element with angle 0", () => {
    const { ctx, drawing, renderer } = setup();
    renderer.renderElements(drawing, [rect()]);
    expect(ctx.rotate).not.toHaveBeenCalled();
    expect(ctx.translate).not.toHaveBeenCalled();
  });

  it("rotates a turned element around the middle of its box", () => {
    const { ctx, drawing, renderer } = setup();
    renderer.renderElements(drawing, [rect({ angle: Math.PI / 2 })]); // centre is (200, 90)
    expect(ctx.translate).toHaveBeenNthCalledWith(1, 200, 90);
    expect(ctx.rotate).toHaveBeenCalledWith(Math.PI / 2);
    expect(ctx.translate).toHaveBeenNthCalledWith(2, -200, -90);
  });

  describe("invalidate (a font finished loading)", () => {
    const text = () =>
      createElement("text", {
        id: "t",
        x: 0,
        y: 0,
        width: 50,
        height: 25,
        text: "hi",
        fontSize: 20,
        fontFamily: "hand",
      });

    it("forgets every cached drawing, outline and text layout", () => {
      const { drawing, renderer } = setup();
      renderer.renderElements(drawing, [rect(), text()]);
      expect(renderer.cacheSize()).toBeGreaterThan(0);
      renderer.invalidate();
      expect(renderer.cacheSize()).toBe(0);
    });

    it("builds the drawings again the next time, although the elements did not change", () => {
      const { drawing, generator, renderer } = setup();
      const el = rect();
      renderer.renderElements(drawing, [el]);
      renderer.invalidate();
      renderer.renderElements(drawing, [el]);
      expect(generator.rectangle).toHaveBeenCalledTimes(2);
    });

    it("keeps drawing correctly afterwards", () => {
      const { ctx, drawing, renderer } = setup();
      renderer.renderElements(drawing, [text()]);
      renderer.invalidate();
      renderer.renderElements(drawing, [text()]);
      expect(ctx.fillText).toHaveBeenCalledTimes(2);
    });
  });

  describe("themes", () => {
    const strokeOptionsOf = (generator: ReturnType<typeof setup>["generator"]) =>
      (generator.rectangle.mock.calls.at(-1) as unknown[])[4] as { stroke: string; fill?: string };

    it("draws the colours as they are stored in the light theme", () => {
      const { drawing, generator, renderer } = setup();
      renderer.renderElements(drawing, [
        rect({ strokeColor: "#1e1e1e", backgroundColor: "#ffc9c9" }),
      ]);
      expect(strokeOptionsOf(generator)).toMatchObject({ stroke: "#1e1e1e", fill: "#ffc9c9" });
    });

    it("draws shapes with the dark theme's colours after setTheme", () => {
      const { drawing, generator, renderer } = setup();
      renderer.setTheme("dark");
      renderer.renderElements(drawing, [
        rect({ strokeColor: "#1e1e1e", backgroundColor: "#ffc9c9" }),
      ]);
      expect(strokeOptionsOf(generator)).toMatchObject({
        stroke: "#e3e3e3",
        fill: themeColor("#ffc9c9", "dark"),
      });
    });

    it("leaves a shape with no fill without one", () => {
      const { drawing, generator, renderer } = setup();
      renderer.setTheme("dark");
      renderer.renderElements(drawing, [rect()]);
      expect(strokeOptionsOf(generator).fill).toBeUndefined();
    });

    it("builds the drawings again when the theme changes, and not when it stays the same", () => {
      const { drawing, generator, renderer } = setup();
      const el = rect({ strokeColor: "#1e1e1e" });
      renderer.renderElements(drawing, [el]);
      renderer.setTheme("light"); // already light: nothing to rebuild
      renderer.renderElements(drawing, [el]);
      expect(generator.rectangle).toHaveBeenCalledTimes(1);
      renderer.setTheme("dark");
      renderer.renderElements(drawing, [el]);
      expect(generator.rectangle).toHaveBeenCalledTimes(2);
      renderer.setTheme("light");
      renderer.renderElements(drawing, [el]);
      expect(generator.rectangle).toHaveBeenCalledTimes(3);
      expect(strokeOptionsOf(generator).stroke).toBe("#1e1e1e"); // the original colour is back
    });

    it("fills pen strokes and text with the dark theme's colours", () => {
      const { ctx, drawing, renderer } = setup();
      renderer.setTheme("dark");
      renderer.renderElements(drawing, [
        createElement("pen", {
          ...normalizePoints([
            { x: 0, y: 0 },
            { x: 50, y: 20 },
          ]),
          strokeColor: "#1e1e1e",
        }),
      ]);
      expect(ctx.fillStyle).toBe("#e3e3e3");
      renderer.renderElements(drawing, [
        createElement("text", {
          x: 0,
          y: 0,
          width: 50,
          height: 25,
          text: "hi",
          strokeColor: "#ffffff",
        }),
      ]);
      expect(ctx.fillStyle).toBe("#121212");
    });
  });

  describe("pen strokes", () => {
    const pen = () =>
      createElement("pen", {
        ...normalizePoints([
          { x: 0, y: 0 },
          { x: 50, y: 20 },
          { x: 100, y: 0 },
        ]),
        strokeColor: "#aa0000",
      });

    it("fills the stroke's outline with the stroke colour", () => {
      const { ctx, drawing, drawn, renderer } = setup();
      renderer.renderElements(drawing, [pen()]);
      expect(drawn).toEqual([]); // not a rough.js drawing
      expect(ctx.fillStyle).toBe("#aa0000");
      expect(ctx.fill).toHaveBeenCalledTimes(1);
      const path = (ctx.fill.mock.calls[0] as unknown[])[0] as { path: string };
      expect(path.path.startsWith("M ")).toBe(true);
    });

    it("builds the outline only once per version", () => {
      const { ctx, drawing, renderer } = setup();
      const el = pen();
      renderer.renderElements(drawing, [el]);
      renderer.renderElements(drawing, [el]);
      const first = (ctx.fill.mock.calls[0] as unknown[])[0];
      const second = (ctx.fill.mock.calls[1] as unknown[])[0];
      expect(second).toBe(first);
    });

    it("draws nothing for a pen stroke with no points", () => {
      const { ctx, drawing, renderer } = setup();
      renderer.renderElements(drawing, [createElement("pen", { x: 0, y: 0 })]);
      expect(ctx.fill).not.toHaveBeenCalled();
    });
  });

  describe("text", () => {
    const text = (props = {}) =>
      createElement("text", {
        x: 40,
        y: 60,
        width: 100,
        height: 50,
        text: "ab\ncd",
        fontSize: 20,
        fontFamily: "sans",
        strokeColor: "#112233",
        ...props,
      });

    it("sets the font and colour and draws each line below the one before", () => {
      const { ctx, drawing, renderer } = setup();
      renderer.renderElements(drawing, [text()]);
      expect(ctx.font).toBe(fontString("sans", 20));
      expect(ctx.fillStyle).toBe("#112233");
      expect(ctx.textBaseline).toBe("alphabetic");
      // Lines are 25 apart (20 * 1.25). Like a CSS line box, the font's full height (16 + 6 = 22) is
      // centred in the line: 1.5 of space above it, so the baseline is 1.5 + 16 = 17.5 below the top.
      expect(ctx.fillText).toHaveBeenNthCalledWith(1, "ab", 40, 77.5);
      expect(ctx.fillText).toHaveBeenNthCalledWith(2, "cd", 40, 102.5);
    });

    it("puts the baseline where a CSS line box would, so canvas text matches the text editor", () => {
      // a font that exactly fills the 25 high line: no space above, so the baseline is the ascent
      const { ctx, drawing, renderer } = setup(() => ({ ascent: 20, descent: 5 }));
      renderer.renderElements(drawing, [text({ text: "ab" })]);
      expect(ctx.fillText).toHaveBeenCalledWith("ab", 40, 80); // 60 + 0 + 20
    });

    it("moves lines over for centre and right alignment", () => {
      const centred = setup();
      centred.renderer.renderElements(centred.drawing, [text({ textAlign: "center" })]);
      // "ab" is 20 wide in a 100 wide box: starts 40 in
      expect(centred.ctx.fillText).toHaveBeenNthCalledWith(1, "ab", 80, 77.5);

      const right = setup();
      right.renderer.renderElements(right.drawing, [text({ textAlign: "right" })]);
      expect(right.ctx.fillText).toHaveBeenNthCalledWith(1, "ab", 120, 77.5);
    });

    it("draws nothing for text with no characters", () => {
      const { ctx, drawing, renderer } = setup();
      renderer.renderElements(drawing, [text({ text: "" })]);
      expect(ctx.fillText).not.toHaveBeenCalled();
    });
  });

  it("copes with a mixed scene", () => {
    const { drawing, renderer } = setup();
    const scene: SceneElement[] = [
      rect(),
      createElement("diamond", { x: 0, y: 0, width: 40, height: 40 }),
      createElement("arrow", {
        ...normalizePoints([
          { x: 0, y: 0 },
          { x: 80, y: 0 },
        ]),
      }),
      createElement("text", { x: 0, y: 0, width: 30, height: 25, text: "hi" }),
    ];
    expect(() => renderer.renderElements(drawing, scene)).not.toThrow();
  });
});

describe("createElementRenderer: drawing only what is on screen", () => {
  const screen = { x: 0, y: 0, width: 800, height: 600 };
  const at = (id: string, x: number, y: number) => rect({ id, x, y, width: 60, height: 40 });

  it("draws only the elements that touch the visible box", () => {
    const { drawing, drawn, renderer } = setup();
    const drawnCount = renderer.renderElements(
      drawing,
      [at("near", 100, 100), at("far", 5000, 5000), at("edge", 790, 590)],
      undefined,
      { visible: screen },
    );
    expect(drawn).toHaveLength(2);
    expect(drawnCount).toBe(2);
  });

  it("draws everything when no visible box is given", () => {
    const { drawing, drawn, renderer } = setup();
    const drawnCount = renderer.renderElements(drawing, [at("a", 100, 100), at("b", 5000, 5000)]);
    expect(drawn).toHaveLength(2);
    expect(drawnCount).toBe(2);
  });

  it("does not build drawings for elements that are off screen", () => {
    const { drawing, generator, renderer } = setup();
    renderer.renderElements(drawing, [at("near", 100, 100), at("far", 5000, 5000)], undefined, {
      visible: screen,
    });
    expect(generator.rectangle).toHaveBeenCalledTimes(1);
    expect(renderer.cacheSize()).toBe(1);
  });

  it("builds the drawing when the element comes into view, and keeps it after it leaves", () => {
    const { drawing, generator, renderer } = setup();
    const list = [at("near", 100, 100), at("far", 5000, 5000)];
    const farView = { x: 4900, y: 4900, width: 800, height: 600 };
    renderer.renderElements(drawing, list, undefined, { visible: screen });
    renderer.renderElements(drawing, list, undefined, { visible: farView });
    expect(generator.rectangle).toHaveBeenCalledTimes(2);
    renderer.renderElements(drawing, list, undefined, { visible: screen });
    renderer.renderElements(drawing, list, undefined, { visible: farView });
    expect(generator.rectangle).toHaveBeenCalledTimes(2); // nothing is built again
    expect(renderer.cacheSize()).toBe(2);
  });

  it("still forgets the drawings of elements that were removed", () => {
    const { drawing, renderer } = setup();
    const list = [at("a", 100, 100), at("b", 200, 100), at("c", 300, 100)];
    renderer.renderElements(drawing, list, undefined, { visible: screen });
    expect(renderer.cacheSize()).toBe(3);
    renderer.renderElements(drawing, list.slice(0, 1), undefined, { visible: screen });
    expect(renderer.cacheSize()).toBe(1);
  });

  it("draws the extra element (the one being drawn) last, and not when it is hidden", () => {
    const { drawing, methodCalls, renderer } = setup();
    const draft = createElement("ellipse", { id: "draft", x: 10, y: 10, width: 30, height: 30 });
    renderer.renderElements(drawing, [at("a", 100, 100)], undefined, {
      visible: screen,
      extra: draft,
    });
    expect(methodCalls).toEqual(["rectangle", "ellipse"]);

    const hidden = setup();
    hidden.renderer.renderElements(hidden.drawing, [at("a", 100, 100)], new Set(["draft"]), {
      visible: screen,
      extra: draft,
    });
    expect(hidden.methodCalls).toEqual(["rectangle"]);
  });

  it("does not count deleted or hidden elements as drawn", () => {
    const { drawing, renderer } = setup();
    const list = [
      at("a", 100, 100),
      { ...at("gone", 150, 100), isDeleted: true },
      at("h", 200, 100),
    ];
    expect(renderer.renderElements(drawing, list, new Set(["h"]), { visible: screen })).toBe(1);
  });

  it("draws the elements it keeps in the same order as the list", () => {
    const { drawing, methodCalls, renderer } = setup();
    const list = [
      at("a", 100, 100),
      createElement("ellipse", { id: "far", x: 9000, y: 9000, width: 30, height: 30 }),
      createElement("diamond", { id: "b", x: 300, y: 100, width: 30, height: 30 }),
      createElement("ellipse", { id: "c", x: 400, y: 100, width: 30, height: 30 }),
    ];
    renderer.renderElements(drawing, list, undefined, { visible: screen });
    expect(methodCalls).toEqual(["rectangle", "path", "ellipse"]); // the diamond is drawn as a rounded path
  });
});
