import { getCommonBounds } from "@/lib/elements/bounds";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { PASTEL_COLORS } from "@/lib/style/palette";
import { ARROW_LABEL_FONT_SIZE } from "./arrows";
import { connectNodes, labelId, seedFor } from "./connect";
import { DEFAULT_GAPS, layoutDiagram, type Spot } from "./layout";
import { labelLines, labelSize, shapeSize } from "./measure";
import type { EdgeSpec, NodeSpec } from "./types";

/** Where the first box of a new board goes. */
const START: Spot = { x: 40, y: 40 };
/** The empty space between a board that is there and the boxes that are added below it. */
const BELOW_GAP = 100;
/** Space for the words on an arrow, beyond the words themselves. */
const LABEL_ROOM = 70;

export const FILL = {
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

  // the arrows, stuck to their boxes (the layout has already routed the ones that must go round a box)
  const routes = new Map<string, Spot[]>();
  for (const [key, points] of diagram.bends) {
    routes.set(
      key,
      points.map((point) => ({ x: origin.x + point.x, y: origin.y + point.y })),
    );
  }
  const connected = connectNodes(edges, [...live, ...shapes, ...boxLabels], routes);
  const isArrow = (element: SceneElement) => element.type === "arrow";
  return [
    ...shapes,
    ...connected.filter(isArrow),
    ...boxLabels,
    ...connected.filter((element) => !isArrow(element)),
  ];
}
