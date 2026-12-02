import rough from "roughjs";
import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { NOTE_PADDING } from "@/lib/render/noteText";
import { DARK_BACKGROUND } from "@/lib/style/theme";
import { NOTE_INK, PASTEL_COLORS } from "@/lib/style/palette";
import { elementsToSvg, type SvgDeps } from "./svg";

const deps: SvgDeps = {
  generator: rough.generator(),
  measureText: (text) => text.length * 10,
  fontMetrics: () => ({ ascent: 16, descent: 6 }),
};

const note = (props: Partial<SceneElement> = {}) =>
  createElement("sticky", {
    id: "n",
    x: 100,
    y: 50,
    backgroundColor: PASTEL_COLORS.blue,
    ...props,
  });

const svgOf = (
  elements: SceneElement[],
  options: Partial<Parameters<typeof elementsToSvg>[1]> = {},
  extra: Partial<SvgDeps> = {},
) =>
  elementsToSvg(
    elements,
    { background: true, theme: "light", scale: 1, ...options },
    { ...deps, ...extra },
  )!;

describe("exporting a sticky note as SVG", () => {
  it("draws the paper in the note's pastel colour", () => {
    expect(svgOf([note({ text: "Buy milk" })])).toContain(`fill="${PASTEL_COLORS.blue}"`);
  });

  it("keeps the pastel and the dark ink in the dark theme", () => {
    const svg = svgOf([note({ text: "Buy milk" })], { theme: "dark" });
    expect(svg).toContain(`fill="${PASTEL_COLORS.blue}"`);
    expect(svg).toContain(`fill="${NOTE_INK}"`);
    expect(svg).toContain(`fill="${DARK_BACKGROUND}"`); // the paper behind everything is still dark
  });

  it("puts a soft shadow under the paper", () => {
    const svg = svgOf([note({ text: "Buy milk" })], { background: false });
    expect(svg.match(/<rect /g)?.length).toBeGreaterThanOrEqual(2);
    expect(svg).toContain("fill-opacity");
  });

  it("writes the words as real text, one line each, wrapped to the note", () => {
    const svg = svgOf([note({ text: "alpha beta gamma delta epsilon zeta" })]);
    const lines = [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map((match) => match[1]);
    expect(lines).toEqual(["alpha beta", "gamma delta", "epsilon zeta"]);
    expect(svg).toContain(`x="${100 + NOTE_PADDING}"`);
  });

  it("escapes characters that mean something in SVG", () => {
    const svg = svgOf([note({ text: "a < b & c" })]);
    expect(svg).toContain("a &lt; b &amp; c");
  });

  it("draws a note with no words as plain paper", () => {
    const svg = svgOf([note()]);
    expect(svg).not.toContain("<text");
    expect(svg).toContain(`fill="${PASTEL_COLORS.blue}"`);
  });

  it("turns the note by its tilt", () => {
    const svg = svgOf([note({ text: "Buy milk", angle: (3 * Math.PI) / 180 })]);
    expect(svg).toContain('transform="rotate(3 ');
  });

  it("carries the handwriting font inside the file when a note uses it", () => {
    const svg = svgOf([note({ text: "Buy milk" })], {}, { fontCss: { hand: "@font-face{HAND}" } });
    expect(svg).toContain("@font-face{HAND}");
  });

  it("leaves out a deleted note", () => {
    expect(
      elementsToSvg(
        [note({ text: "x", isDeleted: true })],
        { background: true, theme: "light", scale: 1 },
        deps,
      ),
    ).toBeNull();
  });
});
