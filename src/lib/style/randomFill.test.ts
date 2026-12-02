import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { ElementType, SceneElement } from "@/lib/elements/types";
import { BACKGROUND_COLORS } from "./options";
import { PASTEL_COLORS, PASTEL_NAMES } from "./palette";
import { shuffleFills, withRandomFill } from "./randomFill";

const make = (type: ElementType, id: string, props: Partial<SceneElement> = {}) =>
  createElement(type, { id, x: 0, y: 0, width: 40, height: 40, ...props });
const PASTELS: string[] = PASTEL_NAMES.map((name) => PASTEL_COLORS[name]);

describe("withRandomFill", () => {
  const style = { strokeColor: "#1e1e1e", backgroundColor: "transparent" };

  it("gives a rectangle, a diamond and an ellipse the pastel as a solid fill", () => {
    for (const type of ["rectangle", "diamond", "ellipse"] as const) {
      expect(withRandomFill(type, style, "blue"), type).toEqual({
        strokeColor: "#1e1e1e",
        backgroundColor: PASTEL_COLORS.blue,
        fillStyle: "solid",
      });
    }
  });

  it("keeps the fill style that was used last, such as hatching", () => {
    expect(withRandomFill("rectangle", { fillStyle: "hachure" }, "pink")).toEqual({
      backgroundColor: PASTEL_COLORS.pink,
      fillStyle: "hachure",
    });
  });

  it("leaves lines, arrows, pen strokes and text alone: they have no fill", () => {
    for (const type of ["line", "arrow", "pen", "text"] as const) {
      expect(withRandomFill(type, style, "blue"), type).toEqual(style);
    }
  });
});

describe("shuffleFills (the Random swatch on a selection)", () => {
  const constant = () => 0.3;

  it("gives every live shape that can have a fill a pastel, and leaves the rest alone", () => {
    const elements = [
      make("rectangle", "r"),
      make("ellipse", "e"),
      make("diamond", "d"),
      make("arrow", "a"),
      make("text", "t"),
      make("rectangle", "gone", { isDeleted: true }),
    ];
    const { patches } = shuffleFills(elements, constant, null);
    expect(patches.map((patch) => patch.id)).toEqual(["r", "e", "d"]);
    for (const patch of patches) {
      const changes = patch.changes as { backgroundColor: string; fillStyle: string };
      expect(PASTELS).toContain(changes.backgroundColor);
      expect(changes.fillStyle).toBe("solid");
    }
  });

  it("gives neighbours different colours, even if the random numbers are always the same", () => {
    const elements = Array.from({ length: 8 }, (_, i) => make("rectangle", `r${i}`));
    const colours = shuffleFills(elements, constant, null).patches.map(
      (patch) => (patch.changes as { backgroundColor: string }).backgroundColor,
    );
    for (let i = 1; i < colours.length; i++) expect(colours[i]).not.toBe(colours[i - 1]);
  });

  it("does not start with the colour that was used last", () => {
    const first = shuffleFills([make("rectangle", "r")], () => 0, "yellow").patches[0];
    expect((first.changes as { backgroundColor: string }).backgroundColor).not.toBe(
      PASTEL_COLORS.yellow,
    );
  });

  it("says which colour it gave last, for the next pick", () => {
    const { patches, last } = shuffleFills(
      [make("rectangle", "a"), make("rectangle", "b")],
      constant,
      null,
    );
    expect(PASTEL_COLORS[last!]).toBe(
      (patches[1].changes as { backgroundColor: string }).backgroundColor,
    );
  });

  it("changes nothing, and remembers the same last colour, when there is nothing to colour", () => {
    expect(shuffleFills([make("arrow", "a")], constant, "pink")).toEqual({
      patches: [],
      last: "pink",
    });
    expect(shuffleFills([], constant, null)).toEqual({ patches: [], last: null });
  });
});

describe("the background swatches in the style panel", () => {
  it("are 'none', then the six pastels in the palette's order, then a warm grey and white", () => {
    expect(BACKGROUND_COLORS.slice(0, 7)).toEqual(["transparent", ...PASTELS]);
    expect(BACKGROUND_COLORS).toHaveLength(9); // and the Random button beside them makes ten
    expect(BACKGROUND_COLORS.at(-1)).toBe("#ffffff");
  });
});
