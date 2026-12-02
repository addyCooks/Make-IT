"use client";

import { useEffect, type RefObject } from "react";
import { NOTE_SIZE } from "@/lib/elements/create";
import { getElementAtPoint } from "@/lib/elements/hitTest";
import { screenToScene, type Point } from "@/lib/geometry/viewport";
import { noteLook, randomTilt } from "@/lib/style/notes";
import { useSceneStore } from "@/store/sceneStore";
import { useUiStore } from "@/store/uiStore";
import { useViewportStore } from "@/store/viewportStore";

/** How close (in screen pixels) a click must be to a shape or line to count as touching it. */
const CLICK_TOLERANCE_PX = 6;

/**
 * Opens the text editor (or the note editor) from the canvas:
 * - with the text tool, a click starts a new text there (or edits the text or note that is under the click)
 * - with the note tool, a click starts a new sticky note centred there (or edits the note that is under the click)
 * - with the select tool, a double-click edits the text or note under the pointer, or starts a new text on
 *   empty canvas. A double-click on any other shape does nothing yet (labels on shapes come later).
 * It uses `click` and `dblclick`, which come after the mouse is released: opening an editor on press
 * would lose its focus again as the same press finishes.
 */
export function useTextInput(canvasRef: RefObject<HTMLCanvasElement | null>): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const open = (event: MouseEvent, tool: "text" | "select" | "note") => {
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

      const ui = useUiStore.getState();
      if (hit?.type === "sticky") {
        ui.startTextEditing({
          elementId: hit.id,
          x: hit.x,
          y: hit.y,
          initialText: hit.text,
          note: { background: hit.backgroundColor, angle: hit.angle },
        });
      } else if (tool === "note") {
        // a new note is a random pastel (never the one before it), with a little tilt of its own
        const look = noteLook({
          randomFill: ui.randomFill,
          lastPastel: ui.lastPastel,
          lastBackground: ui.lastStyle.backgroundColor,
          random: Math.random,
        });
        if (look.pastel) ui.rememberPastel(look.pastel);
        ui.startTextEditing({
          elementId: null,
          x: point.x - NOTE_SIZE / 2,
          y: point.y - NOTE_SIZE / 2,
          initialText: "",
          note: { background: look.background, angle: randomTilt(Math.random) },
        });
      } else if (hit?.type === "text") {
        ui.startTextEditing({ elementId: hit.id, x: hit.x, y: hit.y, initialText: hit.text });
      } else if (tool === "text" || hit === null) {
        ui.startTextEditing({ elementId: null, x: point.x, y: point.y, initialText: "" });
      }
    };

    const onClick = (event: MouseEvent) => {
      open(event, "text");
      open(event, "note");
    };
    const onDoubleClick = (event: MouseEvent) => open(event, "select");

    canvas.addEventListener("click", onClick);
    canvas.addEventListener("dblclick", onDoubleClick);
    return () => {
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("dblclick", onDoubleClick);
    };
  }, [canvasRef]);
}
