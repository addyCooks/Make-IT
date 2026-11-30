import { getCommonBounds } from "@/lib/elements/bounds";
import type { SceneElement } from "@/lib/elements/types";
import { boxCenter, type Box } from "@/lib/geometry/box";
import { distance, rotatePoint } from "@/lib/geometry/points";
import type { Point } from "@/lib/geometry/viewport";

/**
 * The box with the handles on it. One element gets its own box and angle, so the handles turn with
 * it. Several elements get the upright box around all of them (they are turned one by one instead).
 */
export interface Frame {
  box: Box;
  angle: number;
}

export type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
export type HandleName = ResizeHandle | "rotate";

export interface Handle {
  name: HandleName;
  /** Where the handle is, in scene coordinates. */
  position: Point;
}

export interface HandleLayout {
  /** How far the handles sit outside the box, so they do not cover the shape's own outline. */
  pad: number;
  /** How far the rotation handle sits above the (padded) top edge. */
  rotateOffset: number;
  /** "corners" leaves out the four side handles. */
  kinds: "all" | "corners";
}

/** The frame for a selection, or null when nothing is selected. */
export function getSelectionFrame(elements: readonly SceneElement[]): Frame | null {
  if (elements.length === 0) return null;
  if (elements.length === 1) {
    const [element] = elements;
    return {
      box: { x: element.x, y: element.y, width: element.width, height: element.height },
      angle: element.angle,
    };
  }
  const box = getCommonBounds(elements);
  return box ? { box, angle: 0 } : null;
}

/** Text is resized from its corners only (it keeps its proportions); everything else from all sides. */
export function handleKindsFor(elements: readonly SceneElement[]): "all" | "corners" {
  return elements.length === 1 && elements[0].type === "text" ? "corners" : "all";
}

/** The box grown by `pad` on every side. */
export function paddedBox(box: Box, pad: number): Box {
  return {
    x: box.x - pad,
    y: box.y - pad,
    width: box.width + 2 * pad,
    height: box.height + 2 * pad,
  };
}

/** Which way each resize handle pulls: -1 = the left/top edge, +1 = the right/bottom edge. */
export const HANDLE_DIRECTIONS: Record<ResizeHandle, { x: -1 | 0 | 1; y: -1 | 0 | 1 }> = {
  nw: { x: -1, y: -1 },
  n: { x: 0, y: -1 },
  ne: { x: 1, y: -1 },
  e: { x: 1, y: 0 },
  se: { x: 1, y: 1 },
  s: { x: 0, y: 1 },
  sw: { x: -1, y: 1 },
  w: { x: -1, y: 0 },
};

const CORNERS: ResizeHandle[] = ["nw", "ne", "se", "sw"];
const ALL_AROUND: ResizeHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** The handles of a frame, with the rotation handle last. */
export function getHandles(frame: Frame, layout: HandleLayout): Handle[] {
  const padded = paddedBox(frame.box, layout.pad);
  const center = boxCenter(frame.box);
  const names = layout.kinds === "corners" ? CORNERS : ALL_AROUND;

  const handles: Handle[] = names.map((name) => {
    const direction = HANDLE_DIRECTIONS[name];
    const local = {
      x: padded.x + ((direction.x + 1) / 2) * padded.width,
      y: padded.y + ((direction.y + 1) / 2) * padded.height,
    };
    return { name, position: rotatePoint(local, center, frame.angle) };
  });

  const rotateLocal = { x: center.x, y: padded.y - layout.rotateOffset };
  handles.push({ name: "rotate", position: rotatePoint(rotateLocal, center, frame.angle) });
  return handles;
}

/** The handle under `point` (within `radius`), or null. If two are in reach, the nearer one wins. */
export function hitHandle(
  frame: Frame,
  point: Point,
  layout: HandleLayout & { radius: number },
): HandleName | null {
  let best: { name: HandleName; distance: number } | null = null;
  for (const handle of getHandles(frame, layout)) {
    const d = distance(handle.position, point);
    if (d <= layout.radius && (best === null || d < best.distance)) {
      best = { name: handle.name, distance: d };
    }
  }
  return best?.name ?? null;
}

/** How far the handles sit outside the box, in screen pixels. */
export const FRAME_PAD_PX = 8;
/** How far the rotation handle sits above the frame, in screen pixels. */
export const ROTATE_OFFSET_PX = 22;
/** How close (in screen pixels) a click must be to a handle to take hold of it. */
export const HANDLE_HIT_RADIUS_PX = 6;

/** The handle layout for a zoom level: sizes are fixed in screen pixels, so in scene units they shrink as you zoom in. */
export function handleLayout(zoom: number, kinds: "all" | "corners"): HandleLayout {
  return { pad: FRAME_PAD_PX / zoom, rotateOffset: ROTATE_OFFSET_PX / zoom, kinds };
}

/** The same for a finger, which is much less exact than a mouse pointer. */
export const TOUCH_HANDLE_HIT_RADIUS_PX = 20;

/** How close a click must be to a handle, in scene units (`reachPx` is the reach on screen; a finger needs more). */
export function handleHitRadius(zoom: number, reachPx: number = HANDLE_HIT_RADIUS_PX): number {
  return reachPx / zoom;
}

const CURSOR_BY_QUARTER = ["ew-resize", "nwse-resize", "ns-resize", "nesw-resize"] as const;

/**
 * The mouse cursor to show over a handle: a two-headed arrow along the way the handle pulls, turned
 * with the frame (rounded to the nearest of the four arrows the browser has), or a hand for rotating.
 */
export function resizeCursor(handle: HandleName, frameAngle: number): string {
  if (handle === "rotate") return "grab";
  const direction = HANDLE_DIRECTIONS[handle];
  const turned = Math.atan2(direction.y, direction.x) + frameAngle;
  const step = Math.round(turned / (Math.PI / 4));
  return CURSOR_BY_QUARTER[((step % 4) + 4) % 4];
}
