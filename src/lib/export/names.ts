/** The kinds of file that can be saved. */
export type ExportKind = "png" | "svg" | "rea";

const two = (n: number) => String(n).padStart(2, "0");

/**
 * The name for a downloaded file: "rea-board-2026-11-26.png" (the date is the local one), or
 * "rea-selection-..." when only the selected elements are saved.
 */
export function exportFileName(
  kind: ExportKind,
  now: Date,
  options: { selection?: boolean } = {},
): string {
  const date = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  return `rea-${options.selection ? "selection" : "board"}-${date}.${kind}`;
}
