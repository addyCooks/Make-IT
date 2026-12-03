import type { PastelName } from "@/lib/style/palette";
import type { Role } from "./permissions";

// Small pure helpers for the look of "My boards" (the words and colours that depend on the data).

/** "No boards yet", "1 board", "12 boards". */
export function boardCountLabel(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "No boards yet";
  return count === 1 ? "1 board" : `${count} boards`;
}

/** The pastel colour of a role's small tag: one for each role, the same pastels as the board's shapes. */
export function roleTint(role: Role): PastelName {
  switch (role) {
    case "owner":
      return "purple";
    case "editor":
      return "blue";
    case "viewer":
      return "yellow";
  }
}

/**
 * How many milliseconds late the card at this place in the list arrives, so the cards appear one after another.
 * It stops growing after the first few, so a long list does not make the last cards wait.
 */
export function staggerDelay(index: number, step = 70, last = 8): number {
  if (!Number.isFinite(index)) return 0;
  return Math.min(Math.max(0, Math.trunc(index)), last) * step;
}

/** The name to greet somebody by: the first word of their name, or "there" when there is none. */
export function firstName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return first === "" ? "there" : first;
}
