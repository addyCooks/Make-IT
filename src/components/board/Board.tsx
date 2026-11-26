"use client";

import { useCallback, useRef } from "react";
import type { Point } from "@/lib/geometry/viewport";
import { Canvas } from "./Canvas";
import { HistoryControls } from "./HistoryControls";
import { PropertiesPanel } from "./panel/PropertiesPanel";
import { TextEditor } from "./TextEditor";
import { Toolbar } from "./Toolbar";
import { useClipboard } from "./useClipboard";
import { useEditingShortcuts } from "./useEditingShortcuts";
import { useToolShortcuts } from "./useToolShortcuts";
import { ZoomControls } from "./ZoomControls";

/** The whiteboard screen: the canvas fills the window and the toolbar and controls float on top of it. */
export function Board() {
  const containerRef = useRef<HTMLDivElement>(null);
  useToolShortcuts();
  useEditingShortcuts();

  const getViewCenter = useCallback((): Point => {
    const rect = containerRef.current?.getBoundingClientRect();
    return rect ? { x: rect.width / 2, y: rect.height / 2 } : { x: 0, y: 0 };
  }, []);
  useClipboard(getViewCenter);

  return (
    <div ref={containerRef} className="fixed inset-0 overflow-hidden">
      <Canvas />
      <TextEditor />
      <Toolbar />
      <PropertiesPanel />
      <div className="absolute bottom-4 left-4 flex items-stretch gap-2">
        <HistoryControls />
        <ZoomControls getViewCenter={getViewCenter} />
      </div>
    </div>
  );
}
