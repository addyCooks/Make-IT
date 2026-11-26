import type { SceneElement } from "@/lib/elements/types";
import type { Size, Viewport } from "@/lib/geometry/viewport";
import { visibleSceneBox } from "@/lib/render/culling";
import { generateStressShapes, stressArea } from "./stress";

/** Every shape made for stress testing has an id that starts with this, so it can be found again. */
export const STRESS_ID_PREFIX = "stress-";

/** Is this one of the shapes the stress test added? */
export function isStressElement(element: { id: string }): boolean {
  return element.id.startsWith(STRESS_ID_PREFIX);
}

/** A number made from the letters of a tag: the same tag always gives the same number. */
function seedFromTag(tag: string): number {
  let hash = 2166136261;
  for (let i = 0; i < tag.length; i++) {
    hash ^= tag.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * `count` random shapes spread around the middle of what is on screen, for the stress test button.
 * `tag` makes one batch different from another (and keeps their ids apart); the same tag gives the
 * same shapes.
 */
export function makeStressBatch(
  count: number,
  viewport: Viewport,
  size: Size,
  tag: string,
): SceneElement[] {
  const view = visibleSceneBox(viewport, size);
  const middle = { x: view.x + view.width / 2, y: view.y + view.height / 2 };
  return generateStressShapes(count, {
    seed: seedFromTag(tag),
    area: stressArea(count, middle),
    idPrefix: `${STRESS_ID_PREFIX}${tag}-`,
  });
}
