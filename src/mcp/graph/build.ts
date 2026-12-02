import { updateBoundArrows } from "@/lib/elements/binding";
import { getCommonBounds } from "@/lib/elements/bounds";
import { createElement } from "@/lib/elements/create";
import { normalizePoints, toAbsolutePoints } from "@/lib/elements/linear";
import type { LinearElement, SceneElement } from "@/lib/elements/types";
import { applyPatches } from "@/lib/scene/patch";
import { PASTEL_COLORS } from "@/lib/style/palette";
import { ToolError } from "../errors";
import { ARROW_LABEL_FONT_SIZE, arrowLabelCorner, bowPoint } from "./arrows";
import { DEFAULT_GAPS, edgeKey, layoutDiagram, type Spot } from "./layout";
import { labelLines, labelSize, shapeSize } from "./measure";
import type { EdgeSpec, NodeSpec } from "./types";

/** Where the first box of a new board goes. */
const START: Spot = { x: 40, y: 40 };
/** The empty space between a board that is there and the boxes that are added below it. */
const BELOW_GAP = 100;
/** Space for the words on an arrow, beyond the words themselves. */
const LABEL_ROOM = 70;

/** The id of the arrow from one box to another. Box ids never hold ">" or ":", so these never clash with them. */
export const arrowId = (from: string, to: string) => `${from}>${to}`;
/** The id of the words written in a box or along an arrow. */
export const labelId = (id: string) => `${id}:label`;

/** The same id always gives the same number, so the same diagram is always drawn with the same wobble. */
function seedFor(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return (hash >>> 0) % 2 ** 31;
}

const FILL = {
  box: PASTEL_COLORS.blue,
  diamond: PASTEL_COLORS.orange,
  ellipse: PASTEL_COLORS.green,
} as const;

/**
 * The elements for some boxes and arrows, ready to put on a board: a shape and a text for each box (a sticky note
 * holds its own words), an arrow for each connection stuck to its two boxes, and the words along the arrows. The boxes
 * are laid out in layers from left to right with room for the arrows. When `existing` is given (a board that is
 * already there) the new boxes go below it, and an arrow may join a new box to an old one. Only the new elements are
 * returned. The input is expected to have been checked already (see checks.ts).
 */
export function buildDiagram(
  nodes: readonly NodeSpec[],
  edges: readonly EdgeSpec[],
  existing: readonly SceneElement[] = [],
): SceneElement[] {
  const live = existing.filter((element) => !element.isDeleted);
  const lines = new Map(nodes.map((node) => [node.id, labelLines(node.label)]));
  const sizes = new Map(nodes.map((node) => [node.id, shapeSize(node.kind, lines.get(node.id)!)]));

  // boxes that have words on their arrows need more room between the layers
  const edgeWords = edges.map((edge) => (edge.label ? labelLines(edge.label) : []));
  const widest = Math.max(
    0,
    ...edgeWords.map((words) => labelSize(words, ARROW_LABEL_FONT_SIZE).width),
  );
  const layer =
    widest === 0 ? DEFAULT_GAPS.layer : Math.max(DEFAULT_GAPS.layer, widest + LABEL_ROOM);

  const diagram = layoutDiagram(
    nodes.map((node) => ({ id: node.id, ...sizes.get(node.id)! })),
    edges,
    { layer },
  );
  const bounds = getCommonBounds(live);
  const origin = bounds ? { x: bounds.x, y: bounds.y + bounds.height + BELOW_GAP } : START;

  // the boxes, and where the middle of each one is (boxes that are already there too, for arrows to them)
  const middles = new Map<string, Spot>();
  for (const element of live) {
    middles.set(element.id, {
      x: element.x + element.width / 2,
      y: element.y + element.height / 2,
    });
  }
  const shapes = nodes.map((node) => {
    const corner = diagram.nodes.get(node.id)!;
    const size = sizes.get(node.id)!;
    const props = {
      id: node.id,
      x: origin.x + corner.x,
      y: origin.y + corner.y,
      ...size,
      seed: seedFor(node.id),
    };
    middles.set(node.id, { x: props.x + size.width / 2, y: props.y + size.height / 2 });
    if (node.kind === "note") return createElement("sticky", { ...props, text: node.label.trim() });
    const fill = { backgroundColor: FILL[node.kind] };
    if (node.kind === "box") return createElement("rectangle", { ...props, ...fill });
    return createElement(node.kind, { ...props, ...fill });
  });
  const boxLabels = nodes.flatMap((node) => {
    if (node.kind === "note") return [];
    const text = lines.get(node.id)!;
    const size = labelSize(text);
    const middle = middles.get(node.id)!;
    return [
      createElement("text", {
        id: labelId(node.id),
        x: middle.x - size.width / 2,
        y: middle.y - size.height / 2,
        ...size,
        text: text.join("\n"),
        textAlign: "center",
        seed: seedFor(labelId(node.id)),
      }),
    ];
  });

  // the arrows: straight, bent round a box that is in the way, or bowed when two go opposite ways
  const wanted = new Set(edges.map((edge) => edgeKey(edge.from, edge.to)));
  const outward = new Map<string, Spot>();
  const arrows = edges.map((edge) => {
    const start = middles.get(edge.from);
    const end = middles.get(edge.to);
    if (!start || !end) {
      throw new ToolError(
        `The arrow from '${edge.from}' to '${edge.to}' points at a box that does not exist.`,
      );
    }
    const id = arrowId(edge.from, edge.to);
    let bends = (diagram.bends.get(edgeKey(edge.from, edge.to)) ?? []).map((point) => ({
      x: origin.x + point.x,
      y: origin.y + point.y,
    }));
    if (bends.length === 0 && wanted.has(edgeKey(edge.to, edge.from))) {
      const bow = bowPoint(start, end, 1);
      bends = [bow];
      outward.set(id, { x: bow.x - (start.x + end.x) / 2, y: bow.y - (start.y + end.y) / 2 });
    }
    return createElement("arrow", {
      id,
      ...normalizePoints([start, ...bends, end]),
      startBinding: { elementId: edge.from },
      endBinding: { elementId: edge.to },
      seed: seedFor(id),
    });
  });

  // the ends of the arrows go onto the outlines of their boxes
  const arrowIds = new Set(arrows.map((arrow) => arrow.id));
  const patches = updateBoundArrows([...live, ...shapes, ...boxLabels, ...arrows], null).filter(
    (patch) => arrowIds.has(patch.id),
  );
  const placed = applyPatches(arrows, patches) as LinearElement[];

  const arrowLabels = placed.flatMap((arrow, i) => {
    if (!edges[i].label) return [];
    const words = edgeWords[i];
    const size = labelSize(words, ARROW_LABEL_FONT_SIZE);
    const corner = arrowLabelCorner(toAbsolutePoints(arrow), size, outward.get(arrow.id) ?? null);
    return [
      createElement("text", {
        id: labelId(arrow.id),
        ...corner,
        ...size,
        text: words.join("\n"),
        fontSize: ARROW_LABEL_FONT_SIZE,
        textAlign: "center",
        seed: seedFor(labelId(arrow.id)),
      }),
    ];
  });

  return [...shapes, ...placed, ...boxLabels, ...arrowLabels];
}
