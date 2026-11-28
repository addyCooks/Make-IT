"use client";

import { useEffect, useRef } from "react";
import type { HighlightBox } from "@/lib/branching/highlights";
import type { SceneElement } from "@/lib/elements/types";
import type { Box } from "@/lib/geometry/box";
import { createBrowserRenderer } from "@/lib/render/browserRenderer";
import { ensureFontsLoaded } from "@/lib/render/fontLoader";
import { useThemeStore } from "@/store/themeStore";
import { drawPicture } from "./drawPicture";

interface ComparePictureProps {
  elements: readonly SceneElement[];
  highlights?: readonly HighlightBox[];
  bounds: Box | null;
  testId: string;
  label: string;
  /** Height and other layout classes (the picture is as wide as its place). */
  className?: string;
}

/** A small, still picture of a board for the compare and merge screens. */
export function ComparePicture({
  elements,
  highlights = [],
  bounds,
  testId,
  label,
  className = "h-64",
}: ComparePictureProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useThemeStore((state) => state.theme);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = createBrowserRenderer(canvas);
    let stale = false;
    const redraw = () => {
      if (!stale) drawPicture(canvas, renderer, { elements, highlights, bounds, theme });
    };
    redraw();
    void ensureFontsLoaded(document.fonts).then(redraw); // text is drawn with the font only once it has loaded
    const observer = new ResizeObserver(redraw);
    observer.observe(canvas);
    return () => {
      stale = true;
      observer.disconnect();
    };
  }, [elements, highlights, bounds, theme]);

  return (
    <canvas
      ref={canvasRef}
      data-testid={testId}
      role="img"
      aria-label={label}
      className={`w-full rounded-lg border border-zinc-200 dark:border-zinc-700 ${className}`}
    />
  );
}
