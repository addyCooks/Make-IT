import type { RoughGenerator } from "roughjs/bin/generator";
import { boxCenter } from "@/lib/geometry/box";
import type { FontFamily, SceneElement, StickyElement, TextElement } from "@/lib/elements/types";
import { fontStack, fontString } from "@/lib/render/fonts";
import { NOTE_RADIUS } from "@/lib/render/notePaint";
import { NOTE_PADDING, layoutNote } from "@/lib/render/noteText";
import { noteInk, paperColor } from "@/lib/style/notes";
import { getPenOutline, outlineToPath } from "@/lib/render/penPath";
import { createDrawables, type ShapeGenerator } from "@/lib/render/shapeDrawables";
import { layoutText, lineOffsetX } from "@/lib/render/textLayout";
import {
  DARK_BACKGROUND,
  LIGHT_BACKGROUND,
  themeColor,
  themeFill,
  type Theme,
} from "@/lib/style/theme";
import { EXPORT_PADDING, exportBounds } from "./bounds";

/** The browser-dependent pieces, passed in so this stays a pure function (tests pass fakes for the measuring). */
export interface SvgDeps {
  /** rough.js's generator (`rough.generator()`), which does not need a browser. */
  generator: ShapeGenerator & Pick<RoughGenerator, "toPaths">;
  /** How wide a piece of text is in a CSS font. */
  measureText: (text: string, font: string) => number;
  /** How far a CSS font reaches above and below its baseline. */
  fontMetrics: (font: string) => { ascent: number; descent: number };
  /**
   * The @font-face text that carries a font choice's file inside it (see fontEmbed). It is put in the
   * SVG when some text uses that font, so the picture looks the same on a computer without the font.
   */
  fontCss?: Partial<Record<FontFamily, string>>;
}

export interface SvgOptions {
  /** Paint the paper colour behind the drawing. */
  background: boolean;
  theme: Theme;
  /** 1, 2 or 3: how big the picture is shown. The drawing inside does not change. */
  scale: number;
}

/** Rounds to two decimals, so the file does not fill up with 0.30000000000000004. */
const fmt = (n: number) => String(Math.round(n * 100) / 100);

const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Attributes for one path, skipping the ones that are not needed. */
function pathTag(attributes: Record<string, string | undefined>): string {
  const parts = Object.entries(attributes)
    .filter((entry): entry is [string, string] => entry[1] !== undefined)
    .map(([name, value]) => `${name}="${escapeXml(value)}"`);
  return `<path ${parts.join(" ")}/>`;
}

/** The SVG for what rough.js draws (shapes, lines and arrows). */
function roughTags(element: SceneElement, deps: SvgDeps, theme: Theme): string[] {
  const themed = {
    ...element,
    strokeColor: themeColor(element.strokeColor, theme),
    backgroundColor: themeFill(element.backgroundColor, theme),
  };
  const tags: string[] = [];
  for (const drawable of createDrawables(deps.generator, themed)) {
    const dash = drawable.options.strokeLineDash;
    for (const path of deps.generator.toPaths(drawable)) {
      // only the outline is dashed, not the hachure lines that fill the shape
      const isOutline = path.stroke === drawable.options.stroke && path.fill === "none";
      tags.push(
        pathTag({
          d: path.d,
          stroke: path.stroke,
          "stroke-width": fmt(path.strokeWidth),
          fill: path.fill,
          "stroke-dasharray": isOutline && dash?.length ? dash.map(fmt).join(" ") : undefined,
        }),
      );
    }
  }
  return tags;
}

