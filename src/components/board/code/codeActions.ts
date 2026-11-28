import { getCommonBounds } from "@/lib/elements/bounds";
import { createZip, type ZipFile } from "@/lib/export/zip";
import { revealBox } from "@/lib/geometry/reveal";
import { useMessageStore } from "@/store/messageStore";
import { useSceneStore } from "@/store/sceneStore";
import { useUiStore } from "@/store/uiStore";
import { useViewportStore } from "@/store/viewportStore";
import { download } from "../menu/exportActions";

/** How wide the code panel is, in pixels (it covers the right side of the board). */
export const PANEL_WIDTH = 416;

/** Puts text on the clipboard and says so (or says why not). */
export async function copyText(text: string): Promise<void> {
  const messages = useMessageStore.getState();
  try {
    await navigator.clipboard.writeText(text);
    messages.show({ kind: "info", text: "Copied to the clipboard." });
  } catch {
    messages.show({
      kind: "error",
      text: "Your browser did not allow copying. Select the code and press Ctrl+C instead.",
    });
  }
}

export function downloadText(text: string, fileName: string): void {
  download(new Blob([text], { type: "text/plain;charset=utf-8" }), fileName);
}

export function downloadZip(files: readonly ZipFile[], fileName: string): void {
  download(new Blob([createZip(files) as BlobPart], { type: "application/zip" }), fileName);
}

/** Selects the shapes a message is about and, when they are out of sight, moves the board to show them. */
export function selectAndShow(elementIds: readonly string[]): void {
  useUiStore.getState().setSelection(elementIds);
  const wanted = new Set(elementIds);
  const shapes = useSceneStore
    .getState()
    .elements.filter((element) => !element.isDeleted && wanted.has(element.id));
  const box = getCommonBounds(shapes);
  if (!box) return;
  const { viewport, setViewport } = useViewportStore.getState();
  const next = revealBox(viewport, box, {
    left: 0,
    top: 80, // under the bar at the top
    right: Math.max(window.innerWidth - PANEL_WIDTH - 16, 200),
    bottom: window.innerHeight - 16,
  });
  if (next !== viewport) setViewport(next);
}
