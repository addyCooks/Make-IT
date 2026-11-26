import { arrowKeyDelta } from "@/lib/scene/move";
import type { ZMove } from "@/lib/scene/zOrder";

/** What a key press does to the selection. */
export type ShortcutAction =
  | { type: "delete" }
  | { type: "clear" }
  | { type: "nudge"; dx: number; dy: number }
  | { type: "selectAll" }
  | { type: "group" }
  | { type: "ungroup" }
  | { type: "duplicate" }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "reorder"; move: ZMove };

export interface KeyInfo {
  key: string;
  /** The physical key ("BracketLeft"), which does not change with Shift or the keyboard layout. */
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/**
 * The editing shortcut for a key press, or null if the key is not one. Ctrl and Cmd mean the same
 * thing. Copy, cut and paste are not here: they come from the browser's own clipboard events.
 * Tool letters are not here either (see lib/tools/tools): they never use Ctrl, Cmd or Alt.
 */
export function shortcutFor(event: KeyInfo): ShortcutAction | null {
  if (event.altKey) return null;
  const mod = event.ctrlKey || event.metaKey;

  if (!mod) {
    if (event.key === "Delete" || event.key === "Backspace") return { type: "delete" };
    if (event.key === "Escape") return { type: "clear" };
    const delta = arrowKeyDelta(event.key, event.shiftKey);
    return delta ? { type: "nudge", dx: delta.x, dy: delta.y } : null;
  }

  if (event.code === "BracketRight") {
    return { type: "reorder", move: event.shiftKey ? "front" : "forward" };
  }
  if (event.code === "BracketLeft") {
    return { type: "reorder", move: event.shiftKey ? "back" : "backward" };
  }

  switch (event.key.toLowerCase()) {
    case "a":
      return event.shiftKey ? null : { type: "selectAll" };
    case "g":
      return { type: event.shiftKey ? "ungroup" : "group" };
    case "d":
      return event.shiftKey ? null : { type: "duplicate" };
    case "z":
      return { type: event.shiftKey ? "redo" : "undo" };
    case "y":
      return event.shiftKey ? null : { type: "redo" };
    default:
      return null;
  }
}