/** One text element as an SVG text per line, on the same baseline the canvas draws it on. */
function textTags(element: TextElement, deps: SvgDeps, theme: Theme): string[] {
  const font = fontString(element.fontFamily, element.fontSize);
  const layout = layoutText(element.text, element.fontSize, element.lineHeight, (line) =>
    deps.measureText(line, font),
  );
  const { ascent, descent } = deps.fontMetrics(font);
  const baseline = (layout.lineHeightPx - (ascent + descent)) / 2 + ascent;
  const family = escapeXml(fontStack(element.fontFamily).replace(/"/g, "'"));
  const fill = escapeXml(themeColor(element.strokeColor, theme));

  const tags: string[] = [];
  layout.lines.forEach((line, index) => {
    if (line === "") return;
    const x =
      element.x + lineOffsetX(element.textAlign, element.width, deps.measureText(line, font));
    const y = element.y + index * layout.lineHeightPx + baseline;
    tags.push(
      `<text x="${fmt(x)}" y="${fmt(y)}" font-family="${family}" font-size="${fmt(element.fontSize)}" fill="${fill}" xml:space="preserve">${escapeXml(line)}</text>`,
    );
  });
  return tags;
}

/**
 * A sticky note: two faint see-through shapes for the shadow (a blurred shadow would not look the same in every program that
 * opens an SVG), the coloured paper, and the words in the ink, wrapped like on the canvas. The colours do not change
 * with the theme: a paper note stays a paper note on a dark board.
 */
function stickyTags(element: StickyElement, deps: SvgDeps): string[] {
  const { x, y, width, height } = element;
  const rx = Math.min(NOTE_RADIUS, width / 2, height / 2);
  const paper = paperColor(element.backgroundColor);
  const rect = (dx: number, dy: number, grow: number, attributes: string) =>
    `<rect x="${fmt(x + dx - grow)}" y="${fmt(y + dy - grow)}" width="${fmt(width + 2 * grow)}" height="${fmt(height + 2 * grow)}" rx="${fmt(rx + grow)}" ${attributes}/>`;
  const tags = [
    rect(0, 5, 3, 'fill="#1e1b3c" fill-opacity="0.06"'),
    rect(0, 5, 0, 'fill="#1e1b3c" fill-opacity="0.12"'),
    rect(0, 0, 0, `fill="${escapeXml(paper)}"`),
  ];

  const layout = layoutNote(element.text, element, (line, size) =>
    deps.measureText(line, fontString(element.fontFamily, size)),
  );
  if (layout.lines.length === 0) return tags;
  const font = fontString(element.fontFamily, layout.fontSize);
  const { ascent, descent } = deps.fontMetrics(font);
  const baseline = (layout.lineHeightPx - (ascent + descent)) / 2 + ascent;
  const family = escapeXml(fontStack(element.fontFamily).replace(/"/g, "'"));
  const ink = escapeXml(noteInk(paper));
  layout.lines.forEach((line, index) => {
    if (line === "") return;
    const textY = y + NOTE_PADDING + index * layout.lineHeightPx + baseline;
    tags.push(
      `<text x="${fmt(x + NOTE_PADDING)}" y="${fmt(textY)}" font-family="${family}" font-size="${fmt(layout.fontSize)}" fill="${ink}" xml:space="preserve">${escapeXml(line)}</text>`,
    );
  });
  return tags;
}

function elementTags(element: SceneElement, deps: SvgDeps, theme: Theme): string[] {
  switch (element.type) {
    case "pen": {
      if (element.points.length === 0) return [];
      const d = outlineToPath(getPenOutline(element));
      return [pathTag({ d, fill: themeColor(element.strokeColor, theme) })];
    }
    case "text":
      return textTags(element, deps, theme);
    case "sticky":
      return stickyTags(element, deps);
    default:
      return roughTags(element, deps, theme);
  }
}

/**
 * The drawing as an SVG image (the text of an .svg file). Everything is plain vector shapes: rough.js
 * gives the paths for shapes and lines, pen strokes are filled outlines, and text is real text (so it
 * uses whatever font the viewer has; no font file is embedded). Null when there is nothing to draw.
 */
export function elementsToSvg(
  elements: readonly SceneElement[],
  options: SvgOptions,
  deps: SvgDeps,
): string | null {
  const bounds = exportBounds(elements, EXPORT_PADDING);
  if (!bounds) return null;

  const width = Math.ceil(bounds.width * options.scale);
  const height = Math.ceil(bounds.height * options.scale);
  const viewBox = [bounds.x, bounds.y, bounds.width, bounds.height].map(fmt).join(" ");

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}">`,
  ];
  if (options.background) {
    const paper = options.theme === "dark" ? DARK_BACKGROUND : LIGHT_BACKGROUND;
    lines.push(
      `<rect x="${fmt(bounds.x)}" y="${fmt(bounds.y)}" width="${fmt(bounds.width)}" height="${fmt(bounds.height)}" fill="${paper}"/>`,
    );
  }

  // fonts that some text in the picture uses, carried inside the file
  const used = new Set<FontFamily>();
  for (const element of elements) {
    if (!element.isDeleted && (element.type === "text" || element.type === "sticky")) {
      used.add(element.fontFamily);
    }
  }
  const fontCss = [...used].map((family) => deps.fontCss?.[family]).filter(Boolean);
  if (fontCss.length > 0)
    lines.push(`<defs><style><![CDATA[${fontCss.join(" ")}]]></style></defs>`);

  for (const element of elements) {
    if (element.isDeleted) continue;
    const tags = elementTags(element, deps, options.theme);
    if (tags.length === 0) continue;

    const attributes: string[] = [];
    if (element.opacity < 100) attributes.push(`opacity="${fmt(element.opacity / 100)}"`);
    if (element.angle !== 0) {
      const center = boxCenter(element);
      const degrees = fmt((element.angle * 180) / Math.PI);
      attributes.push(`transform="rotate(${degrees} ${fmt(center.x)} ${fmt(center.y)})"`);
    }
    lines.push(attributes.length > 0 ? `<g ${attributes.join(" ")}>` : "<g>", ...tags, "</g>");
  }

  lines.push("</svg>");
  return lines.join("\n");
}
