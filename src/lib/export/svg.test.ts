import rough from "roughjs";
import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { normalizePoints } from "@/lib/elements/linear";
import type { SceneElement } from "@/lib/elements/types";
import { exportBounds } from "./bounds";
import { elementsToSvg, type SvgDeps } from "./svg";

const deps: SvgDeps = {
  generator: rough.generator(),
  measureText: (text) => text.length * 10,
  fontMetrics: () => ({ ascent: 16, descent: 6 }),
};

const rect = (props: Partial<SceneElement> = {}) =>
  createElement("rectangle", {
    id: "r",
    x: 100,
    y: 50,
    width: 200,
    height: 80,
    seed: 7,
    edges: "sharp",
    ...props,
  });

const svgOf = (
  elements: SceneElement[],
  options: Partial<Parameters<typeof elementsToSvg>[1]> = {},
) => elementsToSvg(elements, { background: true, theme: "light", scale: 1, ...options }, deps)!;

describe("exportBounds", () => {
  it("is the box around the elements with room all round", () => {
    const box = exportBounds([rect()], 20)!;
    // the stroke is 2 wide, so a little more than the padding is left on each side
    expect(box.x).toBeLessThan(100 - 20);
    expect(box.y).toBeLessThan(50 - 20);
    expect(box.x + box.width).toBeGreaterThan(300 + 20);
    expect(box.y + box.height).toBeGreaterThan(130 + 20);
  });

  it("looks at turned elements as they are drawn", () => {
    const upright = exportBounds([rect({ width: 100, height: 20 })], 0)!;
    const turned = exportBounds([rect({ width: 100, height: 20, angle: Math.PI / 2 })], 0)!;
    expect(turned.height).toBeGreaterThan(upright.height);
    expect(turned.width).toBeLessThan(upright.width);
  });

  it("ignores deleted elements, and is null when there is nothing to export", () => {
    expect(exportBounds([], 10)).toBeNull();
    expect(exportBounds([rect({ isDeleted: true })], 10)).toBeNull();
  });
});

