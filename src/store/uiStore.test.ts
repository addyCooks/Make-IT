import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_STYLE } from "@/lib/style/properties";
import { initialAccessState, useAccessStore } from "./accessStore";
import { initialUiState, useUiStore } from "./uiStore";

describe("uiStore", () => {
  beforeEach(() => {
    useUiStore.setState(initialUiState);
    useAccessStore.setState(initialAccessState);
  });

  describe("for a viewer of a saved board", () => {
    beforeEach(() => useAccessStore.getState().setRole("viewer"));

    it("can pick the selection and hand tools only", () => {
      useUiStore.getState().setActiveTool("hand");
      expect(useUiStore.getState().activeTool).toBe("hand");
      useUiStore.getState().setActiveTool("select");
      for (const tool of [
        "rectangle",
        "diamond",
        "ellipse",
        "line",
        "arrow",
        "pen",
        "text",
      ] as const) {
        useUiStore.getState().setActiveTool(tool);
        expect(useUiStore.getState().activeTool).toBe("select");
      }
    });

    it("can not start typing text", () => {
      useUiStore.getState().startTextEditing({ elementId: null, x: 0, y: 0, initialText: "" });
      expect(useUiStore.getState().textEditing).toBeNull();
    });

    it("can draw again as an editor", () => {
      useAccessStore.getState().setRole("editor");
      useUiStore.getState().setActiveTool("rectangle");
      expect(useUiStore.getState().activeTool).toBe("rectangle");
    });
  });

  it("starts with the select tool", () => {
    expect(useUiStore.getState().activeTool).toBe("select");
  });

  it("changes the active tool", () => {
    useUiStore.getState().setActiveTool("rectangle");
    expect(useUiStore.getState().activeTool).toBe("rectangle");
  });

  it("goes back to the select tool", () => {
    useUiStore.getState().setActiveTool("arrow");
    useUiStore.getState().resetTool();
    expect(useUiStore.getState().activeTool).toBe("select");
  });

  describe("selection", () => {
    it("starts with nothing selected and no selection box", () => {
      expect(useUiStore.getState().selectedIds).toEqual([]);
      expect(useUiStore.getState().selectionBox).toBeNull();
    });

    it("remembers which elements are selected", () => {
      useUiStore.getState().setSelection(["a", "b"]);
      expect(useUiStore.getState().selectedIds).toEqual(["a", "b"]);
    });

    it("replaces the earlier selection", () => {
      useUiStore.getState().setSelection(["a", "b"]);
      useUiStore.getState().setSelection(["c"]);
      expect(useUiStore.getState().selectedIds).toEqual(["c"]);
    });

    it("clears the selection", () => {
      useUiStore.getState().setSelection(["a"]);
      useUiStore.getState().clearSelection();
      expect(useUiStore.getState().selectedIds).toEqual([]);
    });

    it("does not wake anything up when the selection is set to what it already is", () => {
      useUiStore.getState().setSelection(["a", "b"]);
      const before = useUiStore.getState().selectedIds;
      useUiStore.getState().setSelection(["a", "b"]);
      expect(useUiStore.getState().selectedIds).toBe(before);
      useUiStore.getState().clearSelection();
      const empty = useUiStore.getState().selectedIds;
      useUiStore.getState().clearSelection();
      expect(useUiStore.getState().selectedIds).toBe(empty);
    });

    it("is cleared when a drawing tool is picked, but not when Selection is picked", () => {
      useUiStore.getState().setSelection(["a"]);
      useUiStore.getState().setActiveTool("select");
      expect(useUiStore.getState().selectedIds).toEqual(["a"]);
      useUiStore.getState().setActiveTool("rectangle");
      expect(useUiStore.getState().selectedIds).toEqual([]);
    });

    it("is cleared when the hand tool is picked, but resetTool keeps it", () => {
      useUiStore.getState().setSelection(["a"]);
      useUiStore.getState().setActiveTool("hand");
      expect(useUiStore.getState().selectedIds).toEqual([]);
      useUiStore.getState().setSelection(["b"]);
      useUiStore.getState().resetTool();
      expect(useUiStore.getState().selectedIds).toEqual(["b"]);
    });

    it("remembers the box being dragged to select, and forgets it again", () => {
      useUiStore.getState().setSelectionBox({ x: 1, y: 2, width: 30, height: 40 });
      expect(useUiStore.getState().selectionBox).toEqual({ x: 1, y: 2, width: 30, height: 40 });
      useUiStore.getState().setSelectionBox(null);
      expect(useUiStore.getState().selectionBox).toBeNull();
    });
  });

  describe("dialogs", () => {
    it("starts with no dialog open", () => {
      expect(useUiStore.getState().dialog).toBeNull();
    });

    it("opens a dialog, and closes it", () => {
      useUiStore.getState().openDialog("export");
      expect(useUiStore.getState().dialog).toBe("export");
      useUiStore.getState().closeDialog();
      expect(useUiStore.getState().dialog).toBeNull();
    });

    it("shows one dialog at a time: opening another replaces the first", () => {
      useUiStore.getState().openDialog("export");
      useUiStore.getState().openDialog("clear");
      expect(useUiStore.getState().dialog).toBe("clear");
    });
  });

  describe("last used style", () => {
    it("starts as the default style", () => {
      expect(useUiStore.getState().lastStyle).toEqual(DEFAULT_STYLE);
    });

    it("remembers the settings that were changed and keeps the others", () => {
      useUiStore.getState().setLastStyle({ strokeColor: "#e03131", strokeWidth: 4 });
      expect(useUiStore.getState().lastStyle).toEqual({
        ...DEFAULT_STYLE,
        strokeColor: "#e03131",
        strokeWidth: 4,
      });
      useUiStore.getState().setLastStyle({ opacity: 50 });
      expect(useUiStore.getState().lastStyle).toMatchObject({
        strokeColor: "#e03131",
        strokeWidth: 4,
        opacity: 50,
      });
    });

    it("does not wake anything up when nothing really changes", () => {
      const before = useUiStore.getState().lastStyle;
      useUiStore.getState().setLastStyle({ strokeColor: DEFAULT_STYLE.strokeColor });
      useUiStore.getState().setLastStyle({});
      expect(useUiStore.getState().lastStyle).toBe(before);
    });

    it("is not changed by picking a tool or by the selection", () => {
      useUiStore.getState().setLastStyle({ roughness: 2 });
      useUiStore.getState().setActiveTool("ellipse");
      useUiStore.getState().setSelection(["a"]);
      expect(useUiStore.getState().lastStyle.roughness).toBe(2);
    });
  });

  describe("text editing", () => {
    it("starts with no text being edited", () => {
      expect(useUiStore.getState().textEditing).toBeNull();
    });

    it("remembers which text is being edited and where it is", () => {
      useUiStore.getState().startTextEditing({ elementId: "t1", x: 10, y: 20, initialText: "hi" });
      expect(useUiStore.getState().textEditing).toEqual({
        elementId: "t1",
        x: 10,
        y: 20,
        initialText: "hi",
      });
    });

    it("can be about a brand-new text that has no element yet", () => {
      useUiStore.getState().startTextEditing({ elementId: null, x: 5, y: 6, initialText: "" });
      expect(useUiStore.getState().textEditing?.elementId).toBeNull();
    });

    it("forgets it when editing stops", () => {
      useUiStore.getState().startTextEditing({ elementId: null, x: 0, y: 0, initialText: "" });
      useUiStore.getState().stopTextEditing();
      expect(useUiStore.getState().textEditing).toBeNull();
    });

    it("does not change the tool by itself", () => {
      useUiStore.getState().setActiveTool("text");
      useUiStore.getState().startTextEditing({ elementId: null, x: 0, y: 0, initialText: "" });
      useUiStore.getState().stopTextEditing();
      expect(useUiStore.getState().activeTool).toBe("text");
    });
  });
});
