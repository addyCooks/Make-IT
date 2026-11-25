"use client";

import { useRef } from "react";
import type { Point } from "@/lib/geometry/viewport";
import { Canvas } from "./Canvas";
import { ZoomControls } from "./ZoomControls";

/** The whiteboard screen: the canvas fills the window and the controls float on top of it. */
export function Board() {
  const containerRef = useRef<HTMLDivElement>(null);

  const getViewCenter = (): Point => {
    const rect = containerRef.current?.getBoundingClientRect();
    return rect ? { x: rect.width / 2, y: rect.height / 2 } : { x: 0, y: 0 };
  };

  return (
    <div ref={containerRef} className="fixed inset-0 overflow-hidden">
      <Canvas />
      <ZoomControls getViewCenter={getViewCenter} />
    </div>
  );
}
