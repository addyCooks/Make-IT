import { describe, expect, it } from "vitest";
import { bytesToBase64, findFontFaceUrl, fontFaceCss, type SheetLike } from "./fontEmbed";

/** A pretend @font-face rule. */
const fontRule = (family: string, src: string) => ({
  type: 5,
  style: {
    getPropertyValue: (name: string) =>
      name === "font-family" ? family : name === "src" ? src : "",
  },
});
const otherRule = { type: 1, style: { getPropertyValue: () => "" } };
const sheet = (
  rules: unknown[],
  href: string | null = "http://localhost:3100/_next/static/css/app.css",
): SheetLike => ({
  href,
  cssRules: rules as unknown as CSSRuleList,
});

describe("bytesToBase64", () => {
  it("turns bytes into base64 text", () => {
    expect(bytesToBase64(new Uint8Array([72, 101, 108, 108, 111]))).toBe("SGVsbG8=");
    expect(bytesToBase64(new Uint8Array([]))).toBe("");
  });

  it("copes with a whole font file (tens of thousands of bytes)", () => {
    const bytes = new Uint8Array(200_000).map((_, i) => i % 251);
    const text = bytesToBase64(bytes);
    expect(text.length).toBe(Math.ceil(200_000 / 3) * 4);
    expect(atob(text.slice(0, 8))).toHaveLength(6);
  });
});

describe("fontFaceCss", () => {
  it("is an @font-face rule that holds the font file inside it", () => {
    const css = fontFaceCss("Kalam", new Uint8Array([72, 101, 108, 108, 111]));
    expect(css).toBe(
      '@font-face{font-family:"Kalam";font-style:normal;font-weight:400;src:url(data:font/woff2;base64,SGVsbG8=) format("woff2");}',
    );
  });
});

describe("findFontFaceUrl", () => {
  const kalam = fontRule(
    '"Kalam"',
    "url(./files/kalam-latin-400-normal.woff2) format('woff2'), url(./files/kalam-latin-400-normal.woff) format('woff')",
  );

  it("finds the woff2 file of a font in the page's stylesheets, as a full address", () => {
    expect(findFontFaceUrl([sheet([otherRule, kalam])], "Kalam")).toBe(
      "http://localhost:3100/_next/static/css/files/kalam-latin-400-normal.woff2",
    );
  });

  it("understands addresses that start at the root of the site", () => {
    const rule = fontRule("Kalam", 'url("/_next/static/media/kalam.abc123.woff2") format("woff2")');
    expect(findFontFaceUrl([sheet([rule])], "Kalam")).toBe(
      "http://localhost:3100/_next/static/media/kalam.abc123.woff2",
    );
  });

  it("matches the family however it is quoted or capitalised", () => {
    for (const written of ['"Kalam"', "'Kalam'", "Kalam", "kalam"]) {
      const rule = fontRule(written, "url(/k.woff2) format('woff2')");
      expect(findFontFaceUrl([sheet([rule])], "Kalam")).not.toBeNull();
    }
  });

  it("looks through every stylesheet, and skips ones it is not allowed to read", () => {
    const blocked = {
      href: "https://fonts.example/other.css",
      get cssRules(): CSSRuleList {
        throw new DOMException("not allowed", "SecurityError");
      },
    } as SheetLike;
    expect(findFontFaceUrl([blocked, sheet([otherRule]), sheet([kalam])], "Kalam")).not.toBeNull();
  });

  it("uses the base address for a stylesheet that has no address of its own (a <style> tag)", () => {
    const rule = fontRule("Kalam", "url(/k.woff2) format('woff2')");
    expect(findFontFaceUrl([sheet([rule], null)], "Kalam", "http://localhost:3100/board")).toBe(
      "http://localhost:3100/k.woff2",
    );
  });

  it("is null when there is no such font, or it has no woff2 file", () => {
    expect(findFontFaceUrl([sheet([kalam])], "Caveat")).toBeNull();
    const woffOnly = fontRule("Kalam", "url(./k.woff) format('woff')");
    expect(findFontFaceUrl([sheet([woffOnly])], "Kalam")).toBeNull();
    expect(findFontFaceUrl([], "Kalam")).toBeNull();
  });
});
