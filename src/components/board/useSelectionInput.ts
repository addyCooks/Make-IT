"use client";

import { useEffect, type RefObject } from "react";
import { detachArrows } from "@/lib/elements/binding";
import type { SceneElement } from "@/lib/elements/types";
import { boxCenter, boxFromDrag } from "@/lib/geometry/box";
import { distance } from "@/lib/geometry/points";
import { screenToScene, type Point } from "@/lib/geometry/viewport";
import { createFrameThrottle } from "@/lib/perf/frameThrottle";
import { TOUCH_HANDLE_HIT_RADIUS_PX, resizeCursor, type ResizeHandle } from "@/lib/scene/handles";
import { moveElements } from "@/lib/scene/move";
import { pressTarget } from "@/lib/scene/pressTarget";
import { resizeElements } from "@/lib/scene/resize";
import { rotateElements, rotationDelta } from "@/lib/scene/rotate";
import { idsInBox, selectOnClick, selectOnPress, type ClickModifiers } from "@/lib/scene/selection";
import { useHistoryStore } from "@/store/historyStore";
import { useSceneStore } from "@/store/sceneStore";
import { useUiStore } from "@/store/uiStore";
import { useViewportStore } from "@/store/viewportStore";

/** How far (in screen pixels) the pointer must move after a press before it counts as a drag. */
const DRAG_START_PX = 3;

type Session = {
  pointerId: number;
  startScreen: Point;
  /** Where the press was, in scene coordinates. */
  start: Point;
  dragging: boolean;
  /** What is being changed, as it was when the button went down. Every move is worked out from it. */
  snapshot: SceneElement[];
  /** The element that was pressed, for a click that turns out not to be a drag. */
  hit: SceneElement | null;
  wasSelected: boolean;
  modifiers: ClickModifiers;
} & (
  | { kind: "move" }
  | { kind: "resize"; handle: ResizeHandle; grab: Point; pad: number }
  | { kind: "rotate"; center: Point; startAngle: number }
  | { kind: "marquee"; baseIds: readonly string[] }
);

function pick(elements: readonly SceneElement[], ids: readonly string[]): SceneElement[] {
  const wanted = new Set(ids);
  return elements.filter((element) => !element.isDeleted && wanted.has(element.id));
}

/**
 * Selecting and editing with the Selection tool:
 * - press on a shape to select it, Shift to add to the selection, Ctrl/Cmd to pick inside a group
 * - drag a shape (or the inside of the selection) to move it, drag empty canvas to select a box
 * - drag a handle to resize, or the round handle to rotate (Shift keeps proportions or snaps to
 *   15 degrees, Alt resizes from the centre)
 * Every drag is worked out from how things were when the button went down, by the pure functions in
 * src/lib/scene. A press that the pan code already took is ignored (that code runs first).
 */
