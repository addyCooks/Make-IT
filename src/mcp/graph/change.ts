import { updateBoundArrows } from "@/lib/elements/binding";
import { createElement, updateElement } from "@/lib/elements/create";
import { toAbsolutePoints } from "@/lib/elements/linear";
import type { SceneElement, StickyElement, TextElement } from "@/lib/elements/types";
import { applyPatches } from "@/lib/scene/patch";
import { ToolError } from "../errors";
import { middleOfPath } from "./arrows";
import { obstaclesFor, placeArrowLabel } from "./labels";
import { FILL } from "./build";
import { labelId, seedFor } from "./connect";
import type { Box, Spot } from "./layout";
import { charsThatFit, labelLines, labelSize, shapeSize } from "./measure";
import type { BoardGraph } from "./read";
import type { NodeKind } from "./types";

export interface NodeChange {
  label?: string;
  kind?: NodeKind;
}

export interface NodeChangeResult {
  elements: SceneElement[];
  /** What was really different (empty when the change asked for what was already there). */
  changed: ("words" | "kind")[];
  /** There was no room for the words without running into another box, so the box kept its size. */
  cramped: boolean;
}

/** The empty space kept between a box that grows and the boxes round it. */
const BREATHING = 16;

/** Which way an arrow bows (from the straight line between its ends to its bend), or null for a straight arrow. */
function bulge(points: readonly Spot[]): Spot | null {
  if (points.length < 3) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const via = points.length === 3 ? points[1] : middleOfPath(points).at;
  const out = { x: via.x - (first.x + last.x) / 2, y: via.y - (first.y + last.y) / 2 };
  return Math.hypot(out.x, out.y) < 1 ? null : out;
}

const isBoxLike = (element: SceneElement) =>
  !element.isDeleted &&
  (element.type === "rectangle" ||
    element.type === "diamond" ||
    element.type === "ellipse" ||
    element.type === "sticky");

/** How many letters fit across a shape of this width (a diamond and an ellipse have less room for words). */
function lettersAcross(kind: NodeKind, width: number): number {
  if (kind === "diamond") return charsThatFit((width - 40) / 2 + 44);
  if (kind === "ellipse") return charsThatFit((width - 40) / 1.35 + 44);
  return charsThatFit(width);
}

/**
 * The words and the size for a shape that is changing: the widest the words can be (and so the fewest lines) without
 * the grown shape coming within BREATHING of another box. A shape grows round its middle and never shrinks, unless it
 * turns from a note into a shape or back. When even the old size is too tight, it keeps the old size and `cramped` is set.
 */
function fit(
  words: string,
  kind: NodeKind,
  old: SceneElement,
  keep: boolean,
  others: readonly Box[],
) {
  const middle = { x: old.x + old.width / 2, y: old.y + old.height / 2 };
  const sizeFor = (lines: string[]) => {
    const need = shapeSize(kind, lines);
    return {
      width: keep ? Math.max(old.width, need.width) : need.width,
      height: keep ? Math.max(old.height, need.height) : need.height,
    };
  };
  const clear = ({ width, height }: { width: number; height: number }) =>
    others.every(
      (box) =>
        middle.x - width / 2 - BREATHING >= box.x + box.width ||
        middle.x + width / 2 + BREATHING <= box.x ||
        middle.y - height / 2 - BREATHING >= box.y + box.height ||
        middle.y + height / 2 + BREATHING <= box.y,
    );

  const natural = labelLines(words);
  const tries = [natural];
  if (kind !== "note") {
    for (let w = shapeSize(kind, natural).width - 20; w > old.width; w -= 20) {
      tries.push(labelLines(words, lettersAcross(kind, w)));
    }
    tries.push(labelLines(words, lettersAcross(kind, old.width)));
  }
  for (const lines of tries) {
    const size = sizeFor(lines);
    if (clear(size)) return { lines, ...size, cramped: false };
  }
  return {
    lines: tries[tries.length - 1],
    width: old.width,
    height: old.height,
    cramped: kind !== "note",
  };
}

/**
 * The board with one box changed: other words, another kind (box, diamond, ellipse or sticky note), or both. The box
 * keeps its id and its middle, so its arrows stay stuck to it and follow its new outline, and the words along those
 * arrows move with them. A box grows when the new words need more room (and there is room), but never shrinks, since
 * it may have been sized by hand. Nothing else changes. Null when there is no such box.
 */
