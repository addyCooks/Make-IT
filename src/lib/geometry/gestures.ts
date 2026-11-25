import type { Point } from "./viewport";
import { wheelZoomFactor } from "./zoom";

/** The parts of a browser WheelEvent that we need. Keeping it small makes the maths easy to test. */
export interface WheelInput {
  deltaX: number;
  deltaY: number;
  /** 0 = pixels, 1 = lines, 2 = pages (the browser's WheelEvent.deltaMode). */
  deltaMode: number;
  ctrlKey: boolean;
  metaKey: boolean;
}

export type WheelAction =
  { type: "pan"; dx: number; dy: number } | { type: "zoom"; factor: number };

const PIXELS_PER_LINE = 16;
const DEFAULT_PAGE_SIZE = 800;

function toPixels(delta: number, deltaMode: number, pageSize: number): number {
  if (deltaMode === 1) return delta * PIXELS_PER_LINE;
  if (deltaMode === 2) return delta * pageSize;
  return delta;
}

/** `0 - value` instead of `-value`, so a zero delta stays +0 and never becomes -0. */
function negate(value: number): number {
  return 0 - value;
}

/**
 * Decides what a wheel event means.
 * - Ctrl or Cmd held (this is also how a trackpad pinch arrives): zoom.
 * - Otherwise (mouse wheel or two-finger trackpad scroll): pan.
 *
 * Panning negates the delta: scrolling down means "look further down", so the content moves up.
 * `pageSize` is how many pixels one "page" of a page-based wheel is (usually the canvas height).
 */
export function interpretWheel(input: WheelInput, pageSize = DEFAULT_PAGE_SIZE): WheelAction {
  const dx = toPixels(input.deltaX, input.deltaMode, pageSize);
  const dy = toPixels(input.deltaY, input.deltaMode, pageSize);
  if (input.ctrlKey || input.metaKey) {
    return { type: "zoom", factor: wheelZoomFactor(dy) };
  }
  return { type: "pan", dx: negate(dx), dy: negate(dy) };
}

/** Where the two fingers of a pinch are on screen. */
export interface PointerPair {
  a: Point;
  b: Point;
}

export interface PinchChange {
  /** Multiply the zoom by this. */
  factor: number;
  /** Zoom around this screen point (where the fingers' middle was)... */
  anchor: Point;
  /** ...then move the content by this many screen pixels (how far the middle travelled). */
  pan: { dx: number; dy: number };
}

function distance(pair: PointerPair): number {
  return Math.hypot(pair.b.x - pair.a.x, pair.b.y - pair.a.y);
}

function middle(pair: PointerPair): Point {
  return { x: (pair.a.x + pair.b.x) / 2, y: (pair.a.y + pair.b.y) / 2 };
}

/**
 * Turns a change in the positions of two fingers into a zoom and a pan.
 * Spreading the fingers zooms in, pinching zooms out, and moving both fingers together pans.
 * Returns null when the fingers are on top of each other (there is no distance to compare).
 */
export function pinchChange(previous: PointerPair, next: PointerPair): PinchChange | null {
  const before = distance(previous);
  const after = distance(next);
  if (before === 0 || after === 0) return null;

  const from = middle(previous);
  const to = middle(next);
  return {
    factor: after / before,
    anchor: from,
    pan: { dx: to.x - from.x, dy: to.y - from.y },
  };
}
