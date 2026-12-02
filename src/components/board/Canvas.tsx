"use client";

import { useEffect, useRef } from "react";
import type { SceneElement } from "@/lib/elements/types";
import { getCanvasPixelSize } from "@/lib/geometry/canvasSize";
import { createAppearTracker } from "@/lib/motion/appear";
import { prefersReducedMotion } from "@/lib/motion/reduced";
import { createBrowserRenderer } from "@/lib/render/browserRenderer";
import { visibleSceneBox } from "@/lib/render/culling";
import { ensureFontsLoaded } from "@/lib/render/fontLoader";
import { renderBoard } from "@/lib/render/renderBoard";
import { createRenderScheduler } from "@/lib/render/scheduler";
import { buildOverlay, drawOverlay } from "@/lib/render/selectionOverlay";
import type { Tool } from "@/lib/tools/tools";
import { useSceneStore } from "@/store/sceneStore";
import { useThemeStore } from "@/store/themeStore";
import { useUiStore } from "@/store/uiStore";
import { useViewportStore } from "@/store/viewportStore";
import { useBoardInput } from "./useBoardInput";
import { useCursorBroadcast } from "./useCursorBroadcast";
import { publishedScene, summarizeHandles } from "./publish";
import { useDrawingInput } from "./useDrawingInput";
import { useSelectionInput } from "./useSelectionInput";
import { useTextInput } from "./useTextInput";

/** The mouse cursor for each tool while it is not in the middle of a pan. */
const TOOL_CURSOR: Record<Tool, string> = {
  select: "cursor-default",
  hand: "cursor-grab",
  rectangle: "cursor-crosshair",
  diamond: "cursor-crosshair",
  ellipse: "cursor-crosshair",
  line: "cursor-crosshair",
  arrow: "cursor-crosshair",
  pen: "cursor-crosshair",
  text: "cursor-text",
  note: "cursor-crosshair",
};

/**
 * The full-screen drawing surface. It keeps its bitmap in step with the screen's pixel density,
 * and redraws (through the render scheduler) only when the viewport, the scene or the grid changes.
 */
export function Canvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panCursor = useBoardInput(canvasRef);
  useDrawingInput(canvasRef); // after useBoardInput on purpose: the pan code gets each press first
  useSelectionInput(canvasRef);
  useTextInput(canvasRef);
  useCursorBroadcast(canvasRef);
  const tool = useUiStore((state) => state.activeTool);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const renderer = createBrowserRenderer(canvas);
    let cssWidth = 0;
    let cssHeight = 0;
    let scale = 1;
    let publishedElements: readonly SceneElement[] | null = null;
    let publishedSelection: readonly string[] | null = null;

    // new shapes and notes pop or settle in; this notices which are new (and does nothing for reduced motion)
    const arrivals = createAppearTracker({
      now: () => performance.now(),
      reduced: prefersReducedMotion,
    });
    let arrivalsSeen: readonly SceneElement[] | null = null;
    let wasEditing = false;

    const draw = () => {
      const { viewport, gridEnabled } = useViewportStore.getState();
      const scene = useSceneStore.getState();
      // A note or text that has just been typed was on screen in its editor a moment ago, so it must not pop again.
      const editingNow = useUiStore.getState().textEditing !== null;
      if (scene.elements !== arrivalsSeen) {
        arrivalsSeen = scene.elements;
        arrivals.update(scene.elements, { quiet: editingNow || wasEditing });
      }
      wasEditing = editingNow;
      const appear = arrivals.looks();
      const ui = useUiStore.getState();
      const { theme } = useThemeStore.getState();
      renderer.setTheme(theme); // does nothing unless the theme changed
      // the text being edited is shown by the editor on top, so do not draw it twice
      const editingId = ui.textEditing?.elementId;
      const hidden = editingId ? new Set([editingId]) : undefined;

      // the frame and handles of the selection (none while a text is being edited)
      const chosen = new Set(ui.selectedIds);
      const selected =
        ui.textEditing || chosen.size === 0
          ? []
          : scene.elements.filter((el) => !el.isDeleted && chosen.has(el.id));
      const overlay = buildOverlay({ viewport, selected, marquee: ui.selectionBox });

      // only what can be seen is drawn: on a big board that is a small part of it
      const visible = visibleSceneBox(viewport, { width: cssWidth, height: cssHeight });
      let drawn = 0;

      renderBoard(ctx, {
        viewport,
        width: cssWidth,
        height: cssHeight,
        scale,
        gridEnabled,
        drawScene: (sceneCtx) => {
          drawn = renderer.renderElements(sceneCtx, scene.elements, hidden, {
            visible,
            extra: scene.draft,
            appear,
          });
        },
        drawOverlay: (overlayCtx) => drawOverlay(overlayCtx, overlay),
      });
      // Plain data attributes let tests (and curious people) see the state without React.
      canvas.dataset.viewport = JSON.stringify(viewport);
      canvas.dataset.theme = theme;
      canvas.dataset.drawn = String(drawn);
      canvas.dataset.animating = String(appear.size > 0);
      // something is still arriving: draw the next frame too (an idle board draws nothing)
      if (appear.size > 0) scheduler.requestRender();
      canvas.dataset.handles = JSON.stringify(summarizeHandles(overlay));
      if (scene.elements !== publishedElements || ui.selectedIds !== publishedSelection) {
        publishedElements = scene.elements;
        publishedSelection = ui.selectedIds;
        const published = publishedScene(scene.elements, ui.selectedIds);
        canvas.dataset.elementCount = String(published.count);
        canvas.dataset.elements = JSON.stringify(published.summaries);
      }
    };
    const scheduler = createRenderScheduler(draw);

    // The handwriting font is fetched now, not when text first needs it. Text drawn before it arrived used
    // a stand-in font, so its cached sizes are thrown away and everything is drawn again.
    let closed = false;
    void ensureFontsLoaded(document.fonts).then(() => {
      if (closed) return;
      renderer.invalidate();
      scheduler.requestRender();
    });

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
    const unsubscribeViewport = useViewportStore.subscribe(() => scheduler.requestRender());
    const unsubscribeScene = useSceneStore.subscribe(() => scheduler.requestRender());
    const unsubscribeUi = useUiStore.subscribe(() => scheduler.requestRender());
    const unsubscribeTheme = useThemeStore.subscribe(() => scheduler.requestRender());

    return () => {
      closed = true;
      unsubscribeViewport();
      unsubscribeScene();
      unsubscribeUi();
      unsubscribeTheme();
      observer.disconnect();
      ratioQuery?.removeEventListener("change", onRatioChange);
      scheduler.cancel();
    };
  }, []);

  // While panning or holding Space the pan cursor wins; otherwise the tool decides.
  const cursorClass =
    panCursor === "grabbing"
      ? "cursor-grabbing"
      : panCursor === "grab"
        ? "cursor-grab"
        : TOOL_CURSOR[tool];

  return (
    <canvas
      ref={canvasRef}
      data-testid="board-canvas"
      aria-label="Drawing board"
      className={`absolute inset-0 h-full w-full touch-none ${cursorClass}`}
    />
  );
}
