"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Point } from "@/lib/geometry/viewport";
import { useThemeStore } from "@/store/themeStore";
import { useUiStore } from "@/store/uiStore";
import { Canvas } from "./Canvas";
import { HistoryControls } from "./HistoryControls";
import { ClearDialog } from "./menu/ClearDialog";
import { ExportDialog } from "./menu/ExportDialog";
import { Menu } from "./menu/Menu";
import { PropertiesPanel } from "./panel/PropertiesPanel";
import { SaveStatus } from "./SaveStatus";
import { TextEditor } from "./TextEditor";
import { ThemeToggle } from "./ThemeToggle";
import { Toast } from "./Toast";
import { Toolbar } from "./Toolbar";
import { useBoardPersistence } from "./useBoardPersistence";
import { useClipboard } from "./useClipboard";
import { useEditingShortcuts } from "./useEditingShortcuts";
import { useToolShortcuts } from "./useToolShortcuts";
import { ZoomControls } from "./ZoomControls";

/** The whiteboard screen: the canvas fills the window and the toolbar and controls float on top of it. */
export function Board() {
  const containerRef = useRef<HTMLDivElement>(null);
  useToolShortcuts();
  useEditingShortcuts();
  // the head script already chose the theme; pick it up now that the page has loaded
  useEffect(() => useThemeStore.getState().syncFromPage(), []);
  const saveStatus = useBoardPersistence();

  const getViewCenter = useCallback((): Point => {
    const rect = containerRef.current?.getBoundingClientRect();
    return rect ? { x: rect.width / 2, y: rect.height / 2 } : { x: 0, y: 0 };
  }, []);
  useClipboard(getViewCenter);

  const getScreenSize = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    return { width: rect?.width ?? window.innerWidth, height: rect?.height ?? window.innerHeight };
  }, []);
  const dialog = useUiStore((state) => state.dialog);

  return (
    <div ref={containerRef} className="fixed inset-0 overflow-hidden">
      <Canvas />
      <TextEditor />
      <div className="absolute top-4 left-4 flex items-center gap-2">
        <Menu getScreenSize={getScreenSize} />
        <ThemeToggle />
      </div>
      <Toolbar />
      <PropertiesPanel />
      <Toast />
      {dialog === "export" && <ExportDialog />}
      {dialog === "clear" && <ClearDialog />}
      <SaveStatus status={saveStatus} />
      <div className="absolute bottom-4 left-4 flex items-stretch gap-2">
        <HistoryControls />
        <ZoomControls getViewCenter={getViewCenter} />
      </div>
    </div>
  );
}
