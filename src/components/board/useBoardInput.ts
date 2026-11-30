"use client";

import { useEffect, useState, type RefObject } from "react";
import { interpretWheel, pinchChange, type PointerPair } from "@/lib/geometry/gestures";
import type { Point } from "@/lib/geometry/viewport";
import { useUiStore } from "@/store/uiStore";
import { useViewportStore } from "@/store/viewportStore";
import { isTextEntry } from "./dom";

export type BoardCursor = "default" | "grab" | "grabbing";

/**
 * Connects mouse, trackpad, touch and keyboard input on the canvas to the viewport store:
 * - wheel / two-finger trackpad scroll: pan
 * - Ctrl or Cmd + wheel (also a trackpad pinch): zoom around the cursor
 * - Space + drag, middle mouse button drag, or a drag with the hand tool: pan
 * - two fingers on a touch screen: pinch to zoom and drag to pan
 * The interpretation of each gesture is done by the pure functions in src/lib/geometry/gestures.
 * Returns the mouse cursor the canvas should show.
 */
export function useBoardInput(canvasRef: RefObject<HTMLCanvasElement | null>): BoardCursor {
  const [cursor, setCursor] = useState<BoardCursor>("default");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { panBy, zoomBy } = useViewportStore.getState();

    let spaceHeld = false;
    let drag: { pointerId: number; x: number; y: number } | null = null;
    const touches = new Map<number, Point>();
    let pinch: PointerPair | null = null;

    const refreshCursor = () => setCursor(drag ? "grabbing" : spaceHeld ? "grab" : "default");

    const toCanvasPoint = (event: { clientX: number; clientY: number }): Point => {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };

    const currentPinch = (): PointerPair | null => {
      if (touches.size < 2) return null;
      const [a, b] = [...touches.values()];
      return { a, b };
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault(); // otherwise the browser zooms or scrolls the whole page
      const action = interpretWheel(event, canvas.clientHeight);
      if (action.type === "zoom") zoomBy(action.factor, toCanvasPoint(event));
      else panBy(action.dx, action.dy);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        touches.set(event.pointerId, toCanvasPoint(event));
        pinch = currentPinch();
        if (pinch) {
          drag = null; // a second finger turns whatever one finger was doing into a pinch
        } else if (useUiStore.getState().activeTool === "hand") {
          // with the hand tool one finger drags the board, the same as the mouse does
          drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
        }
        return;
      }
      // middle button, or left button with Space held or with the hand tool picked
      const handTool = useUiStore.getState().activeTool === "hand";
      const wantsPan = event.button === 1 || (event.button === 0 && (spaceHeld || handTool));
      if (!wantsPan) return;
      event.preventDefault();
      drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId); // keep getting moves even outside the canvas
      refreshCursor();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        if (!touches.has(event.pointerId)) return;
        touches.set(event.pointerId, toCanvasPoint(event));
        const next = currentPinch();
        if (pinch && next) {
          const change = pinchChange(pinch, next);
          if (change) {
            zoomBy(change.factor, change.anchor);
            panBy(change.pan.dx, change.pan.dy);
          }
        } else if (!next && drag && drag.pointerId === event.pointerId) {
          panBy(event.clientX - drag.x, event.clientY - drag.y);
          drag.x = event.clientX;
          drag.y = event.clientY;
        }
        pinch = next;
        return;
      }
      if (!drag || drag.pointerId !== event.pointerId) return;
      panBy(event.clientX - drag.x, event.clientY - drag.y);
      drag.x = event.clientX;
      drag.y = event.clientY;
    };

    const onPointerEnd = (event: PointerEvent) => {
      touches.delete(event.pointerId);
      pinch = currentPinch();
      if (drag && drag.pointerId === event.pointerId) {
        drag = null;
        refreshCursor();
      }
    };

    // A middle click normally starts the browser's "auto-scroll" mode; we use it to pan instead.
    const onMouseDown = (event: MouseEvent) => {
      if (event.button === 1) event.preventDefault();
    };

    // Space is swallowed even when a button has focus, so Space + drag always pans.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || isTextEntry(event.target)) return;
      event.preventDefault();
      if (!spaceHeld) {
        spaceHeld = true;
        refreshCursor();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== "Space" || isTextEntry(event.target)) return;
      event.preventDefault(); // stops a focused button from being "clicked" when Space is released
      spaceHeld = false;
      refreshCursor();
    };

    // If the window loses focus we never see the key-up, so forget everything.
    const onWindowBlur = () => {
      spaceHeld = false;
      drag = null;
      touches.clear();
      pinch = null;
      refreshCursor();
    };

    canvas.addEventListener("wheel", onWheel, { passive: false }); // passive would block preventDefault
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerEnd);
    canvas.addEventListener("pointercancel", onPointerEnd);
    canvas.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onWindowBlur);

    return () => {
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerEnd);
      canvas.removeEventListener("pointercancel", onPointerEnd);
      canvas.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [canvasRef]);

  return cursor;
}
