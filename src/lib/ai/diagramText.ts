import { distanceToSegment } from "@/lib/geometry/points";
import { toAbsolutePoints } from "@/lib/elements/linear";
import type { LinearElement, SceneElement, StickyElement, TextElement } from "@/lib/elements/types";

/** The most of each list that is written out, so a huge board does not make a huge request. */
const MAX_COMPONENTS = 120;
const MAX_CONNECTIONS = 200;
const MAX_NOTES = 30;
const MAX_LABEL = 80;
const MAX_ARROW_LABEL = 60;
const MAX_NOTE = 200;
/** How far, in board units, a text can be from an arrow and still be the arrow's label. */
const LABEL_REACH = 40;

type Shape = Extract<SceneElement, { type: "rectangle" | "diamond" | "ellipse" }>;

interface Node {
  /** The shape (or, for words on their own, the text) this part of the diagram is. */
  id: string;
  kind: string;
  /** What is written in it ("" when nothing is). */
  label: string;
  /** Unique, as it is written in the description ("Worker", "Worker (2)"). */
  name: string;
  groupIds: string[];
}

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

function tidy(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

const contains = (shape: SceneElement, x: number, y: number) =>
  x >= shape.x && x <= shape.x + shape.width && y >= shape.y && y <= shape.y + shape.height;

/** Words on the board: a text, or a sticky note (which is never the label of a shape or of an arrow). */
type Words = TextElement | StickyElement;

const textLines = (text: Words) =>
  text.text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

/**
 * Writes the board as a short text an AI can read, for the interviewer: the boxes (with what is written in
 * them), the arrows between them (with their labels and direction), the groups, loose notes, and what could
 * not be read. A pure function of the scene: the same board always gives the same text.
 */
export function describeDiagram(elements: readonly SceneElement[]): string {
  const live = elements.filter((element) => !element.isDeleted);
  const shapes = live.filter(
    (el): el is Shape => el.type === "rectangle" || el.type === "diamond" || el.type === "ellipse",
  );
  const texts = live.filter((el): el is TextElement => el.type === "text");
  const stickies = live.filter((el): el is StickyElement => el.type === "sticky");
  const arrows = live.filter((el): el is LinearElement => el.type === "arrow");
  const pens = live.filter((el) => el.type === "pen").length;
  const lines = live.filter((el) => el.type === "line").length;
  if (live.length === 0) return "The board is empty.";

  // each text with words in it belongs to the smallest shape round its middle
  const shapeOfText = new Map<string, Shape>();
  const textsOfShape = new Map<string, TextElement[]>();
  const free: Words[] = [];
  for (const text of texts) {
    if (textLines(text).length === 0) continue;
    const cx = text.x + text.width / 2;
    const cy = text.y + text.height / 2;
    let owner: Shape | null = null;
    for (const shape of shapes) {
      if (!contains(shape, cx, cy)) continue;
      if (!owner || shape.width * shape.height <= owner.width * owner.height) owner = shape;
    }
    if (owner) {
      shapeOfText.set(text.id, owner);
      textsOfShape.set(owner.id, [...(textsOfShape.get(owner.id) ?? []), text]);
    } else {
      free.push(text);
    }
  }
  // a sticky note with words on it stands on its own, wherever it lies
  for (const sticky of stickies) if (textLines(sticky).length > 0) free.push(sticky);

  // words on their own that an arrow sticks to are a part of the diagram, not a note
  const stuckTo = new Set(
    arrows.flatMap((arrow) => [arrow.startBinding?.elementId, arrow.endBinding?.elementId]),
  );
  const nodes: Node[] = [];
  const nodeById = new Map<string, Node>();
  const used = new Map<string, number>();
  const unlabeled = new Map<string, number>();
  const nameFor = (label: string) => {
    const seen = used.get(label) ?? 0;
    used.set(label, seen + 1);
    return seen === 0 ? label : `${label} (${seen + 1})`;
  };

  for (const shape of shapes) {
    const inside = [...(textsOfShape.get(shape.id) ?? [])].sort((a, b) => a.y - b.y || a.x - b.x);
    const label = tidy(inside.flatMap(textLines).join(" / "), MAX_LABEL);
    let base = label;
    if (base === "") {
      const number = (unlabeled.get(shape.type) ?? 0) + 1;
      unlabeled.set(shape.type, number);
      base = `Unlabeled ${shape.type} ${number}`;
    }
    const node: Node = {
      id: shape.id,
      kind: shape.type,
      label,
      name: nameFor(base),
      groupIds: [...new Set([...shape.groupIds, ...inside.flatMap((text) => text.groupIds)])],
    };
    nodes.push(node);
    nodeById.set(shape.id, node);
  }
  const notes: Words[] = [];
  const arrowLabels = new Map<string, string[]>();
  for (const text of free) {
    if (stuckTo.has(text.id)) {
      const label = tidy(textLines(text).join(" "), MAX_LABEL);
      const node: Node = {
        id: text.id,
        kind: text.type === "sticky" ? "sticky note" : "text",
        label,
        name: nameFor(label),
        groupIds: [...text.groupIds],
      };
      nodes.push(node);
      nodeById.set(text.id, node);
      continue;
    }
    if (text.type === "sticky") {
      notes.push(text);
      continue;
    }
    // words close to an arrow label it; the rest are notes
    const middle = { x: text.x + text.width / 2, y: text.y + text.height / 2 };
    let nearest: { arrow: LinearElement; away: number } | null = null;
    for (const arrow of arrows) {
      const points = toAbsolutePoints(arrow);
      for (let i = 0; i + 1 < points.length; i++) {
        const away = distanceToSegment(middle, points[i], points[i + 1]);
        if (!nearest || away < nearest.away) nearest = { arrow, away };
      }
    }
    if (nearest && nearest.away <= LABEL_REACH) {
      const label = tidy(textLines(text).join(" "), MAX_ARROW_LABEL);
      arrowLabels.set(nearest.arrow.id, [...(arrowLabels.get(nearest.arrow.id) ?? []), label]);
    } else {
      notes.push(text);
    }
  }

  const nodeFor = (elementId: string | undefined): Node | undefined => {
    if (!elementId) return undefined;
    const direct = nodeById.get(elementId);
    if (direct) return direct;
    const owner = shapeOfText.get(elementId);
    return owner ? nodeById.get(owner.id) : undefined;
  };

  const connections = arrows.map((arrow) => {
    const start = nodeFor(arrow.startBinding?.elementId)?.name ?? "(not connected)";
    const end = nodeFor(arrow.endBinding?.elementId)?.name ?? "(not connected)";
    const label = arrowLabels.get(arrow.id)?.join(" / ");
    const suffix = label ? `: "${label}"` : "";
    if (arrow.startArrowhead && arrow.endArrowhead) return `${start} <-> ${end}${suffix}`;
    if (arrow.endArrowhead) return `${start} -> ${end}${suffix}`;
    if (arrow.startArrowhead) return `${end} -> ${start}${suffix}`;
    return `${start} -- ${end} (no arrowhead)${suffix}`;
  });

  // groups, numbered in the order they are first met
  const groupNumber = new Map<string, number>();
  const groupMembers = new Map<number, string[]>();
  for (const node of nodes) {
    for (const id of node.groupIds) {
      if (!groupNumber.has(id)) groupNumber.set(id, groupNumber.size + 1);
    }
  }
  for (const node of nodes) {
    for (const id of node.groupIds) {
      const number = groupNumber.get(id)!;
      groupMembers.set(number, [...(groupMembers.get(number) ?? []), node.name]);
    }
  }

  const summary = [
    plural(nodes.length, "component"),
    plural(connections.length, "connection"),
    ...(groupNumber.size > 0 ? [plural(groupNumber.size, "group")] : []),
    ...(notes.length > 0 ? [plural(notes.length, "note")] : []),
  ].join(", ");

  const sections: string[] = [`Board summary: ${summary}.`];
  const list = (title: string, items: string[], max: number, what: string) => {
    if (items.length === 0) return;
    const shown = items.slice(0, max).map((item) => `- ${item}`);
    if (items.length > max) shown.push(`(${items.length - max} more ${what} not shown)`);
    sections.push([`${title}:`, ...shown].join("\n"));
  };
  list(
    "Components",
    nodes.map((node) => `${node.name} (${node.kind})`),
    MAX_COMPONENTS,
    "components",
  );
  list("Connections", connections, MAX_CONNECTIONS, "connections");
  list(
    "Groups",
    [...groupMembers].map(([number, members]) => `Group ${number}: ${members.join(", ")}`),
    MAX_NOTES,
    "groups",
  );
  list(
    "Notes",
    notes.map((note) => `"${tidy(textLines(note).join(" "), MAX_NOTE)}"`),
    MAX_NOTES,
    "notes",
  );
  const unread = [
    ...(pens > 0 ? [plural(pens, "freehand drawing")] : []),
    ...(lines > 0 ? [plural(lines, "plain line")] : []),
  ];
  if (unread.length > 0) sections.push(`Not read: ${unread.join(", ")}.`);
  return sections.join("\n\n");
}
