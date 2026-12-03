// Small pure helpers for the website's loading animation (public/loader.json, played by lottie-web).

/** Where the website serves the animation from. It is a file in the project's public folder. */
export const LOADER_PATH = "/loader.json";

/**
 * The part of the animation's 400 x 400 drawing that is shown (x, y, width, height). The shapes only ever move along
 * a wide, low band in the middle of the drawing; the rest of it is empty, so the loader shows just the band and the
 * shapes come out a good size.
 */
export const LOADER_VIEW_BOX = "0 95 400 145";

export type LoaderSize = "sm" | "md" | "lg";

const WIDTHS: Record<LoaderSize, number> = { sm: 128, md: 224, lg: 320 };

/** How wide (in pixels) the animation is drawn at each size. */
export function loaderPixels(size: LoaderSize): number {
  return WIDTHS[size];
}

/** How tall (in pixels) it is drawn at each size: the shape of the part of the drawing that is shown. */
export function loaderHeight(size: LoaderSize): number {
  const [, , width, height] = LOADER_VIEW_BOX.split(" ").map(Number);
  return Math.round((loaderPixels(size) * height) / width);
}

/** Whether the animation should move: it should not for somebody who asked their device for less motion. */
export function shouldAnimate(prefersReducedMotion: boolean): boolean {
  return !prefersReducedMotion;
}

/** How far into the animation the picture that stands still is taken (0 is the start, 1 the end). */
const STILL_AT = 0.56;

/**
 * The frame to show when the animation stands still: a whole frame inside the animation, taken part of the way in,
 * where a shape is on the screen (the start and the end are empty). A length that makes no sense gives the first frame.
 */
export function stillFrame(totalFrames: number): number {
  if (!Number.isFinite(totalFrames) || totalFrames < 2) return 0;
  return Math.min(totalFrames - 1, Math.max(0, Math.round(totalFrames * STILL_AT)));
}
