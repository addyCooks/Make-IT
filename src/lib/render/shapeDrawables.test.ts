import rough from "roughjs";
import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { normalizePoints } from "@/lib/elements/linear";
import { createDrawables, type ShapeGenerator } from "./shapeDrawables";

/** A generator that only records which method was called with what, instead of drawing. */
function recordingGenerator() {
  const calls: { method: string; args: unknown[] }[] = [];
  const record =
    (method: string) =>
    (...args: unknown[]) => {
      calls.push({ method, args });
      return { fake: method };
    };
  const generator = {
    rectangle: record("rectangle"),
    ellipse: record("ellipse"),
    polygon: record("polygon"),
    linearPath: record("linearPath"),
    curve: record("curve"),
    path: record("path"),
  } as unknown as ShapeGenerator;
  return { calls, generator };
}

const box = { x: 100, y: 50, width: 200, height: 80 };

describe("createDrawables with a recording generator", () => {
  it("draws a sharp rectangle with rectangle()", () => {
    const { calls, generator } = recordingGenerator();
    const el = createElement("rectangle", { ...box, edges: "sharp", seed: 7 });
    expect(createDrawables(generator, el)).toHaveLength(1);
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe("rectangle");
    expect(calls[0].args.slice(0, 4)).toEqual([100, 50, 200, 80]);
    expect(calls[0].args[4]).toMatchObject({ seed: 7 });
  });

  it("draws a round-cornered rectangle as a rounded path", () => {
    const { calls, generator } = recordingGenerator();
    createDrawables(generator, createElement("rectangle", { ...box, edges: "round" }));
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe("path");
    expect(String(calls[0].args[0]).startsWith("M ")).toBe(true);
    expect(String(calls[0].args[0])).toContain("Q");
  });

  it("draws a sharp diamond as a polygon through the middle of each side", () => {
    const { calls, generator } = recordingGenerator();
    createDrawables(generator, createElement("diamond", { ...box, edges: "sharp" }));
    expect(calls[0].method).toBe("polygon");
    expect(calls[0].args[0]).toEqual([
      [200, 50],
      [300, 90],
      [200, 130],
      [100, 90],
    ]);
  });

  it("draws a round diamond as a rounded path", () => {
    const { calls, generator } = recordingGenerator();
    createDrawables(generator, createElement("diamond", { ...box, edges: "round" }));
    expect(calls[0].method).toBe("path");
  });

  it("draws an ellipse around the centre of its box", () => {
    const { calls, generator } = recordingGenerator();
    createDrawables(generator, createElement("ellipse", { ...box }));
    expect(calls[0].method).toBe("ellipse");
    expect(calls[0].args.slice(0, 4)).toEqual([200, 90, 200, 80]);
  });

  it("draws a two-point line as a straight path in scene coordinates", () => {
    const { calls, generator } = recordingGenerator();
    const el = createElement("line", {
      ...normalizePoints([
        { x: 10, y: 20 },
        { x: 110, y: 70 },
      ]),
    });
    expect(createDrawables(generator, el)).toHaveLength(1);
    expect(calls[0].method).toBe("linearPath");
    expect(calls[0].args[0]).toEqual([
      [10, 20],
      [110, 70],
    ]);
  });

  it("draws a line with three or more points as a smooth curve", () => {
    const { calls, generator } = recordingGenerator();
    const el = createElement("line", {
      ...normalizePoints([
        { x: 0, y: 0 },
        { x: 50, y: 40 },
        { x: 100, y: 0 },
      ]),
    });
    createDrawables(generator, el);
    expect(calls[0].method).toBe("curve");
  });

  it("gives an arrow a head at the end: the line, then a path wing - tip - wing", () => {
    const { calls, generator } = recordingGenerator();
    const el = createElement("arrow", {
      ...normalizePoints([
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ]),
    });
    expect(createDrawables(generator, el)).toHaveLength(2);
    expect(calls.map((c) => c.method)).toEqual(["linearPath", "linearPath"]);
    const head = calls[1].args[0] as [number, number][];
    expect(head).toHaveLength(3);
    expect(head[1]).toEqual([100, 0]); // the tip is in the middle
    expect(head[0][0]).toBeLessThan(100);
    expect(head[2][0]).toBeLessThan(100);
    expect(head[0][1]).toBeCloseTo(-head[2][1], 9);
  });

  it("draws the arrowhead without any fill", () => {
    const { calls, generator } = recordingGenerator();
    const el = createElement("arrow", {
      ...normalizePoints([
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ]),
      backgroundColor: "#ff0000",
    });
    createDrawables(generator, el);
    expect((calls[1].args[1] as { fill?: string }).fill).toBeUndefined();
  });

  it("adds a head at the start too when asked", () => {
    const { generator } = recordingGenerator();
    const el = createElement("arrow", {
      ...normalizePoints([
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ]),
      startArrowhead: "arrow",
    });
    expect(createDrawables(generator, el)).toHaveLength(3);
  });

  it("gives a plain line no head", () => {
    const { generator } = recordingGenerator();
    const el = createElement("line", {
      ...normalizePoints([
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ]),
    });
    expect(createDrawables(generator, el)).toHaveLength(1);
  });

  it("draws no arrowhead on an arrow with no length", () => {
    const { generator } = recordingGenerator();
    const el = createElement("arrow", {
      ...normalizePoints([
        { x: 5, y: 5 },
        { x: 5, y: 5 },
      ]),
    });
    expect(createDrawables(generator, el)).toHaveLength(1);
  });

  it("draws nothing for a line that has fewer than two points", () => {
    const { generator } = recordingGenerator();
    expect(createDrawables(generator, createElement("line", { x: 0, y: 0 }))).toEqual([]);
  });

  it("does not use rough.js for pen strokes and text (they are drawn another way)", () => {
    const { generator } = recordingGenerator();
    expect(createDrawables(generator, createElement("pen", { x: 0, y: 0 }))).toEqual([]);
    expect(createDrawables(generator, createElement("text", { x: 0, y: 0 }))).toEqual([]);
  });
});

