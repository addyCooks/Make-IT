"use client";

import { useEffect, type RefObject } from "react";
import { createFrameThrottle } from "@/lib/perf/frameThrottle";
import { screenToScene, type Point } from "@/lib/geometry/viewport";
import { useCollabStore } from "@/store/collabStore";
import { useViewportStore } from "@/store/viewportStore";

/**
 * In a room, tells the other people where your mouse is on the board (in scene coordinates, so it is
 * in the right place for them whatever their zoom), at most once per frame, and that it left when it
 * leaves. Outside a room it does nothing.
 */
export function useCursorBroadcast(canvasRef: RefObject<HTMLCanvasElement | null>): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const send = createFrameThrottle((point: Point | null) =>
      useCollabStore.getState().setCursor(point),
    );

    const onMove = (event: PointerEvent) => {
      if (useCollabStore.getState().roomId === null || event.pointerType === "touch") return;
      const rect = canvas.getBoundingClientRect();
      send.call(
        screenToScene(useViewportStore.getState().viewport, {
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        }),
      );
    };
    const onLeave = () => {
      send.cancel();
      if (useCollabStore.getState().roomId !== null) useCollabStore.getState().setCursor(null);
    };

    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    return () => {
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      send.cancel();
    };
  }, [canvasRef]);
}
