/**
 * How readable is one colour on another? Both numbers come from the WCAG rules for web accessibility: a
 * contrast ratio of 4.5 is the minimum for normal text, and 7 is the stricter level ("AAA").
 */

/** The red, green and blue (0-255) of a #rgb or #rrggbb colour. Throws for anything else. */
function parseHex(hex: string): [number, number, number] {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) throw new Error(`"${hex}" is not a #rgb or #rrggbb colour`);
  const digits =
    match[1].length === 3
      ? match[1]
          .split("")
          .map((digit) => digit + digit)
          .join("")
      : match[1];
  return [0, 2, 4].map((start) => Number.parseInt(digits.slice(start, start + 2), 16)) as [
    number,
    number,
    number,
  ];
}

/** How bright a colour looks to the eye: 0 is black and 1 is white (green counts most, blue least). */
export function relativeLuminance(hex: string): number {
  const [red, green, blue] = parseHex(hex).map((value) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return Math.round(luminance * 1e10) / 1e10; // so white is exactly 1, not 1.0000000000000002
}

/** The contrast ratio of two colours, from 1 (the same) to 21 (black on white). The order does not matter. */
export function contrastRatio(first: string, second: string): number {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
