import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { ElementType, SceneElement } from "@/lib/elements/types";
import { applyPatches } from "@/lib/scene/patch";
import {
  DEFAULT_STYLE,
  MIXED,
  appliesTo,
  commonStyle,
  newElementStyle,
  styleChanges,
} from "./properties";

/** A fake text measurer: every character is half as wide as the font is high (8 wider in mono). */
const measure = (text: string, font: string) =>
  text.length * Number.parseFloat(font) * (font.includes("monospace") ? 0.6 : 0.5);

const rect = (id = "r", props: Partial<SceneElement> = {}) =>
  createElement("rectangle", { id, x: 0, y: 0, width: 100, height: 50, ...props });
const text = (id = "t", props: Partial<SceneElement> = {}) =>
  createElement("text", {
    id,
    x: 0,
    y: 0,
    text: "hello",
    width: 50,
    height: 25,
    fontSize: 20,
    ...props,
  } as never);

const apply = (elements: SceneElement[], change: Parameters<typeof styleChanges>[1]) =>
  applyPatches(elements, styleChanges(elements, change, measure));

describe("appliesTo", () => {
  const all: ElementType[] = ["rectangle", "diamond", "ellipse", "line", "arrow", "pen", "text"];
  const typesFor = (property: Parameters<typeof appliesTo>[0]) =>
    all.filter((type) => appliesTo(property, type));

  it("colour and opacity apply to everything", () => {
    expect(typesFor("strokeColor")).toEqual(all);
    expect(typesFor("opacity")).toEqual(all);
  });

  it("fill applies to the closed shapes only", () => {
    expect(typesFor("backgroundColor")).toEqual(["rectangle", "diamond", "ellipse"]);
    expect(typesFor("fillStyle")).toEqual(["rectangle", "diamond", "ellipse"]);
  });

  it("line width applies to everything that is drawn with a line, not to text", () => {
    expect(typesFor("strokeWidth")).toEqual([
      "rectangle",
      "diamond",
      "ellipse",
      "line",
      "arrow",
      "pen",
    ]);
  });

  it("line style and roughness apply to shapes, lines and arrows (not to pen strokes or text)", () => {
    const expected = ["rectangle", "diamond", "ellipse", "line", "arrow"];
    expect(typesFor("strokeStyle")).toEqual(expected);
    expect(typesFor("roughness")).toEqual(expected);
  });

  it("round or sharp edges apply to rectangles and diamonds", () => {
    expect(typesFor("edges")).toEqual(["rectangle", "diamond"]);
  });

  it("font size and family apply to text", () => {
    expect(typesFor("fontSize")).toEqual(["text"]);
    expect(typesFor("fontFamily")).toEqual(["text"]);
  });
});

describe("DEFAULT_STYLE", () => {
  it("is what a new element looks like when nothing has been changed", () => {
    const r = createElement("rectangle", { x: 0, y: 0 });
    expect(r).toMatchObject({
      strokeColor: DEFAULT_STYLE.strokeColor,
      backgroundColor: DEFAULT_STYLE.backgroundColor,
      fillStyle: DEFAULT_STYLE.fillStyle,
      strokeWidth: DEFAULT_STYLE.strokeWidth,
      strokeStyle: DEFAULT_STYLE.strokeStyle,
      roughness: DEFAULT_STYLE.roughness,
      edges: DEFAULT_STYLE.edges,
      opacity: DEFAULT_STYLE.opacity,
    });
    expect(createElement("text", { x: 0, y: 0 })).toMatchObject({
      fontSize: DEFAULT_STYLE.fontSize,
      fontFamily: DEFAULT_STYLE.fontFamily,
    });
  });
});

describe("styleChanges", () => {
  it("changes the colour of every selected element, whatever kind it is", () => {
    const elements = [
      rect("a"),
      createElement("pen", { id: "p", x: 0, y: 0 }),
      text("t"),
      createElement("arrow", { id: "ar", x: 0, y: 0 }),
    ];
    const next = apply(elements, { strokeColor: "#e03131" });
    expect(next.map((e) => e.strokeColor)).toEqual(["#e03131", "#e03131", "#e03131", "#e03131"]);
    expect(next.every((e) => e.version === 2)).toBe(true);
  });

  it("only changes the elements a property makes sense for", () => {
    const elements = [rect("a"), createElement("line", { id: "l", x: 0, y: 0 }), text("t")];
    const patches = styleChanges(elements, { backgroundColor: "#ffc9c9" }, measure);
    expect(patches.map((p) => p.id)).toEqual(["a"]); // a line or text has no fill
  });

  it("changes several properties at once, each where it applies", () => {
    const next = apply([rect("a"), text("t")], { strokeWidth: 4, opacity: 50 });
    expect(next[0]).toMatchObject({ strokeWidth: 4, opacity: 50 });
    expect(next[1]).toMatchObject({ strokeWidth: 2, opacity: 50 }); // text has no line width
  });

  it("changes shape-only properties", () => {
    const next = apply([rect("a")], {
      fillStyle: "hachure",
      strokeStyle: "dashed",
      roughness: 2,
      edges: "sharp",
    });
    expect(next[0]).toMatchObject({
      fillStyle: "hachure",
      strokeStyle: "dashed",
      roughness: 2,
      edges: "sharp",
    });
  });

  it("gives no patch for an element that already has the value", () => {
    expect(styleChanges([rect("a")], { strokeColor: "#1e1e1e", opacity: 100 }, measure)).toEqual(
      [],
    );
  });

  it("keeps opacity between 0 and 100", () => {
    expect(apply([rect("a")], { opacity: 150 })[0].opacity).toBe(100);
    expect(apply([rect("a")], { opacity: -5 })[0].opacity).toBe(0);
  });

  describe("text", () => {
    it("makes the box fit the new font size", () => {
      // "hello" is 5 characters: 5 * 20 * 0.5 = 50 wide at size 20 and 100 wide at size 40
      const [next] = apply([text("t")], { fontSize: 40 });
      expect(next).toMatchObject({ fontSize: 40, width: 100, height: 50 }); // one line of 40 * 1.25
    });

    it("measures every line of a longer text", () => {
      const [next] = apply([text("t", { text: "hi\nthere you" })], { fontSize: 20 });
      expect(next.width).toBe(50); // unchanged: it was already 20
      const [bigger] = apply([text("t", { text: "hi\nthere you" })], { fontSize: 30 });
      expect(bigger.width).toBe(9 * 30 * 0.5); // "there you" is the widest line, 9 characters
      expect(bigger.height).toBe(2 * 30 * 1.25);
    });

    it("measures again when the font family changes", () => {
      const [next] = apply([text("t")], { fontFamily: "mono" });
      expect(next).toMatchObject({ fontFamily: "mono", width: 5 * 20 * 0.6, height: 25 });
    });

    it("keeps the top-left corner where it is", () => {
      const [next] = apply([text("t", { x: 40, y: 70 })], { fontSize: 40 });
      expect(next).toMatchObject({ x: 40, y: 70 });
    });

    it("ignores font settings for elements that are not text", () => {
      const patches = styleChanges([rect("a")], { fontSize: 40, fontFamily: "mono" }, measure);
      expect(patches).toEqual([]);
    });

    it("keeps the font size within sensible limits", () => {
      expect(apply([text("t")], { fontSize: 1 })[0]).toMatchObject({ fontSize: 4 });
      expect(apply([text("t")], { fontSize: 9999 })[0]).toMatchObject({ fontSize: 400 });
    });
  });
});

