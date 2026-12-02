import { updateBoundArrows } from "@/lib/elements/binding";
import { createElement, updateElement } from "@/lib/elements/create";
import { normalizePoints, toAbsolutePoints } from "@/lib/elements/linear";
import type { LinearElement, SceneElement } from "@/lib/elements/types";
import { applyPatches } from "@/lib/scene/patch";
import { ToolError } from "../errors";
import { ARROW_LABEL_FONT_SIZE, bowPoint, bulgeOf, detourAround } from "./arrows";
import { obstaclesFor, placeArrowLabel } from "./labels";
import { edgeKey, type Box, type Spot } from "./layout";
import { labelLines, labelSize } from "./measure";
import { readGraph } from "./read";
import type { EdgeSpec } from "./types";

/** The id of the arrow from one box to another. Box ids never hold ">" or ":", so these never clash with them. */
export const arrowId = (from: string, to: string) => `${from}>${to}`;
/** The id of the words written in a box or along an arrow. */
export const labelId = (id: string) => `${id}:label`;

/** The same id always gives the same number, so the same diagram is always drawn with the same wobble. */
export function seedFor(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return (hash >>> 0) % 2 ** 31;
}

const isBox = (element: SceneElement) =>
  element.type === "rectangle" ||
  element.type === "diamond" ||
  element.type === "ellipse" ||
  element.type === "sticky";

/**
 * New arrows (and the words along them) between boxes that are on `world`, ready to be added to it. An arrow is stuck
 * to its two boxes and ends on their outlines. It runs straight when it can; goes round a box that is in its way; and
 * bows out when another arrow already runs the opposite way between the same two boxes. `bends` gives the route of an
 * arrow that is already worked out (the layout does this for a new diagram). The new elements are returned, the arrows
 * first, then their words; after them come the words of arrows that were already there and had to move, because a new
 * arrow came so close that the board would have read them as its own (see `withConnected`).
 */
export function connectNodes(
  edges: readonly EdgeSpec[],
  world: readonly SceneElement[],
  bends: ReadonlyMap<string, readonly Spot[]> = new Map(),
): SceneElement[] {
  const live = world.filter((element) => !element.isDeleted);
  const byId = new Map(live.map((element) => [element.id, element]));
  const middleOf = (element: SceneElement): Spot => ({
    x: element.x + element.width / 2,
    y: element.y + element.height / 2,
  });

  // arrows that go one way along a pair of boxes, so an arrow the other way knows to bow
  const along = new Set(edges.map((edge) => edgeKey(edge.from, edge.to)));
  for (const element of live) {
    if (element.type === "arrow" && element.startBinding && element.endBinding) {
      along.add(edgeKey(element.startBinding.elementId, element.endBinding.elementId));
    }
  }

  const taken = new Set(world.map((element) => element.id));
  const claim = (wanted: string) => {
    let id = wanted;
    for (let n = 2; taken.has(id); n++) id = `${wanted}~${n}`;
    taken.add(id);
    return id;
  };
  const outward = new Map<string, Spot>();

  const arrows = edges.map((edge) => {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) {
      const missing = from ? edge.to : edge.from;
      throw new ToolError(
        `'${missing}' is not on the board, so the arrow from '${edge.from}' to '${edge.to}' can not be drawn.`,
      );
    }
    const start = middleOf(from);
    const end = middleOf(to);
    const id = claim(arrowId(edge.from, edge.to));
    const key = edgeKey(edge.from, edge.to);
    let route = [...(bends.get(key) ?? [])];
    if (route.length === 0 && along.has(edgeKey(edge.to, edge.from))) {
      const bow = bowPoint(start, end, 1);
      route = [bow];
      outward.set(id, { x: bow.x - (start.x + end.x) / 2, y: bow.y - (start.y + end.y) / 2 });
    } else if (route.length === 0 && !bends.has(key)) {
      const obstacles: Box[] = live
        .filter((element) => isBox(element) && element !== from && element !== to)
        .map(({ x, y, width, height }) => ({ x, y, width, height }));
      route = detourAround(start, end, obstacles);
    }
    return createElement("arrow", {
      id,
      ...normalizePoints([start, ...route, end]),
      startBinding: { elementId: edge.from },
      endBinding: { elementId: edge.to },
      seed: seedFor(id),
    });
  });

  // the ends of the arrows go onto the outlines of their boxes
  const arrowIds = new Set(arrows.map((arrow) => arrow.id));
  const patches = updateBoundArrows([...live, ...arrows], null).filter((patch) =>
    arrowIds.has(patch.id),
  );
  const placed = applyPatches(arrows, patches) as LinearElement[];

  // the words, one arrow after another, each placed clear of the boxes, the other arrows and the words before it
  const words: SceneElement[] = [];
  placed.forEach((arrow, i) => {
    if (!edges[i].label) return;
    const lines = labelLines(edges[i].label);
    const size = labelSize(lines, ARROW_LABEL_FONT_SIZE);
    const corner = placeArrowLabel(
      toAbsolutePoints(arrow),
      size,
      outward.get(arrow.id) ?? null,
      obstaclesFor([...live, ...placed, ...words], arrow.id),
    );
    const id = claim(labelId(arrow.id));
    words.push(
      createElement("text", {
        id,
        ...corner,
        ...size,
        text: lines.join("\n"),
        fontSize: ARROW_LABEL_FONT_SIZE,
        textAlign: "center",
        seed: seedFor(id),
      }),
    );
  });

  // a new arrow can come so close to the words of an arrow that is already there that the board would read them as the
  // new arrow's: those words move to a place that reads back right
  const added = [...placed, ...words];
  const board = [...live, ...added];
  const now = new Map(readGraph(board).edges.map((edge) => [edge.id, edge]));
  const moved: SceneElement[] = [];
  for (const edge of readGraph(live).edges) {
    const first = edge.labelIds[0];
    if (first === undefined || now.get(edge.id)?.label === edge.label) continue;
    const arrow = byId.get(edge.id);
    const word = byId.get(first);
    if (arrow?.type !== "arrow" || word?.type !== "text") continue;
    const points = toAbsolutePoints(arrow);
    const corner = placeArrowLabel(
      points,
      word,
      bulgeOf(points),
      obstaclesFor(board, arrow.id, new Set(edge.labelIds)),
    );
    moved.push(updateElement(word, corner));
  }
  return [...added, ...moved];
}

/** The board with what `connectNodes` made put on it: an element with an id that is already there replaces it. */
export function withConnected(
  board: readonly SceneElement[],
  made: readonly SceneElement[],
): SceneElement[] {
  const replacements = new Map(made.map((element) => [element.id, element]));
  const have = new Set(board.map((element) => element.id));
  return [
    ...board.map((element) => replacements.get(element.id) ?? element),
    ...made.filter((element) => !have.has(element.id)),
  ];
}
