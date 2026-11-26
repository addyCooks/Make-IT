import type { SceneElement } from "@/lib/elements/types";
import type { OverlayModel } from "@/lib/render/selectionOverlay";

/**
 * A short description of every live element, published on the canvas as a data attribute so that
 * Playwright tests (and curious people) can see the scene without reading pixels.
 */
export function summarize(elements: readonly SceneElement[], selectedIds: readonly string[]) {
  const selected = new Set(selectedIds);
  return elements
    .filter((el) => !el.isDeleted)
    .map((el) => ({
      type: el.type,
      x: el.x,
      y: el.y,
      width: el.width,
      height: el.height,
      angle: el.angle,
      selected: selected.has(el.id),
      groups: el.groupIds.length,
      style: {
        strokeColor: el.strokeColor,
        backgroundColor: el.backgroundColor,
        fillStyle: el.fillStyle,
        strokeWidth: el.strokeWidth,
        strokeStyle: el.strokeStyle,
        roughness: el.roughness,
        edges: el.edges,
        opacity: el.opacity,
        ...(el.type === "text" ? { fontSize: el.fontSize, fontFamily: el.fontFamily } : {}),
      },
      ...("points" in el ? { points: el.points.length } : {}),
      ...(el.type === "text" ? { text: el.text } : {}),
      ...(el.type === "arrow" || el.type === "line"
        ? { bound: [el.startBinding !== null, el.endBinding !== null] }
        : {}),
    }));
}

/** Where each handle of the selection is on screen, by name (published for the tests as well). */
export function summarizeHandles(overlay: OverlayModel): Record<string, { x: number; y: number }> {
  return Object.fromEntries(
    overlay.handles.map((handle) => [
      handle.name,
      {
        x: Math.round(handle.position.x * 100) / 100,
        y: Math.round(handle.position.y * 100) / 100,
      },
    ]),
  );
}