export function changeNode(
  elements: readonly SceneElement[],
  graph: BoardGraph,
  id: string,
  change: NodeChange,
): NodeChangeResult | null {
  const node = graph.nodes.find((candidate) => candidate.id === id);
  if (!node) return null;
  const old = elements.find((element) => element.id === id)!;
  const kind = change.kind ?? node.kind;
  if (node.kind === "text" && kind !== "text") {
    throw new ToolError(
      `'${id}' is plain text with an arrow stuck to it, so its kind can not be changed. Remove it and add a node instead.`,
    );
  }
  const words = (change.label ?? node.label).trim();
  const changed: ("words" | "kind")[] = [];
  if (
    change.label !== undefined &&
    labelLines(words).join("\n") !== labelLines(node.label).join("\n")
  ) {
    changed.push("words");
  }
  if (kind !== node.kind) changed.push("kind");
  if (changed.length === 0) return { elements: [...elements], changed, cramped: false };

  const centre = { x: old.x + old.width / 2, y: old.y + old.height / 2 };
  const around = (size: { width: number; height: number }) => ({
    x: centre.x - size.width / 2,
    y: centre.y - size.height / 2,
    ...size,
  });
  let next: SceneElement[];
  let cramped = false;

  if (node.kind === "text") {
    const text = old as TextElement;
    const lines = labelLines(words);
    next = elements.map((element) =>
      element.id === id
        ? updateElement(text, {
            text: lines.join("\n"),
            ...around(labelSize(lines, text.fontSize)),
          })
        : element,
    );
  } else {
    const from = node.kind as NodeKind;
    const to = kind as NodeKind;
    const others = elements
      .filter((element) => element.id !== id && isBoxLike(element))
      .map(({ x, y, width, height }) => ({ x, y, width, height }));
    const fitted = fit(words, to, old, (to === "note") === (from === "note"), others);
    cramped = fitted.cramped;
    const place = around(fitted);

    let shape: SceneElement;
    if (to === "note") {
      shape =
        from === "note"
          ? updateElement(old as StickyElement, { text: words, ...place })
          : createElement("sticky", {
              id,
              ...place,
              seed: old.seed,
              groupIds: old.groupIds,
              text: words,
            });
    } else if (from === "note") {
      shape = createElement(to === "box" ? "rectangle" : to, {
        id,
        ...place,
        seed: old.seed,
        groupIds: old.groupIds,
        backgroundColor: FILL[to],
      });
    } else {
      const filledByKind = old.backgroundColor === FILL[from as keyof typeof FILL];
      shape = {
        ...old,
        type: to === "box" ? "rectangle" : to,
        ...place,
        backgroundColor: filledByKind ? FILL[to as keyof typeof FILL] : old.backgroundColor,
        version: old.version + 1,
      } as SceneElement;
    }

    // the words written in a shape: the first text is kept (the rest removed); a note holds its own words
    const [firstId, ...otherIds] = node.labelIds;
    const gone = new Set(to === "note" ? node.labelIds : otherIds);
    const first = firstId
      ? (elements.find((element) => element.id === firstId) as TextElement)
      : undefined;
    const written = {
      text: fitted.lines.join("\n"),
      textAlign: "center" as const,
      ...around(labelSize(fitted.lines, first?.fontSize)),
    };
    next = elements
      .filter((element) => !gone.has(element.id))
      .map((element) => {
        if (element.id === id) return shape;
        if (element.id === firstId && to !== "note") return updateElement(first!, written);
        return element;
      });
    if (to !== "note" && !first) {
      const taken = new Set(elements.map((element) => element.id));
      let wordsId = labelId(id);
      for (let n = 2; taken.has(wordsId); n++) wordsId = `${labelId(id)}~${n}`;
      next.push(createElement("text", { id: wordsId, ...written, seed: seedFor(wordsId) }));
    }
  }

  // the arrows follow the new outline, and the words along them follow the arrows
  let moved = applyPatches(next, updateBoundArrows(next, new Set([id]))) as SceneElement[];
  for (const edge of graph.edges) {
    if ((edge.from !== id && edge.to !== id) || edge.labelIds.length === 0) continue;
    const arrow = moved.find((element) => element.id === edge.id);
    const before = next.find((element) => element.id === edge.id);
    const word = moved.find((element) => element.id === edge.labelIds[0]);
    if (!arrow || arrow.type !== "arrow" || arrow === before || !word) continue;
    const points = toAbsolutePoints(arrow);
    const corner = placeArrowLabel(
      points,
      word,
      bulge(points),
      obstaclesFor(moved, arrow.id, new Set(edge.labelIds)),
    );
    moved = applyPatches(moved, [{ id: word.id, changes: corner }]) as SceneElement[];
  }
  return { elements: moved, changed, cramped };
}
