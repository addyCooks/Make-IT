"use client";

import { useEffect, useState } from "react";
import { can } from "@/lib/boards/permissions";
import { makeThumbnail } from "@/lib/boards/thumbnail";
import { renderToCanvas } from "@/lib/export/png";
import { createBrowserRenderer } from "@/lib/render/browserRenderer";
import { ensureFontsLoaded } from "@/lib/render/fontLoader";
import { useAccessStore } from "@/store/accessStore";
import { useSceneStore } from "@/store/sceneStore";
import type { SavedBoard } from "./useSavedBoardRoom";

/** How long the board must stay unchanged before its picture is made, in seconds. */
const QUIET_SECONDS = Number(process.env.NEXT_PUBLIC_THUMBNAIL_DELAY_SECONDS) || 5;
/** ...and the longest a picture is put off while the board keeps changing. */
const MAX_WAIT_SECONDS = 30;

/**
 * Keeps the picture the dashboard shows up to date: a little while after the board stops changing, a
 * small picture of it is made and saved (only for owners and editors; a viewer's change would be refused
 * anyway). Leaving the board makes the picture of what is waiting.
 */
export function useBoardThumbnail(saved: SavedBoard | null): void {
  const [opened] = useState(() => saved);

  useEffect(() => {
    if (!opened) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let firstChange = 0;

    const generate = async () => {
      timer = null;
      firstChange = 0;
      if (!can(useAccessStore.getState().role ?? opened.role, "setThumbnail")) return;
      const elements = useSceneStore.getState().elements;
      await ensureFontsLoaded(document.fonts); // text is drawn with the font only once it has loaded
      const picture = makeThumbnail(elements, {
        render: (scale) => {
          const result = renderToCanvas(
            elements,
            { background: true, theme: "light", scale },
            {
              createCanvas: (width, height) => {
                const canvas = document.createElement("canvas");
                canvas.width = width;
                canvas.height = height;
                return canvas;
              },
              createRenderer: createBrowserRenderer,
            },
          );
          return result.ok ? result.canvas : null;
        },
      });
      if (picture) await opened.api.setThumbnail(opened.board.id, picture).catch(() => {});
    };

    const schedule = () => {
      if (timer) clearTimeout(timer);
      const waited = Date.now() - firstChange;
      const wait = Math.min(QUIET_SECONDS * 1000, Math.max(0, MAX_WAIT_SECONDS * 1000 - waited));
      timer = setTimeout(() => void generate(), wait);
    };

    const stopWatching = useSceneStore.subscribe((state, previous) => {
      if (state.elements === previous.elements) return;
      if (firstChange === 0) firstChange = Date.now();
      schedule();
    });

    return () => {
      stopWatching();
      if (timer) {
        clearTimeout(timer);
        void generate(); // leaving: make the picture of what is waiting
      }
    };
  }, [opened]);
}
