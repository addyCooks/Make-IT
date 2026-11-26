import { styleChanges, type StyleChange } from "@/lib/style/properties";
import { useHistoryStore } from "./historyStore";
import { useSceneStore } from "./sceneStore";
import { useUiStore } from "./uiStore";

/**
 * A style setting was chosen in the properties panel. It is remembered for the next shape, and
 * applied to every selected element it makes sense for, as one undo step. (Quick changes of the
 * opacity slider are joined into one step.) With nothing selected only the remembered style changes.
 * `measure` tells how wide a piece of text is in a CSS font, so text boxes can fit a new font.
 */
export function applyStyle(
  change: StyleChange,
  measure: (text: string, font: string) => number,
): void {
  const ui = useUiStore.getState();
  ui.setLastStyle(change);

  const chosen = new Set(ui.selectedIds);
  const selected = useSceneStore
    .getState()
    .elements.filter((element) => !element.isDeleted && chosen.has(element.id));
  const patches = styleChanges(selected, change, measure);
  if (patches.length === 0) return;

  const slider = "opacity" in change;
  useHistoryStore
    .getState()
    .batch(
      () => useSceneStore.getState().updateElements(patches),
      slider ? "style:opacity" : undefined,
    );
}
