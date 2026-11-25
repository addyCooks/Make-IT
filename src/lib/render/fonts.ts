import type { FontFamily } from "@/lib/elements/types";

// Plain system fonts for now. A bundled handwriting font comes later (it matters most when
// exporting images, so the picture looks the same on every computer).
const STACKS: Record<FontFamily, string> = {
  hand: '"Segoe Print", "Bradley Hand", "Chalkboard SE", "Comic Sans MS", cursive',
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
