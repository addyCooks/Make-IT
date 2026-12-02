import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/a11y/contrast";
import { NOTE_INK, PASTEL_COLORS, PASTEL_NAMES } from "@/lib/style/palette";
import { DARK_BACKGROUND } from "@/lib/style/theme";

/**
 * The design tokens of the new look live in src/app/globals.css: the paper colour, a warm grey scale, round corners and
 * soft shadows. Every component picks them up through Tailwind's theme, so one change there restyles the whole app.
 * These tests pin down the things that must stay true whatever the exact colours are: it is readable, the greys step
 * evenly from light to dark, the corners are round, and the pastel colours match the palette the code uses.
 */
const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

/** The text between the braces of the first block that starts with this selector. */
function block(selector: string): string {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`${selector} is not in globals.css`);
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error(`${selector} is not closed`);
}

function variables(text: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const match of text.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g))
    found[match[1]] = match[2].trim();
  return found;
}

const light = variables(block(":root {"));
const dark = variables(block(".dark {"));
const theme = variables(block("@theme {"));
const SCALE = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
const grey = (step: number) => theme[`--color-zinc-${step}`];
const rem = (value: string) => Number.parseFloat(value);

describe("the paper", () => {
  it("is a warm off-white in the light theme, not pure white", () => {
    const ratio = contrastRatio(light["--background"], "#ffffff");
    expect(ratio).toBeGreaterThan(1.02);
    expect(ratio).toBeLessThan(1.15);
  });

  it("is the same dark paper as the exports use, in the dark theme", () => {
    expect(dark["--background"]).toBe(DARK_BACKGROUND);
  });

  it("keeps the main text easy to read in both themes", () => {
    expect(contrastRatio(light["--foreground"], light["--background"])).toBeGreaterThanOrEqual(12);
    expect(contrastRatio(dark["--foreground"], dark["--background"])).toBeGreaterThanOrEqual(12);
  });
});

describe("the warm grey scale (it replaces Tailwind's zinc, so every component takes it)", () => {
  it("has all eleven steps as #rrggbb colours", () => {
    for (const step of SCALE) expect(grey(step), `zinc-${step}`).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("gets steadily darker from 50 to 950", () => {
    const ratios = SCALE.map((step) => contrastRatio(grey(step), "#ffffff"));
    for (let i = 1; i < ratios.length; i++) expect(ratios[i]).toBeGreaterThan(ratios[i - 1]);
  });

  it("keeps small grey text readable: zinc-500 on white and on the paper", () => {
    expect(contrastRatio(grey(500), "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(grey(500), light["--background"])).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps hints readable in the dark theme: zinc-400 on the dark panel colour zinc-900", () => {
    expect(contrastRatio(grey(400), grey(900))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("round corners and soft shadows", () => {
  it("rounds every size more than before (cards and panels at 1rem or more)", () => {
    expect(rem(theme["--radius-md"])).toBeGreaterThanOrEqual(0.625);
    expect(rem(theme["--radius-lg"])).toBeGreaterThanOrEqual(0.75);
    expect(rem(theme["--radius-xl"])).toBeGreaterThanOrEqual(1);
    expect(rem(theme["--radius-2xl"])).toBeGreaterThanOrEqual(1.5);
  });

  it("defines the shadows, each one a soft layered shadow", () => {
    for (const size of ["sm", "md", "lg"]) {
      const shadow = theme[`--shadow-${size}`];
      expect(shadow, `shadow-${size}`).toBeTruthy();
      expect(shadow).toMatch(/rgb\(.*\/\s*0?\.\d+\)/); // a see-through colour, not a hard black
    }
  });
});

describe("the type", () => {
  it("uses the app's own font everywhere, not Arial", () => {
    const body = block("body {");
    expect(body).not.toMatch(/Arial/i);
    expect(body).toContain("var(--font-sans)");
  });
});

describe("the pastel palette in the CSS", () => {
  it("matches the palette the code uses, name by name", () => {
    for (const name of PASTEL_NAMES) {
      expect(light[`--pastel-${name}`], name).toBe(PASTEL_COLORS[name]);
    }
    expect(light["--note-ink"]).toBe(NOTE_INK);
  });
});
