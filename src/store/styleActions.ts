import { shuffleFills } from "@/lib/style/randomFill";
import { styleChanges, type StyleChange } from "@/lib/style/properties";
import { useHistoryStore } from "./historyStore";
import { useSceneStore } from "./sceneStore";
import { useUiStore } from "./uiStore";

/**
 * A style setting was chosen in the properties panel. It is remembered for the next shape, and
 * applied to every selected element it makes sense for, as one undo step. (Quick changes of the
 * opacity slider are joined into one step.) With nothing selected only the remembered style changes.
 * Choosing a background colour also switches the random fill off: the next shapes take that colour.
 * `measure` tells how wide a piece of text is in a CSS font, so text boxes can fit a new font.
 */
export function applyStyle(
  change: StyleChange,
  measure: (text: string, font: string) => number,
): void {
  const ui = useUiStore.getState();
  ui.setLastStyle(change);
  if (change.backgroundColor !== undefined) ui.setRandomFill(false);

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

/**
 * The Random swatch: new shapes get random pastel fills again, and every selected shape that can have a fill gets a new
 * pastel of its own (neighbours never match). It is one undo step. With nothing selected only the setting changes.
 * `random` is Math.random; tests give their own.
 */
export function applyRandomFill(random: () => number = Math.random): void {
  const ui = useUiStore.getState();
  ui.setRandomFill(true);

  const chosen = new Set(ui.selectedIds);
  const selected = useSceneStore
    .getState()
    .elements.filter((element) => !element.isDeleted && chosen.has(element.id));
  const { patches, last } = shuffleFills(selected, random, ui.lastPastel);
  if (patches.length === 0) return;

  ui.rememberPastel(last);
  useHistoryStore.getState().batch(() => useSceneStore.getState().updateElements(patches));
}