describe("elementsToSvg", () => {
  it("is null when there is nothing to draw", () => {
    expect(elementsToSvg([], { background: true, theme: "light", scale: 1 }, deps)).toBeNull();
    expect(
      elementsToSvg(
        [rect({ isDeleted: true })],
        { background: true, theme: "light", scale: 1 },
        deps,
      ),
    ).toBeNull();
  });

  it("makes an svg sized to the elements, and bigger for a bigger scale", () => {
    const box = exportBounds([rect()], 16)!;
    const one = svgOf([rect()]);
    expect(one).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(one).toContain(`width="${Math.ceil(box.width)}"`);
    expect(one).toContain(`height="${Math.ceil(box.height)}"`);
    expect(one).toMatch(/viewBox="[-\d. ]+"/);

    const two = svgOf([rect()], { scale: 2 });
    expect(two).toContain(`width="${Math.ceil(box.width * 2)}"`);
    expect(two).toContain(`height="${Math.ceil(box.height * 2)}"`);
    // the picture inside is the same, only shown bigger
    expect(two.match(/viewBox="([^"]+)"/)![1]).toBe(one.match(/viewBox="([^"]+)"/)![1]);
  });

  describe("background", () => {
    it("is a white rectangle behind everything, or missing when it is switched off", () => {
      expect(svgOf([rect()])).toMatch(/<rect[^>]*fill="#ffffff"/);
      expect(svgOf([rect()], { background: false })).not.toMatch(/<rect/);
    });

    it("is the dark paper colour in the dark theme", () => {
      expect(svgOf([rect()], { theme: "dark" })).toMatch(/<rect[^>]*fill="#121212"/);
    });
  });

  describe("shapes", () => {
    it("draw their outline as a path in the stroke colour", () => {
      const svg = svgOf([rect({ strokeColor: "#e03131" })]);
      expect(svg).toMatch(/<path[^>]*d="M[^"]+"[^>]*stroke="#e03131"/);
    });

    it("draw a background colour as a fill", () => {
      const svg = svgOf([rect({ backgroundColor: "#a5d8ff", fillStyle: "solid" })]);
      expect(svg).toContain('fill="#a5d8ff"');
    });

    it("draw hachure with strokes in the background colour", () => {
      const svg = svgOf([rect({ backgroundColor: "#a5d8ff", fillStyle: "hachure" })]);
      expect(svg).toContain('stroke="#a5d8ff"');
    });

    it("map their colours in the dark theme", () => {
      const svg = svgOf([rect({ strokeColor: "#1e1e1e" })], { theme: "dark" });
      expect(svg).toContain('stroke="#e3e3e3"');
      expect(svg).not.toContain('stroke="#1e1e1e"');
    });

    it("dashed lines get a dash pattern", () => {
      expect(svgOf([rect({ strokeStyle: "dashed" })])).toContain("stroke-dasharray=");
      expect(svgOf([rect({ strokeStyle: "solid" })])).not.toContain("stroke-dasharray");
    });

    it("look the same every time (the seed fixes the wobble)", () => {
      expect(svgOf([rect()])).toBe(svgOf([rect()]));
      expect(svgOf([rect({ seed: 1 })])).not.toBe(svgOf([rect({ seed: 2 })]));
    });

    it("are drawn back to front", () => {
      const svg = svgOf([
        rect({ strokeColor: "#111111" }),
        rect({ id: "b", strokeColor: "#222222" }),
      ]);
      expect(svg.indexOf("#111111")).toBeLessThan(svg.indexOf("#222222"));
    });
  });

  describe("opacity and rotation", () => {
    it("write opacity only when the element is see-through", () => {
      expect(svgOf([rect({ opacity: 40 })])).toContain('opacity="0.4"');
      expect(svgOf([rect({ opacity: 100 })])).not.toContain("opacity=");
    });

    it("turn a rotated element around the middle of its box", () => {
      const svg = svgOf([rect({ angle: Math.PI / 2 })]); // centre (200, 90)
      expect(svg).toMatch(/transform="rotate\(90 200 90\)"/);
      expect(svgOf([rect()])).not.toContain("rotate(");
    });
  });

  it("draws an arrow as a line and a head", () => {
    const arrow = createElement("arrow", {
      id: "a",
      ...normalizePoints([
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ]),
    });
    const pathCount = (svg: string) => svg.match(/<path /g)?.length ?? 0;
    const line = createElement("line", {
      id: "l",
      ...normalizePoints([
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ]),
    });
    expect(pathCount(svgOf([arrow]))).toBeGreaterThan(pathCount(svgOf([line])));
  });

  it("draws a pen stroke as a filled outline in the stroke colour", () => {
    const pen = createElement("pen", {
      id: "p",
      ...normalizePoints([
        { x: 0, y: 0 },
        { x: 30, y: 20 },
        { x: 60, y: 0 },
      ]),
      strokeColor: "#2f9e44",
    });
    expect(svgOf([pen])).toMatch(/<path[^>]*d="M[^"]*Q[^"]*"[^>]*fill="#2f9e44"/);
  });

  describe("text", () => {
    const text = (props: Partial<SceneElement> = {}) =>
      createElement("text", {
        id: "t",
        x: 40,
        y: 60,
        width: 100,
        height: 50,
        text: "ab\ncd",
        fontSize: 20,
        fontFamily: "sans",
        strokeColor: "#112233",
        ...props,
      } as never);

    it("writes each line as its own text element, on the same baseline as the canvas uses", () => {
      const svg = svgOf([text()]);
      // line height is 25; the font's full height is 22, so the baseline is (25 - 22) / 2 + 16 = 17.5 below the line top
      expect(svg).toMatch(/<text[^>]*x="40"[^>]*y="77.5"[^>]*>ab<\/text>/);
      expect(svg).toMatch(/<text[^>]*x="40"[^>]*y="102.5"[^>]*>cd<\/text>/);
    });

    it("sets the size, the colour and the font", () => {
      const svg = svgOf([text({ fontFamily: "mono" })]);
      expect(svg).toContain('font-size="20"');
      expect(svg).toContain('fill="#112233"');
      expect(svg).toMatch(/font-family="[^"]*monospace[^"]*"/);
    });

    it("keeps double quotes out of the font-family attribute", () => {
      const svg = svgOf([text({ fontFamily: "hand" })]);
      const family = svg.match(/font-family="([^"]*)"/)![1];
      expect(family).toContain("Segoe Print");
      expect(family).not.toContain('"');
    });

    it("escapes characters that mean something in XML", () => {
      const svg = svgOf([text({ text: "a < b & c > d" })]);
      expect(svg).toContain("a &lt; b &amp; c &gt; d");
      expect(svg).not.toContain("a < b");
    });

    it("skips empty lines, and lines are placed by their alignment", () => {
      const centred = svgOf([text({ text: "ab\n\ncd", textAlign: "center", width: 100 })]);
      expect(centred.match(/<text /g)).toHaveLength(2);
      // "ab" is 20 wide in a box 100 wide: it starts 40 in from the left
      expect(centred).toMatch(/<text[^>]*x="80"[^>]*>ab<\/text>/);
    });

    it("draws text in the dark theme's colour", () => {
      expect(svgOf([text({ strokeColor: "#1e1e1e" })], { theme: "dark" })).toContain(
        'fill="#e3e3e3"',
      );
    });
  });

  describe("embedded fonts", () => {
    const css =
      '@font-face{font-family:"Kalam";src:url(data:font/woff2;base64,AAAA) format("woff2");}';
    const withFont: SvgDeps = { ...deps, fontCss: { hand: css } };
    const label = (props: Partial<SceneElement> = {}) =>
      createElement("text", {
        id: "t",
        x: 0,
        y: 0,
        width: 50,
        height: 25,
        text: "hi",
        fontFamily: "hand",
        ...props,
      } as never);
    const render = (elements: SceneElement[], d: SvgDeps) =>
      elementsToSvg(elements, { background: true, theme: "light", scale: 1 }, d)!;

    it("carries the font inside the file when the text uses it", () => {
      const svg = render([label()], withFont);
      expect(svg).toContain("<defs>");
      expect(svg).toContain("<style>");
      expect(svg).toContain(css);
      // before the drawing, so the text can use it
      expect(svg.indexOf(css)).toBeLessThan(svg.indexOf("<text"));
    });

    it("includes it once, however many texts use it", () => {
      const svg = render([label({ id: "a" }), label({ id: "b" }), label({ id: "c" })], withFont);
      expect(svg.split(css)).toHaveLength(2);
    });

    it("leaves it out when there is no text, or the text uses another font", () => {
      expect(render([rect()], withFont)).not.toContain("<style>");
      expect(render([label({ fontFamily: "sans" })], withFont)).not.toContain("<style>");
      expect(render([label({ isDeleted: true }), rect()], withFont)).not.toContain("<style>");
    });

    it("leaves it out when it was not given any font", () => {
      expect(render([label()], deps)).not.toContain("<style>");
    });

    it("keeps the style safe inside the XML", () => {
      const svg = render([label()], withFont);
      expect(svg).toContain("<![CDATA[");
    });
  });
});
