import { beforeEach, describe, expect, it } from "vitest";
import { initialCodeState, useCodeStore } from "./codeStore";

beforeEach(() => {
  useCodeStore.setState(initialCodeState);
});

describe("codeStore", () => {
  it("starts closed, reading an ER diagram, showing the SQL", () => {
    const state = useCodeStore.getState();
    expect(state.open).toBe(false);
    expect(state.mode).toBe("er");
    expect(state.tab).toBe("sql");
    expect(state.file).toBeNull();
  });

  it("opens, closes and toggles", () => {
    useCodeStore.getState().toggle();
    expect(useCodeStore.getState().open).toBe(true);
    useCodeStore.getState().toggle();
    expect(useCodeStore.getState().open).toBe(false);
    useCodeStore.getState().setOpen(true);
    expect(useCodeStore.getState().open).toBe(true);
    useCodeStore.getState().setOpen(false);
    expect(useCodeStore.getState().open).toBe(false);
  });

  it("changes the mode, and forgets the file that was chosen in the other mode", () => {
    useCodeStore.getState().selectFile("components/App/App.tsx");
    useCodeStore.getState().setMode("components");
    expect(useCodeStore.getState().mode).toBe("components");
    expect(useCodeStore.getState().file).toBeNull();
  });

  it("keeps the file when the same mode is chosen again", () => {
    useCodeStore.getState().setMode("components");
    useCodeStore.getState().selectFile("components/App/App.tsx");
    useCodeStore.getState().setMode("components");
    expect(useCodeStore.getState().file).toBe("components/App/App.tsx");
  });

  it("chooses between the SQL and the Prisma schema", () => {
    useCodeStore.getState().setTab("prisma");
    expect(useCodeStore.getState().tab).toBe("prisma");
  });

  it("chooses a file, and none", () => {
    useCodeStore.getState().selectFile("components/App/App.tsx");
    expect(useCodeStore.getState().file).toBe("components/App/App.tsx");
    useCodeStore.getState().selectFile(null);
    expect(useCodeStore.getState().file).toBeNull();
  });
});
