import { serializeScene, type BoardAppState } from "@/lib/export/file";
import { useSceneStore } from "./sceneStore";
import { useUiStore } from "./uiStore";
import { useViewportStore } from "./viewportStore";

/** What a saved board remembers besides the drawing: where the view was, the grid, the style used last. */
export function currentAppState(): BoardAppState {
  const { viewport, gridEnabled } = useViewportStore.getState();
  const { lastStyle } = useUiStore.getState();
  return { viewport, gridEnabled, lastStyle };
}

/** The text to save for the board on screen: the drawing, plus the view and the style used last. */
export function currentBoardText(): string {
  return serializeScene(useSceneStore.getState().elements, { appState: currentAppState() });
}
