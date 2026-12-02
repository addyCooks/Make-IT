import { toAbsolutePoints } from "@/lib/elements/linear";
import type { SceneElement } from "@/lib/elements/types";
import { distanceToSegment } from "@/lib/geometry/points";
import { arrowLabelCorner } from "./arrows";
import { segmentTouchesBox, type Box, type Spot } from "./layout";

/** What the words of an arrow must keep clear of. */
export interface Obstacles {
  /** Shapes and sticky notes. */
  boxes: Box[];
  /** Other words on the board. */
  words: Box[];
  /** The other arrows, as the points of each one. */
  paths: Spot[][];
}

/** The gap kept between the words of an arrow and anything else. */
const AIR = 3;
/** How far from its own arrow the middle of the words may be (what a reader of the board looks for). */
const OWN_REACH = 38;
/** The middle of the words must be this much nearer to their own arrow than to any other. */
const NEARER_BY = 4;

/** Where to try the words, one after the other: how far along the arrow, on which side, and how far out. */
const TRIES: [number, boolean, number][] = [];
for (const spread of [1, 1.5]) {
  for (const along of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88]) {
    for (const flip of [false, true]) TRIES.push([along, flip, spread]);
  }
}

const isBoxLike = (element: SceneElement) =>
  element.type === "rectangle" ||
  element.type === "diamond" ||
  element.type === "ellipse" ||
  element.type === "sticky";

const boxOf = ({ x, y, width, height }: SceneElement): Box => ({ x, y, width, height });

/**
 * What the words of the arrow `ownArrowId` must keep clear of on this board: every box, every other text (except the
 * ones in `ownWords`, the arrow's own) and every other arrow.
 */
export function obstaclesFor(
  elements: readonly SceneElement[],
  ownArrowId: string,
  ownWords: ReadonlySet<string> = new Set(),
): Obstacles {
  const live = elements.filter((element) => !element.isDeleted);
  return {
    boxes: live.filter(isBoxLike).map(boxOf),
    words: live
      .filter((element) => element.type === "text" && !ownWords.has(element.id))
      .map(boxOf),
    paths: live
      .filter((element) => element.type === "arrow" && element.id !== ownArrowId)
      .map((element) => toAbsolutePoints(element as Extract<SceneElement, { type: "arrow" }>)),
  };
}

const apart = (a: Box, b: Box, air: number) =>
  a.x + a.width + air <= b.x ||
  b.x + b.width + air <= a.x ||
  a.y + a.height + air <= b.y ||
  b.y + b.height + air <= a.y;

function distanceToPath(point: Spot, path: readonly Spot[]): number {
  let best = Infinity;
  for (let i = 0; i + 1 < path.length; i++) {
    best = Math.min(best, distanceToSegment(point, path[i], path[i + 1]));
  }
  return best;
}

const touchesPath = (path: readonly Spot[], words: Box, air: number) =>
  path.some((to, i) => i > 0 && segmentTouchesBox(path[i - 1], to, words, air));

/**
 * The top-left corner for the words of an arrow. It tries the middle of the arrow first, then other places along it,
 * the other side, and a little further out. What matters most is that the board reads back the right words for each
 * arrow, so the words must be close to their own arrow and nearer to it than to any other, and must not sit on a box.
 * Among the places that are, it takes the first where the words are also clear of other words, of other arrows, and of
 * their own arrow; when none is, it gives up the wish to be clear of other arrows first, then of its own, then of other
 * words. When nowhere reads back right it uses the first place anyway.
 */
export function placeArrowLabel(
  points: readonly Spot[],
  size: { width: number; height: number },
  outward: Spot | null,
  obstacles: Obstacles,
): Spot {
  const candidates = TRIES.map(([along, flip, spread]) => {
    const corner = arrowLabelCorner(points, size, outward, along, flip, spread);
    const words: Box = { ...corner, ...size };
    const middle = { x: corner.x + size.width / 2, y: corner.y + size.height / 2 };
    const own = distanceToPath(middle, points);
    return {
      corner,
      reads:
        own <= OWN_REACH &&
        obstacles.boxes.every((box) => apart(words, box, AIR)) &&
        obstacles.paths.every((path) => distanceToPath(middle, path) >= own + NEARER_BY),
      clearOfWords: obstacles.words.every((other) => apart(words, other, AIR)),
      clearOfOthers: !obstacles.paths.some((path) => touchesPath(path, words, AIR)),
      clearOfOwn: !touchesPath(points, words, 1),
    };
  });
  const best =
    candidates.find((c) => c.reads && c.clearOfWords && c.clearOfOthers && c.clearOfOwn) ??
    candidates.find((c) => c.reads && c.clearOfWords && c.clearOfOwn) ??
    candidates.find((c) => c.reads && c.clearOfWords) ??
    candidates.find((c) => c.reads);
  return best?.corner ?? arrowLabelCorner(points, size, outward);
}
