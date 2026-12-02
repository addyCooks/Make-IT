import type { FontFamily } from "@/lib/elements/types";

/**
 * The handwriting font that comes with Make IT (Kalam, SIL Open Font License 1.1, from the @fontsource/kalam
 * package, loaded in the page's CSS). Bundling it means text looks the same on every computer and in
 * exports. The sans and mono choices still use whatever the computer has.
 */
export const HAND_FONT_FAMILY = "Kalam";

// The hand stack falls back to system handwriting fonts if the bundled one has not loaded (yet).
const STACKS: Record<FontFamily, string> = {
  hand: `"${HAND_FONT_FAMILY}", "Segoe Print", "Bradley Hand", "Chalkboard SE", "Comic Sans MS", cursive`,
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  mono: 'ui-monospace, "Cascadia Code", Menlo, Consolas, monospace',
};

/** The CSS font-family list for a font choice. */
export function fontStack(family: FontFamily): string {
  return STACKS[family];
}

/** A value for canvas `ctx.font` (or CSS `font`), for example `20px "Segoe Print", cursive`. */
export function fontString(family: FontFamily, fontSize: number): string {
  return `${fontSize}px ${STACKS[family]}`;
}
