"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef } from "react";
import { useAuthBoot } from "@/components/boards/useAuth";
import { can } from "@/lib/boards/permissions";
import type { Point } from "@/lib/geometry/viewport";
import { useAccessStore } from "@/store/accessStore";
import { useCodeStore } from "@/store/codeStore";
import { useCollabStore } from "@/store/collabStore";
import { useInterviewStore } from "@/store/interviewStore";
import { useThemeStore } from "@/store/themeStore";
import { useUiStore } from "@/store/uiStore";
import { BranchButton } from "./branches/BranchButton";
import { BranchDialogs } from "./branches/BranchDialogs";
import { Canvas } from "./Canvas";
import { CodeButton } from "./code/CodeButton";
import { CodePanel } from "./code/CodePanel";
import { CollabBar } from "./collab/CollabBar";
import { RemoteCursors } from "./collab/RemoteCursors";
import { SavedBoardBar } from "./collab/SavedBoardBar";
import { HelpButton } from "./HelpButton";
import { HistoryControls } from "./HistoryControls";
import { InterviewButton } from "./interview/InterviewButton";
import { InterviewPanel } from "./interview/InterviewPanel";
import { InterviewTimer } from "./interview/InterviewTimer";
import { StartDialog } from "./interview/StartDialog";
import { ClearDialog } from "./menu/ClearDialog";
import { ExportDialog } from "./menu/ExportDialog";
import { Menu } from "./menu/Menu";
import { PropertiesPanel } from "./panel/PropertiesPanel";
import { SaveStatus } from "./SaveStatus";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { TextEditor } from "./TextEditor";
import { ThemeToggle } from "./ThemeToggle";
import { Toast } from "./Toast";
import { Toolbar } from "./Toolbar";
import { useBoardPersistence } from "./useBoardPersistence";
import { useBoardThumbnail } from "./useBoardThumbnail";
import { useClipboard } from "./useClipboard";
import { useEditingShortcuts } from "./useEditingShortcuts";
import { useRoomFromAddress } from "./useRoomFromAddress";
import { useSavedBoardRoom, type SavedBoard } from "./useSavedBoardRoom";
import { useShortcutHelp } from "./useShortcutHelp";
import { useToolShortcuts } from "./useToolShortcuts";
import { ZoomControls } from "./ZoomControls";

// The dev panel (frame rate, stress test buttons) is only ever loaded outside production builds.
const DevTools =
  process.env.NODE_ENV === "production"
    ? null
    : dynamic(() => import("./DevTools").then((module) => module.DevTools), { ssr: false });

/**
 * The whiteboard screen: the canvas fills the window and the toolbar and controls float on top of it.
 * Without `saved` it is the board on this computer (or a quick room from a link); with it, a saved
 * board of the signed-in person, whose role decides what can be done.
 */
export function Board({ saved }: { saved?: SavedBoard }) {
  const containerRef = useRef<HTMLDivElement>(null);
  useToolShortcuts();
  useShortcutHelp();
  useEditingShortcuts();
  // the head script already chose the theme; pick it up now that the page has loaded
  useEffect(() => useThemeStore.getState().syncFromPage(), []);
  // a practice interview that was running (or finished) when the page was closed comes back
  useEffect(() => useInterviewStore.getState().hydrate(), []);
  useAuthBoot(); // knows whether somebody is signed in (the "Save to my boards" button)
  const saveStatus = useBoardPersistence(!saved); // a saved board lives in the room, not in this browser's personal board

  const getViewCenter = useCallback((): Point => {
    const rect = containerRef.current?.getBoundingClientRect();
    return rect ? { x: rect.width / 2, y: rect.height / 2 } : { x: 0, y: 0 };
  }, []);
  useClipboard(getViewCenter);

  const getScreenSize = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    return { width: rect?.width ?? window.innerWidth, height: rect?.height ?? window.innerHeight };
  }, []);
  useRoomFromAddress(getScreenSize, !saved);
  useSavedBoardRoom(saved ?? null, getScreenSize);
  useBoardThumbnail(saved ?? null);
  const dialog = useUiStore((state) => state.dialog);
  const role = useAccessStore((state) => state.role);
  const canEdit = role === null || can(role, "edit");
  const codeOpen = useCodeStore((state) => state.open);
  const interviewOpen = useInterviewStore((state) => state.panelOpen);
  const inRoom = useCollabStore((state) => state.roomId !== null);
  // branches belong to the board that lives in this browser, not to a room or a saved board
  const showBranches = !saved && !inRoom;

  return (
    <div ref={containerRef} className="fixed inset-0 overflow-hidden">
      <Canvas />
      <RemoteCursors />
      <TextEditor />
      {/*
        The buttons along the top share one row that wraps: on a phone it becomes two rows instead of the
        buttons lying on top of each other. The empty gaps between the buttons let touches through to the canvas.
        The row is above the side panels (z-30, they are z-20), so that a menu that opens over a panel is on top of it.
      */}
      <div className="pointer-events-none absolute inset-x-2 top-2 z-30 flex flex-wrap items-start gap-2 sm:inset-x-4 sm:top-4 [&>*]:pointer-events-auto">
        <div className="flex items-center gap-2">
          <Menu getScreenSize={getScreenSize} />
          <ThemeToggle />
          <CodeButton />
          {showBranches && <BranchButton />}
          <InterviewButton />
          <InterviewTimer />
        </div>
        {saved ? <SavedBoardBar saved={saved} /> : <CollabBar getScreenSize={getScreenSize} />}
      </div>
      <Toolbar />
      {canEdit && !codeOpen && !interviewOpen && <PropertiesPanel />}
      {codeOpen && <CodePanel />}
      {interviewOpen && <InterviewPanel />}
      <Toast />
      {dialog === "export" && <ExportDialog />}
      {dialog === "clear" && <ClearDialog />}
      {dialog === "shortcuts" && <ShortcutsDialog />}
      {dialog === "interview-start" && <StartDialog />}
      {showBranches && <BranchDialogs />}
      <SaveStatus status={saveStatus} />
      {DevTools && <DevTools getScreenSize={getScreenSize} />}
      <div className="absolute bottom-2 left-2 flex items-stretch gap-2 sm:bottom-4 sm:left-4">
        <HistoryControls />
        <ZoomControls getViewCenter={getViewCenter} />
        <HelpButton />
      </div>
    </div>
  );
}
