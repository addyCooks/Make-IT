"use client";

import { useEffect, useState } from "react";
import { createBranchService } from "@/lib/branching/branches";
import { refitTexts } from "@/lib/elements/refit";
import { ensureFontsLoaded } from "@/lib/render/fontLoader";
import { createTextMeasurer } from "@/lib/render/textMeasure";
import { createAutosaver, type Autosaver, type SaveStatus } from "@/lib/storage/autosave";
import { createIndexedDbStorage, keepBackup, type LoadedBoard } from "@/lib/storage/board";
import { roomIdFromSearch } from "@/lib/collab/room";
import { showBoard } from "@/store/boardActions";
import { useBranchStore } from "@/store/branchStore";
import { useCollabStore } from "@/store/collabStore";
import { useMessageStore } from "@/store/messageStore";
import { useSceneStore } from "@/store/sceneStore";
import { useUiStore } from "@/store/uiStore";
import { useViewportStore } from "@/store/viewportStore";

/** A board that is part of a room is shared and kept by the room; this personal copy is left as it was. */
const inRoom = () => useCollabStore.getState().roomId !== null;

/** Puts a saved board on the screen. A board that was already started (the person was quick) is left alone. */
function restore(saved: Extract<LoadedBoard, { status: "ok" }>): void {
  const scene = useSceneStore.getState();
  if (scene.elements.length > 0) return;
  // text boxes saved with another font are fitted to the one the board uses now; nothing before this can be undone
  showBoard(refitTexts(saved.elements, createTextMeasurer()), saved.appState);
}

/**
 * Keeps the board saved in this browser (IndexedDB) and puts it back when the page loads. Saving
 * happens a moment after changes stop, and again when the page is hidden or closed. If the saved
 * board cannot be read, a copy is kept as a backup and the person is told, rather than silently
 * starting over. Returns where saving stands.
 */
export function useBoardPersistence(personal = true): SaveStatus {
  const [status, setStatus] = useState<SaveStatus>({ state: "saved" });

  useEffect(() => {
    if (!personal) return; // a saved board is kept by its room; the personal board is not touched
    const storage = createIndexedDbStorage();
    const branchService = createBranchService(storage);
    const messages = useMessageStore.getState();
    let disposed = false;
    let saver: Autosaver | null = null;
    let unsubscribe: Array<() => void> = [];

    const onStatus = (next: SaveStatus) => {
      if (disposed) return;
      setStatus(next);
      if (next.state === "saved") messages.dismissTag("save");
      if (next.state === "error") {
        messages.show({
          kind: "error",
          tag: "save",
          text: `Couldn't save your board in this browser (${next.message}). Export it as a .makeit file so you don't lose it.`,
        });
      }
    };

    const start = () => {
      saver = createAutosaver({
        // the board is saved into the branch that is open (the main board unless the person forked)
        save: () => (inRoom() ? Promise.resolve() : useBranchStore.getState().saveOpen()),
        onStatus,
      });
      const markDirty = () => {
        if (!inRoom()) saver?.markDirty();
      };
      unsubscribe = [
        useSceneStore.subscribe((state, previous) => {
          if (state.elements !== previous.elements) markDirty();
        }),
        useViewportStore.subscribe((state, previous) => {
          if (state.viewport !== previous.viewport || state.gridEnabled !== previous.gridEnabled) {
            markDirty();
          }
        }),
        useUiStore.subscribe((state, previous) => {
          if (state.lastStyle !== previous.lastStyle) markDirty();
        }),
      ];
    };

    void (async () => {
      const activeId = await useBranchStore.getState().init(branchService, {
        refit: (elements) => refitTexts(elements, createTextMeasurer()),
      });
      if (disposed) return;
      if (roomIdFromSearch(window.location.search)) {
        // this page opens a room: its board comes from the room, and the personal board is not touched
        if (!disposed) start();
        return;
      }
      const loaded = await branchService.loadScene(activeId);
      if (disposed) return;
      if (loaded.status === "ok") {
        await ensureFontsLoaded(document.fonts); // so the text is measured with the real font
        if (disposed) return;
        restore(loaded);
      } else if (loaded.status === "broken") {
        await keepBackup(storage, loaded.raw);
        messages.show({
          kind: "error",
          tag: "restore",
          text: `Couldn't restore your saved board: ${loaded.error} A copy was kept in this browser as a backup.`,
        });
      } else if (loaded.status === "unavailable") {
        onStatus({ state: "error", message: loaded.message });
      }
      if (!disposed) start();
    })();

    const flush = () => void saver?.flush();
    const onHidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHidden);

    return () => {
      disposed = true;
      // going to another page of the app (not a reload) does not hide the page, so save what is waiting now
      void saver?.flush();
      saver?.dispose();
      unsubscribe.forEach((stop) => stop());
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [personal]);

  return status;
}
