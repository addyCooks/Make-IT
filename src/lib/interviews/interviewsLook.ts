import type { PastelName } from "@/lib/style/palette";

// Small pure helpers for the look of "My practice interviews" (the words and colours that depend on the data).

/** "No interviews yet", "1 interview", "12 interviews". */
export function interviewCountLabel(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "No interviews yet";
  return count === 1 ? "1 interview" : `${count} interviews`;
}

/** The pastel colour of a score's small tag: green for a good score, yellow for an ok one, pink for a weak one. */
export function scoreTint(overall: number): PastelName {
  if (overall >= 7) return "green";
  if (overall >= 4) return "yellow";
  return "pink";
}
