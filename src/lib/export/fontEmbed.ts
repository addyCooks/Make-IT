/** The part of a stylesheet that we read. The browser's `CSSStyleSheet` fits, and tests pass fakes. */
export interface SheetLike {
  href: string | null;
  cssRules: CSSRuleList;
}

/** The kind number of an @font-face rule in the browser's style rules. */
const FONT_FACE_RULE = 5;

/** The bytes as base64 text. Done in pieces, because one huge call would overflow the stack. */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const piece = 0x8000;
  for (let start = 0; start < bytes.length; start += piece) {
    binary += String.fromCharCode(...bytes.subarray(start, start + piece));
  }
  return btoa(binary);
}

/** An @font-face rule that carries the font file inside it, so an SVG needs nothing from outside. */
export function fontFaceCss(family: string, woff2: Uint8Array): string {
  return `@font-face{font-family:"${family}";font-style:normal;font-weight:400;src:url(data:font/woff2;base64,${bytesToBase64(woff2)}) format("woff2");}`;
}

const WOFF2_URL = /url\(\s*(["']?)([^"')]+?\.woff2(?:[?#][^"')]*)?)\1\s*\)/i;

/**
 * Finds the address of a font's woff2 file by looking at the @font-face rules the page has loaded
 * (the bundled font's CSS says where its file is, and the build gives that file a changing name, so
 * the page is the place to ask). Stylesheets the browser does not let us read are skipped. Null when
 * the font is not there or has no woff2 file. `baseUrl` is used for a stylesheet with no address of
 * its own (a <style> tag).
 */
export function findFontFaceUrl(
  sheets: ArrayLike<SheetLike>,
  family: string,
  baseUrl?: string,
): string | null {
  const wanted = family.toLowerCase();
  for (let i = 0; i < sheets.length; i++) {
    const sheet = sheets[i];
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // a stylesheet from another site: not ours to read
    }
    for (let j = 0; j < rules.length; j++) {
      const rule = rules[j] as CSSFontFaceRule;
      if (rule.type !== FONT_FACE_RULE) continue;
      const name = rule.style
        .getPropertyValue("font-family")
        .trim()
        .replace(/^["']|["']$/g, "");
      if (name.toLowerCase() !== wanted) continue;
      const match = WOFF2_URL.exec(rule.style.getPropertyValue("src"));
      if (!match) continue;
      try {
        return new URL(match[2], sheet.href ?? baseUrl).href;
      } catch {
        continue; // no way to tell where this address leads
      }
    }
  }
  return null;
}
