"use client";

import { useEffect, useRef } from "react";
import { getCanvasPixelSize } from "@/lib/geometry/canvasSize";
import { renderBoard } from "@/lib/render/renderBoard";
import { createRenderScheduler } from "@/lib/render/scheduler";
import { useViewportStore } from "@/store/viewportStore";
import { useBoardInput, type BoardCursor } from "./useBoardInput";

const CURSOR_CLASS: Record<BoardCursor, string> = {
  default: "cursor-default",
  grab: "cursor-grab",
  grabbing: "cursor-grabbing",
};

/**
 * The full-screen drawing surface. It keeps its bitmap in step with the screen's pixel density,
 * and redraws (through the render scheduler) only when the viewport or the grid setting changes.
 */
export function Canvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cursor = useBoardInput(canvasRef);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let cssWidth = 0;
    let cssHeight = 0;
    let scale = 1;

    const draw = () => {
      const { viewport, gridEnabled } = useViewportStore.getState();
      renderBoard(ctx, { viewport, width: cssWidth, height: cssHeight, scale, gridEnabled });
      // A plain data attribute lets tests (and curious people) see the camera without React.
      canvas.dataset.viewport = JSON.stringify(viewport);
    };
    const scheduler = createRenderScheduler(draw);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const pixels = getCanvasPixelSize(rect.width, rect.height, window.devicePixelRatio);
      cssWidth = rect.width;
      cssHeight = rect.height;
      scale = pixels.scale;
      canvas.width = pixels.width; // resizing a canvas wipes it, so we must draw again
      canvas.height = pixels.height;
      scheduler.requestRender();
    };

    // Moving the window to a screen with a different pixel density changes the ratio without
    // changing the size, so the ResizeObserver does not notice. Watch the ratio itself too.
    let ratioQuery: MediaQueryList | null = null;
    const onRatioChange = () => {
      resize();
      watchPixelRatio();
    };
    const watchPixelRatio = () => {
      ratioQuery?.removeEventListener("change", onRatioChange);
      ratioQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      ratioQuery.addEventListener("change", onRatioChange);
    };

    resize();
    watchPixelRatio();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const unsubscribe = useViewportStore.subscribe(() => scheduler.requestRender());

    return () => {
      unsubscribe();
      observer.disconnect();
      ratioQuery?.removeEventListener("change", onRatioChange);
      scheduler.cancel();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="board-canvas"
      aria-label="Drawing board"
      className={`absolute inset-0 h-full w-full touch-none ${CURSOR_CLASS[cursor]}`}
    />
  );
}
