import { boxCenter, diamondCorners, rectCorners, type Box } from "@/lib/geometry/box";
import { distance, pointInPolygon, rotatePoint } from "@/lib/geometry/points";
import type { Point } from "@/lib/geometry/viewport";
import type { ElementChanges } from "./create";
import type { ElementPatch } from "@/lib/scene/patch";
import { candidatesNearPoint } from "@/lib/spatial/sceneIndex";
import { hitTestElement } from "./hitTest";
import { normalizePoints, toAbsolutePoints } from "./linear";
import type { Binding, LinearElement, SceneElement } from "./types";

/**
 * How far an arrow stops short of the outline it points at, in scene units. The arrowhead then does
 * not sit on top of the shape's own (wobbly) line.
 */
export const BIND_GAP = 4;

/** Two points closer than this count as the same point. */
const SAME_POINT = 1e-6;

/** Arrows can stick to shapes, text and sticky notes, not to lines, other arrows or pen strokes. */
export function isBindable(element: SceneElement): boolean {
  if (element.isDeleted) return false;
  return (
    element.type === "rectangle" ||
    element.type === "diamond" ||
    element.type === "ellipse" ||
    element.type === "text" ||
    element.type === "sticky"
  );
}

/**
 * The shape an arrow end at `point` would stick to: the topmost one the point is inside (whether
 * or not it has a fill) or within `tolerance` of its outline. `exclude` lists ids to skip.
 */
export function findBindTarget(
  elements: readonly SceneElement[],
  point: Point,
  tolerance: number,
  exclude: readonly string[] = [],
): SceneElement | null {
  const candidates = candidatesNearPoint(elements, point, tolerance);
  for (let i = candidates.length - 1; i >= 0; i--) {
    const element = candidates[i];
    if (!isBindable(element) || exclude.includes(element.id)) continue;
    // an unfilled shape is only hit on its outline, so test a filled copy to count the inside too
    const solid =
      element.backgroundColor === "transparent"
        ? { ...element, backgroundColor: "#000000" }
        : element;
    if (hitTestElement(solid, point, tolerance)) return element;
  }
  return null;
}

/** Where the segment from `from` to `center` first meets the outline of a shape, in its own space. */
function entryInLocalSpace(
  element: SceneElement,
  box: Box,
  center: Point,
  from: Point,
): Point | null {
  if (element.type === "ellipse") {
    const a = box.width / 2;
    const b = box.height / 2;
    if (a === 0 || b === 0) return null;
    const dx = (from.x - center.x) / a;
    const dy = (from.y - center.y) / b;
    const k = Math.hypot(dx, dy);
    if (k <= 1) return null; // inside the ellipse (or at its centre): nothing to meet
    return { x: center.x + (from.x - center.x) / k, y: center.y + (from.y - center.y) / k };
  }

  const corners = element.type === "diamond" ? diamondCorners(box) : rectCorners(box);
  if (pointInPolygon(from, corners)) return null;

  const rx = center.x - from.x;
  const ry = center.y - from.y;
  let best: { t: number; point: Point } | null = null;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % corners.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const denominator = rx * ey - ry * ex;
    if (Math.abs(denominator) < 1e-12) continue; // parallel to this edge
    const t = ((a.x - from.x) * ey - (a.y - from.y) * ex) / denominator; // along from -> centre
    const u = ((a.x - from.x) * ry - (a.y - from.y) * rx) / denominator; // along the edge
    if (t < 0 || t > 1 || u < 0 || u > 1) continue;
    if (best === null || t < best.t) best = { t, point: { x: a.x + u * ex, y: a.y + u * ey } };
  }
  return best?.point ?? null;
}

/**
 * Where an arrow coming from `from` meets a shape: the first point of the shape's outline on the
 * line from `from` towards the shape's centre, stopping `gap` short of it. Null when `from` is
 * inside the shape (there is nothing to meet). Rounded corners are treated as sharp.
 */
export function outlineEntry(target: SceneElement, from: Point, gap: number): Point | null {
  const box = { x: target.x, y: target.y, width: target.width, height: target.height };
  const center = boxCenter(box);
  const localFrom = rotatePoint(from, center, -target.angle);
  const local = entryInLocalSpace(target, box, center, localFrom);
  if (!local) return null;

  const entry = rotatePoint(local, center, target.angle);
  const away = distance(entry, from);
  if (away === 0) return entry;
  const back = Math.min(gap, away) / away;
  return { x: entry.x + (from.x - entry.x) * back, y: entry.y + (from.y - entry.y) * back };
}

/** The points of a line or arrow in scene positions, with its own rotation applied. */
function sceneAbsolutePoints(element: LinearElement): Point[] {
  const center = boxCenter(element);
  return toAbsolutePoints(element).map((p) => rotatePoint(p, center, element.angle));
}

interface Resolved {
  target: SceneElement | null;
  /** The binding points at a shape that no longer exists. */
  dropped: boolean;
}

