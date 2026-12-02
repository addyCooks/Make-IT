import type { ElementType } from "@/lib/elements/types";

/** Everything the toolbar can switch to. */
export type Tool =
  | "select"
  | "hand"
  | "rectangle"
  | "diamond"
  | "ellipse"
  | "line"
  | "arrow"
  | "pen"
  | "text"
  | "note";

export interface ToolInfo {
  tool: Tool;
  label: string;
  /** The key shown on the toolbar button. */
  hint: string;
  /** All the keys that pick this tool (lower case). */
  keys: string[];
}

/** The toolbar, left to right. Number keys follow the order of the drawing tools (1 = select ... 9 = sticky note). */
export const TOOLS: readonly ToolInfo[] = [
  { tool: "hand", label: "Hand (pan)", hint: "H", keys: ["h"] },
  { tool: "select", label: "Selection", hint: "1", keys: ["v", "1"] },
  { tool: "rectangle", label: "Rectangle", hint: "2", keys: ["r", "2"] },
  { tool: "diamond", label: "Diamond", hint: "3", keys: ["d", "3"] },
  { tool: "ellipse", label: "Ellipse", hint: "4", keys: ["o", "4"] },
  { tool: "arrow", label: "Arrow", hint: "5", keys: ["a", "5"] },
  { tool: "line", label: "Line", hint: "6", keys: ["l", "6"] },
  { tool: "pen", label: "Pen", hint: "7", keys: ["p", "7"] },
  { tool: "text", label: "Text", hint: "8", keys: ["t", "8"] },
  { tool: "note", label: "Sticky note", hint: "9", keys: ["n", "9"] },
];

/**
 * Which tool a key press picks, or null. Key 0 is kept free for a tool that comes later (the eraser).
 * Pressing a key together with Ctrl, Cmd or Alt never picks a tool, so browser shortcuts keep working.
 */
export function toolForKey(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): Tool | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const key = event.key.toLowerCase();
  return TOOLS.find((info) => info.keys.includes(key))?.tool ?? null;
}

/** The kind of element a tool draws. Select and hand draw nothing. */
export function elementTypeForTool(tool: Tool): ElementType | null {
  switch (tool) {
    case "rectangle":
    case "diamond":
    case "ellipse":
    case "line":
    case "arrow":
    case "pen":
    case "text":
      return tool;
    case "note":
      return "sticky";
    case "select":
    case "hand":
      return null;
  }
}
