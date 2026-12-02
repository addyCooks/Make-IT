/** The kinds of file that can be saved. */
export type ExportKind = "png" | "svg" | "makeit";

const two = (n: number) => String(n).padStart(2, "0");

/**
 * The name for a downloaded file: "make-it-board-2026-11-26.png" (the date is the local one), or
 * "make-it-selection-..." when only the selected elements are saved.
 */
export function exportFileName(
  kind: ExportKind,
  now: Date,
  options: { selection?: boolean } = {},
): string {
  const date = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  return `make-it-${options.selection ? "selection" : "board"}-${date}.${kind}`;
}
