"use client";

import { useEffect, type RefObject } from "react";
import { bindArrowEnds } from "@/lib/elements/binding";
import { createElement, updateElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { screenToScene, type Point } from "@/lib/geometry/viewport";
import { CLICK_TOLERANCE_PX } from "@/lib/scene/pressTarget";
import { pickPastel } from "@/lib/style/palette";
import { appliesTo, newElementStyle } from "@/lib/style/properties";
import { withRandomFill } from "@/lib/style/randomFill";
import { dragChanges, penChanges, type DragTool } from "@/lib/tools/drawing";
import { elementTypeForTool } from "@/lib/tools/tools";
import { useHistoryStore } from "@/store/historyStore";
import { useSceneStore } from "@/store/sceneStore";
import { useUiStore } from "@/store/uiStore";
import { useViewportStore } from "@/store/viewportStore";

type DrawType = DragTool | "pen";

/**
 * The element as it is at the moment the pointer goes down: zero size, or one point. It starts with
 * the style that was used last (only the settings its kind uses). While the random fill is on, a new shape
 * gets a random pastel (never the one before it) in place of the remembered background.
 */
function startDraft(type: DrawType, start: Point): SceneElement {
  const ui = useUiStore.getState();
  let style = newElementStyle(type, ui.lastStyle);
  if (ui.randomFill && appliesTo("backgroundColor", type)) {
    const pastel = pickPastel(Math.random, ui.lastPastel);
    ui.rememberPastel(pastel);
    style = withRandomFill(type, style, pastel);
  }
  if (type === "pen") return createElement("pen", { ...style, ...penChanges([start]) });
  if (type === "line" || type === "arrow") {
    return createElement(type, { ...style, ...dragChanges(type, start, start, false) });
  }
  return createElement(type, { ...style, x: start.x, y: start.y });
}

/**
 * Draws with the shape, line, arrow and pen tools: press to start, drag to size, release to finish.
 * The element being drawn lives in the scene store as the "draft" until the pointer is released.
 * Shift keeps shapes square and snaps lines to 15 degrees (also if pressed or released mid-drag),
 * and Escape cancels. A press that the pan code already took (Space, middle button, hand tool) is
 * ignored: that code is registered first and marks the event with preventDefault.
 */
export function useDrawingInput(canvasRef: RefObject<HTMLCanvasElement | null>): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let active: { pointerId: number; type: DrawType; start: Point; penPoints: Point[] } | null =
      null;
    let lastPoint: Point | null = null;

    const toScene = (event: { clientX: number; clientY: number }): Point => {
      const rect = canvas.getBoundingClientRect();
      const screen = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      return screenToScene(useViewportStore.getState().viewport, screen);
    };

    /** Reshapes the draft for the pointer being at `current`. */
    const reshape = (current: Point, shift: boolean) => {
      const { draft, setDraft } = useSceneStore.getState();
      if (!active || !draft) return;
      const changes =
        active.type === "pen"
          ? penChanges(active.penPoints)
          : dragChanges(active.type, active.start, current, shift);
      setDraft(updateElement(draft, changes));
    };

    const cancel = () => {
      active = null;
      lastPoint = null;
      useSceneStore.getState().cancelDraft();
      useHistoryStore.getState().commit(); // nothing was added, so no step is recorded
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (active) {
        cancel(); // a second finger or button: this is a gesture, not a stroke
        return;
      }
      const type = elementTypeForTool(useUiStore.getState().activeTool);
      if (!type || type === "text" || type === "sticky") return; // text and notes start with a click, see useTextInput

      const start = toScene(event);
      active = { pointerId: event.pointerId, type, start, penPoints: [start] };
      lastPoint = start;
      useSceneStore.getState().setDraft(startDraft(type, start));
      useHistoryStore.getState().begin(); // the whole shape or stroke will be one undo step
      canvas.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!active || event.pointerId !== active.pointerId) return;
      if (active.type === "pen") {
        // a fast mouse can move several points between two events; use them all for a smooth stroke
        const coalesced = event.getCoalescedEvents?.() ?? [];
        for (const e of coalesced.length > 0 ? coalesced : [event]) {
          active.penPoints.push(toScene(e));
        }
      }
      lastPoint = toScene(event);
      reshape(lastPoint, event.shiftKey);
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!active || event.pointerId !== active.pointerId) return;
      const { type } = active;
      active = null;
      lastPoint = null;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);

      const scene = useSceneStore.getState();
      const committed = scene.commitDraft();
      // After one shape the tool goes back to Selection and the new shape is selected. A click
      // without a drag draws nothing and keeps the tool, and the pen stays picked (without selecting
      // anything) because strokes usually come in bunches.
      if (committed && type !== "pen") {
        const ui = useUiStore.getState();
        ui.resetTool();
        ui.setSelection([committed.id]);
        if (committed.type === "arrow") {
          // an arrow let go on a shape sticks to it, and its end moves onto the shape's outline
          const { zoom } = useViewportStore.getState().viewport;
          const { elements } = useSceneStore.getState();
          scene.updateElements(bindArrowEnds(elements, committed.id, CLICK_TOLERANCE_PX / zoom));
        }
      }
      useHistoryStore.getState().commit();
    };

    const onKeyChange = (event: KeyboardEvent) => {
      if (!active) return;
      if (event.key === "Escape") {
        cancel();
      } else if (event.key === "Shift" && lastPoint && active.type !== "pen") {
        reshape(lastPoint, event.shiftKey); // Shift pressed or released in the middle of a drag
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", onKeyChange);
    window.addEventListener("keyup", onKeyChange);

    return () => {
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", onKeyChange);
      window.removeEventListener("keyup", onKeyChange);
      cancel();
    };
  }, [canvasRef]);
}
