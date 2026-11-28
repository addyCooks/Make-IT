import type { SceneElement } from "@/lib/elements/types";
import { exportBounds } from "@/lib/export/bounds";

/** The most a thumbnail is drawn at, in pixels. The dashboard shows it smaller than this. */
export const THUMBNAIL_MAX_WIDTH = 480;
export const THUMBNAIL_MAX_HEIGHT = 300;
/** The longest data address that is sent: the database accepts up to 200,000 characters, this leaves room. */
export const THUMBNAIL_MAX_CHARS = 150_000;

/** How much to shrink a drawing of this size to fit the thumbnail (never more than 1: a small drawing stays small). */
export function thumbnailScale(size: { width: number; height: number }): number {
  if (size.width <= 0 || size.height <= 0) return 1;
  return Math.min(1, THUMBNAIL_MAX_WIDTH / size.width, THUMBNAIL_MAX_HEIGHT / size.height);
}

/** What the browser has to provide: a canvas with the board drawn on it at a scale. */
export interface ThumbnailDeps {
  render: (scale: number) => { toDataURL: (type: string, quality: number) => string } | null;
}

/**
 * A small JPEG picture of the board as a data address, for the dashboard, or null when there is nothing
 * to show or the picture would be too big. It tries a lower quality, then a smaller picture, until the
 * address is short enough for the database.
 */
export function makeThumbnail(
  elements: readonly SceneElement[],
  deps: ThumbnailDeps,
): string | null {
  const bounds = exportBounds(elements);
  if (!bounds) return null;
  const scale = thumbnailScale(bounds);
  const attempts = [
    { scale, quality: 0.75 },
    { scale, quality: 0.5 },
    { scale: scale * 0.6, quality: 0.5 },
    { scale: scale * 0.35, quality: 0.4 },
  ];
  for (const attempt of attempts) {
    const canvas = deps.render(attempt.scale);
    if (!canvas) return null;
    const picture = canvas.toDataURL("image/jpeg", attempt.quality);
    if (picture.length <= THUMBNAIL_MAX_CHARS) return picture;
  }
  return null;
}
