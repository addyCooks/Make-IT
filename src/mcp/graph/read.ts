import { toAbsolutePoints } from "@/lib/elements/linear";
import type { LinearElement, SceneElement, TextElement } from "@/lib/elements/types";
import { distanceToSegment } from "@/lib/geometry/points";

/** How far, in board units, the middle of a text can be from an arrow and still be the arrow's words. */
const LABEL_REACH = 40;

export interface GraphNode {
  /** The id of its shape (or sticky note, or text), which is the id an agent uses. */
  id: string;
  kind: "box" | "diamond" | "ellipse" | "note" | "text";
  /** What is written in it, lines separated by "\n" ("" when nothing is). */
  label: string;
  /** The text elements that hold the words (a box with its words typed in by hand can have several). */
  labelIds: string[];
}

export interface GraphEdge {
  /** The id of the arrow element. */
  id: string;
  from: string;
  to: string;
  label: string;
  labelIds: string[];
  /** The arrow has a head at both ends. */
  bothWays: boolean;
}

export interface BoardGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Arrows that do not join two boxes. */
  unconnectedArrows: number;
}

type Shape = Extract<SceneElement, { type: "rectangle" | "diamond" | "ellipse" }>;

const linesOf = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

const area = (element: SceneElement) => element.width * element.height;

/**
 * Reads a board as boxes and arrows, the way an agent talks about it. It follows the same rules as describeDiagram
 * (which the interviewer reads): the words of a box are the texts whose middle is inside it, a text that an arrow is
 * stuck to is a box of its own, and a text close to an arrow is the arrow's words. Nothing is changed.
 */
export function readGraph(elements: readonly SceneElement[]): BoardGraph {
  const live = elements.filter((element) => !element.isDeleted);
  const shapes = live.filter(
    (element): element is Shape =>
      element.type === "rectangle" || element.type === "diamond" || element.type === "ellipse",
  );
  const arrows = live.filter((element): element is LinearElement => element.type === "arrow");
  const texts = live.filter(
    (element): element is TextElement =>
      element.type === "text" && linesOf(element.text).length > 0,
  );

  // each text belongs to the smallest shape round its middle
  const ownerOf = new Map<string, Shape>();
  const insideShape = new Map<string, TextElement[]>();
  const free: TextElement[] = [];
  for (const text of texts) {
    const x = text.x + text.width / 2;
    const y = text.y + text.height / 2;
    let owner: Shape | null = null;
    for (const shape of shapes) {
      const inside =
        x >= shape.x && x <= shape.x + shape.width && y >= shape.y && y <= shape.y + shape.height;
      if (inside && (!owner || area(shape) <= area(owner))) owner = shape;
    }
    if (owner) {
      ownerOf.set(text.id, owner);
      insideShape.set(owner.id, [...(insideShape.get(owner.id) ?? []), text]);
    } else {
      free.push(text);
    }
  }

  const stuckTo = new Set(
    arrows.flatMap((arrow) => [arrow.startBinding?.elementId, arrow.endBinding?.elementId]),
  );
  const textNodes = new Set(free.filter((text) => stuckTo.has(text.id)).map((text) => text.id));

  const nodes: GraphNode[] = [];
  for (const element of live) {
    if (element.type === "sticky") {
      nodes.push({
        id: element.id,
        kind: "note",
        label: linesOf(element.text).join("\n"),
        labelIds: [],
      });
    } else if (element.type === "text" && textNodes.has(element.id)) {
      nodes.push({
        id: element.id,
        kind: "text",
        label: linesOf(element.text).join("\n"),
        labelIds: [],
      });
    } else if (shapes.includes(element as Shape)) {
      const inside = [...(insideShape.get(element.id) ?? [])].sort(
        (a, b) => a.y - b.y || a.x - b.x,
      );
      nodes.push({
        id: element.id,
        kind: element.type === "rectangle" ? "box" : (element.type as "diamond" | "ellipse"),
        label: inside.flatMap((text) => linesOf(text.text)).join("\n"),
        labelIds: inside.map((text) => text.id),
      });
    }
  }
  const nodeIds = new Set(nodes.map((node) => node.id));
  const nodeFor = (elementId: string | undefined) => {
    if (!elementId) return undefined;
    if (nodeIds.has(elementId)) return elementId;
    const owner = ownerOf.get(elementId);
    return owner && nodeIds.has(owner.id) ? owner.id : undefined;
  };

  // words close to an arrow are its label (the nearest arrow wins)
  const wordsOf = new Map<string, TextElement[]>();
  for (const text of free) {
    if (textNodes.has(text.id)) continue;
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
      wordsOf.set(nearest.arrow.id, [...(wordsOf.get(nearest.arrow.id) ?? []), text]);
    }
  }

  const edges: GraphEdge[] = [];
  let unconnectedArrows = 0;
  for (const arrow of arrows) {
    const start = nodeFor(arrow.startBinding?.elementId);
    const end = nodeFor(arrow.endBinding?.elementId);
    if (!start || !end) {
      unconnectedArrows++;
      continue;
    }
    const words = wordsOf.get(arrow.id) ?? [];
    const turned = arrow.startArrowhead !== null && arrow.endArrowhead === null;
    edges.push({
      id: arrow.id,
      from: turned ? end : start,
      to: turned ? start : end,
      label: words.map((text) => linesOf(text.text).join(" ")).join(" / "),
      labelIds: words.map((text) => text.id),
      bothWays: arrow.startArrowhead !== null && arrow.endArrowhead !== null,
    });
  }
  return { nodes, edges, unconnectedArrows };
}