export function useSelectionInput(canvasRef: RefObject<HTMLCanvasElement | null>): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let session: Session | null = null;

    const toScene = (event: { clientX: number; clientY: number }): Point => {
      const rect = canvas.getBoundingClientRect();
      const screen = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      return screenToScene(useViewportStore.getState().viewport, screen);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (useUiStore.getState().activeTool !== "select") return;
      hoverThrottle.cancel();
      if (session) {
        dragThrottle.flush();
        session = null; // a second finger: this is a gesture, not an edit
        useHistoryStore.getState().commit();
        useUiStore.getState().setSelectionBox(null);
        return;
      }

      const { elements } = useSceneStore.getState();
      const ui = useUiStore.getState();
      const point = toScene(event);
      const target = pressTarget(
        elements,
        ui.selectedIds,
        point,
        useViewportStore.getState().viewport.zoom,
        // a finger is less exact than a mouse pointer, so it can take hold of a handle from further away
        { handleReachPx: event.pointerType === "touch" ? TOUCH_HANDLE_HIT_RADIUS_PX : undefined },
      );
      const modifiers = { shift: event.shiftKey, ctrl: event.ctrlKey || event.metaKey };
      const common = {
        pointerId: event.pointerId,
        startScreen: { x: event.clientX, y: event.clientY },
        start: point,
        dragging: false,
        hit: null,
        wasSelected: false,
        modifiers,
      };

      if (target.type === "handle") {
        const snapshot = pick(elements, ui.selectedIds);
        session =
          target.handle === "rotate"
            ? {
                ...common,
                snapshot,
                kind: "rotate",
                center: boxCenter(target.frame.box),
                startAngle: target.frame.angle,
              }
            : {
                ...common,
                snapshot,
                kind: "resize",
                handle: target.handle,
                grab: {
                  x: point.x - target.handlePosition.x,
                  y: point.y - target.handlePosition.y,
                },
                pad: target.layout.pad,
              };
      } else if (target.type === "element") {
        const ids = selectOnPress(elements, ui.selectedIds, target.element, modifiers);
        ui.setSelection(ids);
        session = {
          ...common,
          kind: "move",
          snapshot: pick(elements, ids),
          hit: target.element,
          wasSelected: ui.selectedIds.includes(target.element.id),
        };
      } else if (target.type === "selection") {
        session = { ...common, kind: "move", snapshot: pick(elements, ui.selectedIds) };
      } else {
        const ids = selectOnPress(elements, ui.selectedIds, null, modifiers);
        ui.setSelection(ids);
        session = { ...common, kind: "marquee", snapshot: [], baseIds: ids };
      }
      // moving, resizing and rotating are each one undo step, however long the drag is
      if (target.type !== "empty") useHistoryStore.getState().begin();
      canvas.setPointerCapture(event.pointerId);
    };

    /** The first move of a drag: arrows lose hold of shapes that are not moving along with them. */
    const beginDrag = (current: Session) => {
      current.dragging = true;
      const moving = new Set(current.snapshot.map((element) => element.id));
      const patches = detachArrows(useSceneStore.getState().elements, moving);
      if (patches.length > 0) useSceneStore.getState().updateElements(patches);
    };

    const showCursor = (event: PointerEvent) => {
      const { activeTool, selectedIds } = useUiStore.getState();
      if (activeTool !== "select" || event.pointerType === "touch") {
        canvas.style.cursor = "";
        return;
      }
      const { viewport } = useViewportStore.getState();
      const target = pressTarget(
        useSceneStore.getState().elements,
        selectedIds,
        toScene(event),
        viewport.zoom,
      );
      if (target.type === "handle") {
        canvas.style.cursor = resizeCursor(target.handle, target.frame.angle);
      } else {
        canvas.style.cursor = target.type === "empty" ? "" : "move";
      }
    };

    /** Changes the scene to follow the pointer. The work for one pointer position, worked out from the snapshot. */
    const applyDrag = (current: Session, point: Point, keys: { shift: boolean; alt: boolean }) => {
      const scene = useSceneStore.getState();
      switch (current.kind) {
        case "move":
          scene.updateElements(
            moveElements(current.snapshot, point.x - current.start.x, point.y - current.start.y),
          );
          break;
        case "resize":
          scene.updateElements(
            resizeElements(
              current.snapshot,
              current.handle,
              { x: point.x - current.grab.x, y: point.y - current.grab.y },
              { keepRatio: keys.shift, fromCenter: keys.alt, pad: current.pad },
            ),
          );
          break;
        case "rotate": {
          const delta = rotationDelta(current.center, current.start, point, {
            snap: keys.shift,
            startAngle: current.startAngle,
          });
          scene.updateElements(rotateElements(current.snapshot, delta));
          break;
        }
        case "marquee": {
          const box = boxFromDrag(current.start, point, false);
          const inside = idsInBox(scene.elements, box);
          const ui = useUiStore.getState();
          ui.setSelectionBox(box);
          ui.setSelection([
            ...current.baseIds,
            ...inside.filter((id) => !current.baseIds.includes(id)),
          ]);
          break;
        }
      }
    };

    // A mouse can report many positions per frame, but only the latest one can be seen. The first
    // move of a frame is applied at once; the rest wait for the next frame, and letting go of the
    // button applies the last one, so the drag always ends exactly where the pointer did.
    const dragThrottle = createFrameThrottle(applyDrag);
    const hoverThrottle = createFrameThrottle(showCursor);

    const onPointerMove = (event: PointerEvent) => {
      const current = session;
      if (!current || event.pointerId !== current.pointerId) {
        if (!current) hoverThrottle.call(event);
        return;
      }
      if (!current.dragging) {
        const moved = distance(current.startScreen, { x: event.clientX, y: event.clientY });
        if (moved < DRAG_START_PX) return;
        beginDrag(current);
      }
      dragThrottle.call(current, toScene(event), { shift: event.shiftKey, alt: event.altKey });
    };

    const end = (event: PointerEvent) => {
      const current = session;
      if (!current || event.pointerId !== current.pointerId) return;
      dragThrottle.flush(); // the last position first, so it is part of the undo step
      session = null;
      useHistoryStore.getState().commit();
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      const ui = useUiStore.getState();
      ui.setSelectionBox(null);

      // a press without a drag on a shape: a click may narrow the selection or remove a shape from it
      if (event.type === "pointerup" && !current.dragging && current.hit) {
        const ids = selectOnClick(
          useSceneStore.getState().elements,
          ui.selectedIds,
          current.hit,
          current.modifiers,
          current.wasSelected,
        );
        ui.setSelection(ids);
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    return () => {
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", end);
      canvas.removeEventListener("pointercancel", end);
      dragThrottle.cancel();
      hoverThrottle.cancel();
      canvas.style.cursor = "";
    };
  }, [canvasRef]);
}
