import type { KeyInfo } from "./shortcuts";
import { TOOLS } from "./tools";

/** One line of the help: what it does, and the key combinations that do it (each combination is a list of key caps). */
export interface ShortcutHelpItem {
  label: string;
  keys: string[][];
  /**
   * A key press that must make the board do something (see shortcutFor). The tests run every probe, so the help
   * cannot list a shortcut that does not exist.
   */
  probe?: KeyInfo;
}

export interface ShortcutHelpGroup {
  title: string;
  items: ShortcutHelpItem[];
}

const press = (
  key: string,
  options: { code?: string; ctrl?: boolean; shift?: boolean } = {},
): KeyInfo => ({
  key,
  code: options.code ?? key,
  ctrlKey: !!options.ctrl,
  metaKey: false,
  shiftKey: !!options.shift,
  altKey: false,
});

/**
 * Everything the "Keyboard shortcuts" dialog shows. "Ctrl" means Cmd on a Mac. The tools come from the toolbar's
 * own table, so a new tool cannot be left out.
 */
export const SHORTCUT_GROUPS: readonly ShortcutHelpGroup[] = [
  {
    title: "Tools",
    items: TOOLS.map((info) => ({
      label: info.label,
      keys: info.keys.map((key) => [key.toUpperCase()]),
    })),
  },
  {
    title: "Editing the selection",
    items: [
      { label: "Select everything", keys: [["Ctrl", "A"]], probe: press("a", { ctrl: true }) },
      { label: "Delete", keys: [["Delete"], ["Backspace"]], probe: press("Delete") },
      {
        label: "Move a little (hold Shift to move more)",
        keys: [["←"], ["→"], ["↑"], ["↓"]],
        probe: press("ArrowLeft", { code: "ArrowLeft" }),
      },
      { label: "Duplicate", keys: [["Ctrl", "D"]], probe: press("d", { ctrl: true }) },
      { label: "Group", keys: [["Ctrl", "G"]], probe: press("g", { ctrl: true }) },
      {
        label: "Ungroup",
        keys: [["Ctrl", "Shift", "G"]],
        probe: press("g", { ctrl: true, shift: true }),
      },
      {
        label: "Bring forward / send backward",
        keys: [
          ["Ctrl", "]"],
          ["Ctrl", "["],
        ],
        probe: press("]", { code: "BracketRight", ctrl: true }),
      },
      {
        label: "Bring to front / send to back",
        keys: [
          ["Ctrl", "Shift", "]"],
          ["Ctrl", "Shift", "["],
        ],
        probe: press("}", { code: "BracketRight", ctrl: true, shift: true }),
      },
      { label: "Let go of the selection", keys: [["Esc"]], probe: press("Escape") },
    ],
  },
  {
    title: "Undo and the clipboard",
    items: [
      { label: "Undo", keys: [["Ctrl", "Z"]], probe: press("z", { ctrl: true }) },
      {
        label: "Redo",
        keys: [
          ["Ctrl", "Shift", "Z"],
          ["Ctrl", "Y"],
        ],
        probe: press("y", { ctrl: true }),
      },
      { label: "Copy", keys: [["Ctrl", "C"]] },
      { label: "Cut", keys: [["Ctrl", "X"]] },
      { label: "Paste", keys: [["Ctrl", "V"]] },
    ],
  },
  {
    title: "Moving around",
    items: [
      { label: "Pan the board", keys: [["Space", "drag"], ["H", "drag"], ["scroll"]] },
      { label: "Zoom", keys: [["Ctrl", "scroll"], ["pinch"]] },
    ],
  },
  {
    title: "Writing text",
    items: [
      { label: "A new line", keys: [["Enter"], ["Shift", "Enter"]] },
      { label: "Finish the text", keys: [["Esc"], ["Ctrl", "Enter"]] },
    ],
  },
  {
    title: "Help",
    items: [{ label: "Show or hide this help", keys: [["?"]] }],
  },
];

/** Is this key press the one that opens the help (a question mark on its own)? */
export function isHelpKey(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): boolean {
  return event.key === "?" && !event.ctrlKey && !event.metaKey && !event.altKey;
}