function resolveBinding(binding: Binding | null, byId: Map<string, SceneElement>): Resolved {
  if (!binding) return { target: null, dropped: false };
  const target = byId.get(binding.elementId);
  return target && isBindable(target)
    ? { target, dropped: false }
    : { target: null, dropped: true };
}

/**
 * What has to change on an arrow so that its bound ends meet their shapes. Each bound end goes to
 * the outline on the line towards the shape's centre, coming from the other end of the arrow (or
 * from the other shape's centre, when both ends are bound). Null when nothing changes.
 */
function boundArrowChanges(
  arrow: LinearElement,
  byId: Map<string, SceneElement>,
  gap: number,
): ElementChanges<LinearElement> | null {
  const start = resolveBinding(arrow.startBinding, byId);
  const end = resolveBinding(arrow.endBinding, byId);
  const points = sceneAbsolutePoints(arrow);
  if (points.length < 2) return null;

  const last = points.length - 1;
  const next = points.slice();
  if (start.target) {
    const from = end.target ? boxCenter(end.target) : points[1];
    next[0] = outlineEntry(start.target, from, gap) ?? points[0];
  }
  if (end.target) {
    const from = start.target ? boxCenter(start.target) : points[last - 1];
    next[last] = outlineEntry(end.target, from, gap) ?? points[last];
  }

  const moved = arrow.angle !== 0 || next.some((p, i) => distance(p, points[i]) > SAME_POINT);
  const changes: ElementChanges<LinearElement> = {};
  if (moved) Object.assign(changes, normalizePoints(next), { angle: 0 });
  if (start.dropped) changes.startBinding = null;
  if (end.dropped) changes.endBinding = null;
  return Object.keys(changes).length > 0 ? changes : null;
}

/**
 * Moves the bound ends of arrows so they follow their shapes. Only arrows attached to one of the
 * `changedIds` are looked at (all bound arrows when it is null). An end whose shape is gone is let
 * go and stays where it is.
 */
export function updateBoundArrows(
  elements: readonly SceneElement[],
  changedIds: ReadonlySet<string> | null,
  gap: number = BIND_GAP,
): ElementPatch[] {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const patches: ElementPatch[] = [];
  for (const element of elements) {
    if (element.isDeleted || element.type !== "arrow") continue;
    const { startBinding, endBinding } = element;
    if (!startBinding && !endBinding) continue;
    const attached = [startBinding, endBinding].some(
      (b) => b && (!changedIds || changedIds.has(b.elementId)),
    );
    if (!attached) continue;
    const changes = boundArrowChanges(element, byId, gap);
    if (changes) patches.push({ id: element.id, changes });
  }
  return patches;
}

/**
 * When a new arrow is let go: sticks each end to the shape it is on (if any), and moves the ends
 * onto the shapes' outlines. Both ends on the same shape stick to nothing. Only arrows connect shapes.
 */
export function bindArrowEnds(
  elements: readonly SceneElement[],
  arrowId: string,
  tolerance: number,
  gap: number = BIND_GAP,
): ElementPatch[] {
  const arrow = elements.find((element) => element.id === arrowId);
  if (!arrow || arrow.isDeleted || arrow.type !== "arrow") return [];
  const points = sceneAbsolutePoints(arrow);
  if (points.length < 2) return [];

  let startTarget = findBindTarget(elements, points[0], tolerance);
  let endTarget = findBindTarget(elements, points[points.length - 1], tolerance);
  if (startTarget && endTarget && startTarget.id === endTarget.id) {
    startTarget = null;
    endTarget = null;
  }
  const startBinding = startTarget ? { elementId: startTarget.id } : null;
  const endBinding = endTarget ? { elementId: endTarget.id } : null;
  if (!startBinding && !endBinding && !arrow.startBinding && !arrow.endBinding) return [];

  const candidate: LinearElement = { ...arrow, startBinding, endBinding };
  const byId = new Map(elements.map((element) => [element.id, element]));
  byId.set(candidate.id, candidate);
  const changes = boundArrowChanges(candidate, byId, gap) ?? {};
  return [{ id: arrow.id, changes: { ...changes, startBinding, endBinding } }];
}

/**
 * An arrow that is moved, resized or turned lets go of the shapes that are not moving with it
 * (otherwise it would jump back to them). Shapes that move along with the arrow stay attached.
 */
export function detachArrows(
  elements: readonly SceneElement[],
  movingIds: ReadonlySet<string>,
): ElementPatch[] {
  const patches: ElementPatch[] = [];
  for (const element of elements) {
    if (element.isDeleted || element.type !== "arrow" || !movingIds.has(element.id)) continue;
    const changes: ElementChanges<LinearElement> = {};
    if (element.startBinding && !movingIds.has(element.startBinding.elementId)) {
      changes.startBinding = null;
    }
    if (element.endBinding && !movingIds.has(element.endBinding.elementId)) {
      changes.endBinding = null;
    }
    if (Object.keys(changes).length > 0) patches.push({ id: element.id, changes });
  }
  return patches;
}
