import { normalizeHex } from "./color";

export type Theme = "light" | "dark";

/** The colour of the paper in each theme. */
export const LIGHT_BACKGROUND = "#ffffff";
export const DARK_BACKGROUND = "#121212";

/** How much of the lightness is flipped: 93% leaves white as a very dark grey, not pure black. */
const FLIP = 0.93;

function hexToHsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const sector = Math.floor(h / 60) % 6;
  const [r, g, b] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ][sector];
  return `#${[r, g, b]
    .map((channel) =>
      Math.round((channel + m) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/**
 * The colour to draw for a stored colour in a theme. In the light theme nothing changes. In the dark
 * theme the lightness is flipped and the hue and saturation are kept: black ink becomes light grey,
 * white becomes the dark paper colour, a red stays red and a pale pink fill becomes a dark tint. The
 * stored drawing is never changed, so switching back (or exporting for the light theme) gives the
 * original colours. Only #rgb and #rrggbb colours are converted; "transparent" and anything else
 * is left as it is.
 */
export function themeColor(color: string, theme: Theme): string {
  if (theme === "light") return color;
  const hex = normalizeHex(color);
  if (hex === null) return color;
  const [h, s, l] = hexToHsl(hex);
  return hslToHex(h, s, 1 - FLIP * l);
}
