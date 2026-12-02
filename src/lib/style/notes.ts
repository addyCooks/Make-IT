import { contrastRatio } from "@/lib/a11y/contrast";
import { normalizeHex } from "./color";
import { NOTE_INK, PASTEL_COLORS, PASTEL_NAMES, pickPastel, type PastelName } from "./palette";

/** The colours a note can have: the six pastels, in the order of the palette. */
export const NOTE_COLORS: readonly string[] = PASTEL_NAMES.map((name) => PASTEL_COLORS[name]);

/** A new note is turned by a little, in radians: never straight, never more than three degrees. */
export const MIN_TILT = (0.5 * Math.PI) / 180;
export const MAX_TILT = (3 * Math.PI) / 180;

/**
 * The colour a note really has. A note always has one of the colours on the paper stack, so a colour that is not a pastel
 * (a shape's "transparent", an old red) gives yellow, and a pastel is kept (in lower case).
 */
export function noteBackground(color: string): string {
  const lower = color.toLowerCase();
  return NOTE_COLORS.includes(lower) ? lower : PASTEL_COLORS.yellow;
}

/**
 * The colour the paper is drawn in. Any hex colour typed in the style panel is kept; a note that somehow has no colour
 * ("transparent", or something that is not a colour) gets yellow, so a note is never see-through paper.
 */
export function paperColor(color: string): string {
  return normalizeHex(color) ?? PASTEL_COLORS.yellow;
}

/** The colour the words are written in: the dark note ink, unless the paper is so dark that white is easier to read. */
export function noteInk(paper: string): string {
  return contrastRatio(NOTE_INK, paper) >= 4.5 ? NOTE_INK : "#ffffff";
}

/**
 * A random little tilt in radians. The first number from `random` (0 up to but not including 1) chooses the way, the
 * second how much, so the tilt is between MIN_TILT and MAX_TILT either way.
 */
export function randomTilt(random: () => number): number {
  const way = random() < 0.5 ? -1 : 1;
  return way * (MIN_TILT + random() * (MAX_TILT - MIN_TILT));
}

/**
 * What a new note's paper looks like: a random pastel (never the one before it) while the random colours are on, and the
 * colour that was chosen last when they are off. `pastel` is the pastel that was picked at random, for the caller to
 * remember, or null when nothing was picked at random.
 */
export function noteLook(input: {
  randomFill: boolean;
  lastPastel: PastelName | null;
  lastBackground: string;
  random: () => number;
}): { background: string; pastel: PastelName | null } {
  if (input.randomFill) {
    const pastel = pickPastel(input.random, input.lastPastel);
    return { background: PASTEL_COLORS[pastel], pastel };
  }
  return { background: noteBackground(input.lastBackground), pastel: null };
}
