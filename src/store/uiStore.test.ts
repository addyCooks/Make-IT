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
});
