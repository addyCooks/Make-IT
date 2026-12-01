import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The Make IT logo files. They are made by `npm run brand:build` (scripts/brand) and checked in, so the
 * website and the places that need a picture (Google's consent screen, the browser tab, a phone's home
 * screen) get exactly the same drawing. These tests make sure the files are all there, are clean, and
 * have the pixel sizes those places ask for.
 */
const root = process.cwd();
const path = (file: string) => join(root, file);
const bytes = (file: string) => readFileSync(path(file));

const SVG_FILES = [
  "public/brand/make-it-logo.svg",
  "public/brand/make-it-logo-on-dark.svg",
  "public/brand/make-it-mark.svg",
  "src/app/icon.svg",
];

describe("the Make IT logo: SVG files", () => {
  it.each(SVG_FILES)("%s exists and is a small, self-contained SVG", (file) => {
    expect(existsSync(path(file)), `${file} is missing`).toBe(true);
    const svg = bytes(file).toString("utf8");
    expect(svg.trimStart().startsWith("<svg")).toBe(true);
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toMatch(/viewBox="[\d.\s-]+"/);
    // a screen reader and the browser's tab tooltip read this
    expect(svg).toMatch(/<title>[^<]+<\/title>/);
    expect(statSync(path(file)).size).toBeLessThan(8 * 1024);
  });

  it.each(SVG_FILES)(
    "%s does not depend on a font, an image or anything outside the file",
    (file) => {
      if (!existsSync(path(file))) throw new Error(`${file} is missing`);
      const svg = bytes(file).toString("utf8");
      // the letters are drawn as shapes, so the logo looks the same everywhere
      expect(svg).not.toMatch(/<text[\s>]/);
      expect(svg).not.toContain("font-family");
      expect(svg).not.toMatch(/<(image|script|foreignObject|style)[\s>]/);
      // the only web address allowed is the SVG namespace itself
      expect(svg.replace('xmlns="http://www.w3.org/2000/svg"', "")).not.toMatch(/https?:/);
    },
  );

  it("the tab icon is a pale tile with the sketched indigo box around IT, like the logo", () => {
    const icon = bytes("src/app/icon.svg").toString("utf8");
    expect(icon).toContain('fill="#eef2ff"'); // the pale tile
    expect(icon).toContain("Q90 10 90 16"); // the sketched box, the same drawing as the logo's
    expect(icon).toContain('stroke="#4f46e5"'); // drawn in the logo's indigo
    expect(icon).not.toContain('fill="#4f46e5"'); // no longer a solid indigo tile
  });

  it("the on-dark logo has light lettering and the normal logo has dark lettering", () => {
    const normal = bytes("public/brand/make-it-logo.svg").toString("utf8");
    const dark = bytes("public/brand/make-it-logo-on-dark.svg").toString("utf8");
    expect(normal).toContain("#1e1b4b");
    expect(normal).not.toContain("#ffffff");
    expect(dark).toContain("#ffffff");
    expect(dark).not.toContain("#1e1b4b");
  });
});

/** The width and height written in a PNG file's first chunk (IHDR). */
function pngSize(data: Buffer): { width: number; height: number } {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  expect([...data.subarray(0, 8)], "not a PNG file").toEqual(signature);
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

describe("the Make IT logo: picture files", () => {
  it("has a 120 x 120 PNG for Google's consent screen, under 1 MB", () => {
    const file = "public/brand/make-it-google-120.png";
    expect(existsSync(path(file)), `${file} is missing`).toBe(true);
    expect(pngSize(bytes(file))).toEqual({ width: 120, height: 120 });
    expect(statSync(path(file)).size).toBeLessThan(1024 * 1024);
  });

  it("has a 180 x 180 PNG for a phone's home screen", () => {
    const file = "src/app/apple-icon.png";
    expect(existsSync(path(file)), `${file} is missing`).toBe(true);
    expect(pngSize(bytes(file))).toEqual({ width: 180, height: 180 });
  });

  it("has a favicon.ico holding 16, 32 and 48 pixel pictures", () => {
    const file = "src/app/favicon.ico";
    expect(existsSync(path(file)), `${file} is missing`).toBe(true);
    const ico = bytes(file);
    expect(ico.readUInt16LE(0)).toBe(0); // reserved
    expect(ico.readUInt16LE(2)).toBe(1); // 1 means an icon file
    const count = ico.readUInt16LE(4);
    expect(count).toBe(3);
    const sizes: number[] = [];
    for (let i = 0; i < count; i++) {
      const entry = 6 + i * 16;
      const width = ico[entry] || 256;
      const height = ico[entry + 1] || 256;
      const length = ico.readUInt32LE(entry + 8);
      const offset = ico.readUInt32LE(entry + 12);
      // every picture inside is a PNG of the size the entry says
      const picture = pngSize(ico.subarray(offset, offset + length));
      expect(picture).toEqual({ width, height });
      sizes.push(width);
    }
    expect(sizes).toEqual([16, 32, 48]);
  });
});