describe("commonStyle (what the properties panel shows)", () => {
  it("shows nothing for an empty selection", () => {
    expect(commonStyle([])).toEqual({});
  });

  it("shows the settings of a single shape", () => {
    expect(commonStyle([rect("a", { strokeColor: "#e03131", opacity: 40 })])).toEqual({
      strokeColor: "#e03131",
      backgroundColor: "transparent",
      fillStyle: "solid",
      strokeWidth: 2,
      strokeStyle: "solid",
      roughness: 1,
      edges: "round",
      opacity: 40,
    });
  });

  it("is the shared value when every element has it", () => {
    const style = commonStyle([rect("a"), rect("b"), createElement("ellipse", { x: 0, y: 0 })]);
    expect(style.strokeColor).toBe("#1e1e1e");
    expect(style.strokeWidth).toBe(2);
  });

  it("is MIXED when the elements differ", () => {
    const style = commonStyle([rect("a", { strokeColor: "#e03131" }), rect("b"), text("t")]);
    expect(style.strokeColor).toBe(MIXED);
  });

  it("leaves out settings that no selected element has (a line has no fill)", () => {
    const style = commonStyle([createElement("line", { x: 0, y: 0 })]);
    expect(style).not.toHaveProperty("backgroundColor");
    expect(style).not.toHaveProperty("fillStyle");
    expect(style).not.toHaveProperty("edges");
    expect(style).not.toHaveProperty("fontSize");
    expect(style.strokeWidth).toBe(2);
  });

  it("only looks at the elements a setting applies to", () => {
    // the text has no fill, so the rectangle alone decides the background; the rectangle has no font
    const style = commonStyle([
      rect("a", { backgroundColor: "#a5d8ff" }),
      text("t", { fontSize: 28 }),
    ]);
    expect(style.backgroundColor).toBe("#a5d8ff");
    expect(style.fontSize).toBe(28);
  });

  it("ignores deleted elements", () => {
    const style = commonStyle([rect("a"), rect("b", { strokeColor: "#e03131", isDeleted: true })]);
    expect(style.strokeColor).toBe("#1e1e1e");
  });
});

describe("newElementStyle (what a new element gets from the last used style)", () => {
  const last = {
    ...DEFAULT_STYLE,
    strokeColor: "#2f9e44",
    backgroundColor: "#b2f2bb",
    fillStyle: "hachure" as const,
    strokeWidth: 4,
    strokeStyle: "dashed" as const,
    roughness: 2,
    edges: "sharp" as const,
    opacity: 70,
    fontSize: 28,
    fontFamily: "mono" as const,
  };

  it("gives a rectangle every shape setting", () => {
    expect(newElementStyle("rectangle", last)).toEqual({
      strokeColor: "#2f9e44",
      backgroundColor: "#b2f2bb",
      fillStyle: "hachure",
      strokeWidth: 4,
      strokeStyle: "dashed",
      roughness: 2,
      edges: "sharp",
      opacity: 70,
    });
  });

  it("leaves out what the kind does not use", () => {
    expect(Object.keys(newElementStyle("ellipse", last))).not.toContain("edges");
    expect(newElementStyle("arrow", last)).toEqual({
      strokeColor: "#2f9e44",
      strokeWidth: 4,
      strokeStyle: "dashed",
      roughness: 2,
      opacity: 70,
    });
    expect(newElementStyle("pen", last)).toEqual({
      strokeColor: "#2f9e44",
      strokeWidth: 4,
      opacity: 70,
    });
    expect(newElementStyle("text", last)).toEqual({
      strokeColor: "#2f9e44",
      opacity: 70,
      fontSize: 28,
      fontFamily: "mono",
    });
  });

  it("can be used to create the element", () => {
    const made = createElement("diamond", { x: 0, y: 0, ...newElementStyle("diamond", last) });
    expect(made).toMatchObject({ strokeColor: "#2f9e44", fillStyle: "hachure", edges: "sharp" });
  });
});
