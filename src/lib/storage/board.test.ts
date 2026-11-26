import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { serializeScene } from "@/lib/export/file";
import {
  BACKUP_KEY,
  CURRENT_KEY,
  createMemoryStorage,
  keepBackup,
  loadSavedBoard,
  saveBoard,
  type BoardStorage,
} from "./board";

const rect = createElement("rectangle", { id: "a", x: 1, y: 2, width: 30, height: 40 });

/** A storage that always fails, like a browser that blocks storage. */
const brokenStorage = (message: string): BoardStorage => ({
  read: () => Promise.reject(new Error(message)),
  write: () => Promise.reject(new Error(message)),
  remove: () => Promise.reject(new Error(message)),
});

describe("createMemoryStorage", () => {
  it("keeps text by key, and forgets it when removed", async () => {
    const storage = createMemoryStorage();
    expect(await storage.read("k")).toBeNull();
    await storage.write("k", "hello");
    expect(await storage.read("k")).toBe("hello");
    await storage.remove("k");
    expect(await storage.read("k")).toBeNull();
  });
});

describe("saveBoard and loadSavedBoard", () => {
  it("says the board is empty when nothing was saved", async () => {
    expect(await loadSavedBoard(createMemoryStorage())).toEqual({ status: "empty" });
  });

  it("gives back what was saved: elements and the view", async () => {
    const storage = createMemoryStorage();
    await saveBoard(
      storage,
      serializeScene([rect], {
        appState: { viewport: { x: 5, y: 6, zoom: 2 }, gridEnabled: false },
      }),
    );
    const loaded = await loadSavedBoard(storage);
    expect(loaded).toMatchObject({
      status: "ok",
      elements: [rect],
      appState: { viewport: { x: 5, y: 6, zoom: 2 }, gridEnabled: false },
    });
  });

  it("saves under the current-board key", async () => {
    const storage = createMemoryStorage();
    await saveBoard(storage, "text");
    expect(await storage.read(CURRENT_KEY)).toBe("text");
  });

  it("reports a saved board that cannot be read, and hands back its text so it can be kept", async () => {
    const storage = createMemoryStorage();
    await storage.write(CURRENT_KEY, '{"type":"rea","version":99,"elements":[]}');
    const loaded = await loadSavedBoard(storage);
    expect(loaded.status).toBe("broken");
    if (loaded.status !== "broken") return;
    expect(loaded.error).toMatch(/newer version/i);
    expect(loaded.raw).toContain('"version":99');
  });

  it("reports storage that cannot be read at all, without throwing", async () => {
    const loaded = await loadSavedBoard(brokenStorage("blocked"));
    expect(loaded).toEqual({ status: "unavailable", message: "blocked" });
  });
});

describe("keepBackup", () => {
  it("stores a copy of a board that could not be restored, under its own key", async () => {
    const storage = createMemoryStorage();
    await keepBackup(storage, "damaged text");
    expect(await storage.read(BACKUP_KEY)).toBe("damaged text");
    expect(await storage.read(CURRENT_KEY)).toBeNull();
  });

  it("does not throw when storage is blocked", async () => {
    await expect(keepBackup(brokenStorage("blocked"), "x")).resolves.toBeUndefined();
  });
});
