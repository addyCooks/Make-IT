/**
 * Where the focus goes when Tab is pressed inside a dialog that holds `count` things the keyboard can reach.
 * `current` is the place of the thing that has the focus now, or -1 when the focus is on the dialog's own box
 * (or somewhere outside it). The answer is the place to move the focus to, "stay" when there is nothing to move
 * to, or null when the browser's own Tab is fine (the focus is in the middle, not at an end).
 */
export function trapTarget(
  count: number,
  current: number,
  backwards: boolean,
): number | "stay" | null {
  if (count === 0) return "stay";
  if (current < 0) return backwards ? count - 1 : 0;
  if (!backwards && current === count - 1) return 0;
  if (backwards && current === 0) return count - 1;
  return null;
}

/**
 * Where the arrow keys move the focus in a menu with `count` items (`current` is the item that has it, or -1).
 * Down and up go round at the ends; Home and End jump to the first and the last. null: not a key for the menu.
 */
export function menuTarget(count: number, current: number, key: string): number | null {
  if (count === 0) return null;
  switch (key) {
    case "ArrowDown":
      return current < 0 ? 0 : (current + 1) % count;
    case "ArrowUp":
      return current <= 0 ? count - 1 : current - 1;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}