describe("createDrawables with the real rough.js generator", () => {
  const generator = rough.generator();
  const lineProps = normalizePoints([
    { x: 0, y: 0 },
    { x: 120, y: 60 },
  ]);
  const elements = [
    createElement("rectangle", { ...box, edges: "sharp" }),
    createElement("rectangle", { ...box, edges: "round", backgroundColor: "#aaddff" }),
    createElement("diamond", { ...box, backgroundColor: "#ffdd88", fillStyle: "hachure" }),
    createElement("ellipse", { ...box, strokeStyle: "dashed" }),
    createElement("line", { ...lineProps }),
    createElement("arrow", { ...lineProps }),
  ];

  it("makes real drawings for every shape", () => {
    for (const el of elements) {
      const drawables = createDrawables(generator, el);
      expect(drawables.length).toBeGreaterThan(0);
      for (const drawable of drawables) expect(drawable.sets.length).toBeGreaterThan(0);
    }
  });

  it("draws the same wobble every time for the same seed", () => {
    const el = createElement("rectangle", { ...box, seed: 99, roughness: 2 });
    const a = JSON.stringify(createDrawables(generator, el).map((d) => d.sets));
    const b = JSON.stringify(createDrawables(generator, el).map((d) => d.sets));
    expect(a).toBe(b);
  });

  it("draws a different wobble for a different seed", () => {
    const one = createElement("rectangle", { ...box, seed: 1, roughness: 2, edges: "sharp" });
    const two = createElement("rectangle", { ...box, seed: 2, roughness: 2, edges: "sharp" });
    const a = JSON.stringify(createDrawables(generator, one).map((d) => d.sets));
    const b = JSON.stringify(createDrawables(generator, two).map((d) => d.sets));
    expect(a).not.toBe(b);
  });
});
