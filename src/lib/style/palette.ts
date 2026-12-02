/**
 * The pastel colours of the new look. They colour the floating shapes on the landing page, the sticky notes, and the
 * shapes people draw, so everything shares one friendly set. The same colours are in src/app/globals.css as
 * `--pastel-<name>` (a test makes sure the two lists never drift apart).
 */
export const PASTEL_NAMES = ["yellow", "pink", "blue", "green", "purple", "orange"] as const;

export type PastelName = (typeof PASTEL_NAMES)[number];

export const PASTEL_COLORS: Record<PastelName, string> = {
  yellow: "#fff1a8",
  pink: "#ffc9de",
  blue: "#bfe0fd",
  green: "#c8efd3",
  purple: "#ddd0ff",
  orange: "#ffd6b0",
};

/** The dark ink that text on a pastel colour is written in (a test checks it is easy to read on every one). */
export const NOTE_INK = "#2b2a33";

/**
 * A random pastel that is not the one used just before it (`previous`, or null for the first), so two shapes in a row
 * never match. `random` gives a number from 0 up to but not including 1, like Math.random.
 */
export function pickPastel(random: () => number, previous: PastelName | null): PastelName {
  const choices = PASTEL_NAMES.filter((name) => name !== previous);
  const index = Math.min(choices.length - 1, Math.floor(random() * choices.length));
  return choices[index];
}
