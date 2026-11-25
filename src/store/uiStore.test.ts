import { beforeEach, describe, expect, it } from "vitest";
import { initialUiState, useUiStore } from "./uiStore";

describe("uiStore", () => {
  beforeEach(() => {
    useUiStore.setState(initialUiState);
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
