import type {
  LinearElement,
  RectangleElement,
  SceneElement,
  TextElement,
} from "@/lib/elements/types";

/** What the boxes of a diagram stand for. It only changes the wording of the messages. */
export type Noun = "table" | "component";

/** Something about the diagram that the person drawing it should know. An error means no code can be made. */
export interface Problem {
  level: "error" | "warning";
  message: string;
  /** The shapes the message is about, so a screen can select them. */
  elementIds: string[];
}

/** A rectangle with words in it: a table or a component. */
export interface Block {
  /** The rectangle's id. */
  id: string;
  element: RectangleElement;
  /** The lines of text inside, top to bottom, without blank lines or spaces round them. */
  lines: string[];
}

/** An arrow from one block to another: it starts on `from` and points at `to`. */
export interface Link {
  arrowId: string;
  from: Block;
  to: Block;
}

export interface DiagramReading {
  /** In the order they were drawn. */
  blocks: Block[];
  links: Link[];
  problems: Problem[];
}

const contains = (outer: SceneElement, x: number, y: number) =>
  x >= outer.x && x <= outer.x + outer.width && y >= outer.y && y <= outer.y + outer.height;

const encloses = (outer: SceneElement, inner: SceneElement) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height;

const linesOf = (text: TextElement) =>
  text.text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

/** How to say what an arrow is stuck to, for the messages. */
const WHAT: Partial<Record<SceneElement["type"], string>> = {
  ellipse: "an ellipse",
  diamond: "a diamond",
  line: "a line",
  arrow: "an arrow",
  pen: "a pen stroke",
};

/**
 * Reads a drawing as boxes and arrows, the way both kinds of diagram need it. A box is a rectangle with
 * words in it: the text elements whose middle is inside it, read from the top. An arrow links two boxes when
 * both of its ends are stuck to them (an arrow stuck to the words inside a box counts as stuck to the box).
 * Everything that can not be used comes back as a problem with a plain message, and the rest is still read.
 */
export function readDiagram(elements: readonly SceneElement[], noun: Noun): DiagramReading {
  const live = elements.filter((element) => !element.isDeleted);
  const rects = live.filter((el): el is RectangleElement => el.type === "rectangle");
  const texts = live.filter((el): el is TextElement => el.type === "text");

  // each text belongs to the smallest rectangle round its middle (the top one when they are the same size)
  const owned = new Map<string, TextElement[]>();
  const ownerOfText = new Map<string, string>();
  for (const text of texts) {
    if (linesOf(text).length === 0) continue;
    const cx = text.x + text.width / 2;
    const cy = text.y + text.height / 2;
    let owner: RectangleElement | null = null;
    for (const rect of rects) {
      if (!contains(rect, cx, cy)) continue;
      if (!owner || rect.width * rect.height <= owner.width * owner.height) owner = rect;
    }
    if (!owner) continue;
    owned.set(owner.id, [...(owned.get(owner.id) ?? []), text]);
    ownerOfText.set(text.id, owner.id);
  }

  const blocks: Block[] = [];
  const blockById = new Map<string, Block>();
  const withoutText: RectangleElement[] = [];
  for (const rect of rects) {
    const inside = [...(owned.get(rect.id) ?? [])].sort((a, b) => a.y - b.y || a.x - b.x);
    const lines = inside.flatMap(linesOf);
    if (lines.length === 0) {
      withoutText.push(rect);
      continue;
    }
    const block: Block = { id: rect.id, element: rect, lines };
    blocks.push(block);
    blockById.set(rect.id, block);
  }

  const blockFor = (elementId: string): Block | undefined =>
    blockById.get(elementId) ?? blockById.get(ownerOfText.get(elementId) ?? "");

  const byId = new Map(live.map((element) => [element.id, element]));
  const arrows = live.filter(
    (el): el is LinearElement => el.type === "arrow" && !!(el.startBinding || el.endBinding),
  );
  const allArrows = live.filter((el): el is LinearElement => el.type === "arrow");

  const problems: Problem[] = [];

  // a rectangle with no words is probably not part of the diagram, unless it is a frame round other boxes
  // or an arrow is stuck to it (the arrow's own message says what is wrong)
  const stuckTo = new Set(
    arrows.flatMap((arrow) => [arrow.startBinding?.elementId, arrow.endBinding?.elementId]),
  );
  const left = withoutText.filter(
    (rect) =>
      !stuckTo.has(rect.id) && !rects.some((other) => other !== rect && encloses(rect, other)),
  );
  if (left.length > 0) {
    problems.push({
      level: "warning",
      message:
        left.length === 1
          ? `A rectangle has no text, so it is not a ${noun}. It is left out.`
          : `${left.length} rectangles have no text, so they are not ${noun}s. They are left out.`,
      elementIds: left.map((rect) => rect.id),
    });
  }

  const links: Link[] = [];
  for (const arrow of allArrows) {
    const start = arrow.startBinding;
    const end = arrow.endBinding;
    if (!start && !end) {
      problems.push({
        level: "error",
        message: `An arrow is not connected to any ${noun}: neither end sticks to one.`,
        elementIds: [arrow.id],
      });
      continue;
    }
    const ends = [
      { binding: start, verb: "start" },
      { binding: end, verb: "end" },
    ];
    let usable = true;
    for (const { binding, verb } of ends) {
      if (!binding) {
        problems.push({
          level: "error",
          message: `An arrow does not ${verb} on a ${noun}. Drag its ${verb} onto a ${noun} so it sticks.`,
          elementIds: [arrow.id],
        });
        usable = false;
      } else if (!blockFor(binding.elementId)) {
        problems.push({
          level: "error",
          message: unusableEnd(
            byId.get(binding.elementId),
            verb === "start" ? "starts" : "ends",
            noun,
          ),
          elementIds: [arrow.id],
        });
        usable = false;
      }
    }
    if (!usable || !start || !end) continue;
    const first = blockFor(start.elementId)!;
    const second = blockFor(end.elementId)!;
    // the head says where the arrow points; with no head, or one at each end, it points from start to end
    const reversed = !!arrow.startArrowhead && !arrow.endArrowhead;
    links.push({
      arrowId: arrow.id,
      from: reversed ? second : first,
      to: reversed ? first : second,
    });
  }

  return { blocks, links, problems };
}

function unusableEnd(target: SceneElement | undefined, verb: string, noun: Noun): string {
  if (!target) {
    return `An arrow ${verb} on something that is not there any more. Connect it to a ${noun} again.`;
  }
  if (target.type === "rectangle") {
    return `An arrow ${verb} on a rectangle that has no text, so it is not a ${noun}. Write the ${noun}'s name inside it.`;
  }
  if (target.type === "text") {
    return `An arrow ${verb} on a text that is not inside a rectangle. Connect it to the rectangle round the ${noun}'s name.`;
  }
  return `An arrow ${verb} on ${WHAT[target.type] ?? "a shape"}, which is not a ${noun}. Connect it to a rectangle with the ${noun}'s name in it.`;
}
