"use client";

import { useEffect, type RefObject } from "react";
import { getElementAtPoint } from "@/lib/elements/hitTest";
import { screenToScene, type Point } from "@/lib/geometry/viewport";
import { useSceneStore } from "@/store/sceneStore";
import { useUiStore } from "@/store/uiStore";
import { useViewportStore } from "@/store/viewportStore";

/** How close (in screen pixels) a click must be to a shape or line to count as touching it. */
const CLICK_TOLERANCE_PX = 6;

/**
 * Opens the text editor from the canvas:
 * - with the text tool, a click starts a new text there (or edits the text that is under the click)
 * - with the select tool, a double-click edits the text under the pointer, or starts a new text on
 *   empty canvas. A double-click on any other shape does nothing yet (labels on shapes come later).
 * It uses `click` and `dblclick`, which come after the mouse is released: opening an editor on press
 * would lose its focus again as the same press finishes.
 */
export function useTextInput(canvasRef: RefObject<HTMLCanvasElement | null>): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const open = (event: MouseEvent, tool: "text" | "select") => {
      if (useUiStore.getState().activeTool !== tool) return;

      const rect = canvas.getBoundingClientRect();
      const { viewport } = useViewportStore.getState();
      const point: Point = screenToScene(viewport, {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      });
      const hit = getElementAtPoint(
        useSceneStore.getState().elements,
        point,
        CLICK_TOLERANCE_PX / viewport.zoom,
      );

      const { startTextEditing } = useUiStore.getState();
      if (hit?.type === "text") {
        startTextEditing({ elementId: hit.id, x: hit.x, y: hit.y, initialText: hit.text });
      } else if (tool === "text" || hit === null) {
        startTextEditing({ elementId: null, x: point.x, y: point.y, initialText: "" });
      }
    };

    const onClick = (event: MouseEvent) => open(event, "text");
    const onDoubleClick = (event: MouseEvent) => open(event, "select");

    canvas.addEventListener("click", onClick);
    canvas.addEventListener("dblclick", onDoubleClick);
    return () => {
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("dblclick", onDoubleClick);
    };
  }, [canvasRef]);
}
