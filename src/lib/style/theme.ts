import { relativeLuminance } from "@/lib/a11y/contrast";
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

/** How bright (0 dark to 1 white) every coloured fill is drawn in the dark theme: dark enough for light ink on top. */
const DARK_FILL_LUMINANCE = 0.1;

/**
 * The colour to draw a shape's background in for a stored colour. The light theme draws it as stored. In the dark theme
 * white and greys flip like the ink does (so white matches the dark paper), but a real colour keeps its hue and stays
 * colourful: every pastel is drawn at the same dark brightness, so light ink on top is easy to read and the six pastels
 * still look like six different colours (flipping their lightness, as `themeColor` does, turned them into muddy
 * brown and maroon). The stored drawing is never changed.
 */
export function themeFill(color: string, theme: Theme): string {
  if (theme === "light") return color;
  const hex = normalizeHex(color);
  if (hex === null) return color;
  const [hue, saturation] = hexToHsl(hex);
  if (saturation < 0.12) return themeColor(color, theme);

  // find, by halving the range, the lightness at which this colour has the target brightness
  let low = 0.04;
  let high = 0.7;
  for (let step = 0; step < 24; step++) {
    const middle = (low + high) / 2;
    if (relativeLuminance(hslToHex(hue, saturation, middle)) < DARK_FILL_LUMINANCE) low = middle;
    else high = middle;
  }
  return hslToHex(hue, saturation, (low + high) / 2);
}
