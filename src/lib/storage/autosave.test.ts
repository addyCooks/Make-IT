import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutosaver, type SaveStatus } from "./autosave";

/** A save that stays "in flight" until the test lets it finish. */
function slowSave() {
  const finishers: Array<(error?: Error) => void> = [];
  const save = vi.fn(
    () =>
      new Promise<void>((resolve, reject) => {
        finishers.push((error) => (error ? reject(error) : resolve()));
      }),
  );
  return {
    save,
    finishFirst: (error?: Error) => finishers.shift()!(error),
    pending: () => finishers.length,
  };
}

describe("createAutosaver", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("saves once, a little after the last change", async () => {
    const save = vi.fn(async () => {});
    const saver = createAutosaver({ save, delayMs: 500 });
    saver.markDirty();
    vi.advanceTimersByTime(300);
    saver.markDirty(); // another change: the wait starts over
    vi.advanceTimersByTime(300);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("does not save when nothing changed", async () => {
    const save = vi.fn(async () => {});
    createAutosaver({ save, delayMs: 500 });
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).not.toHaveBeenCalled();
  });

  it("still saves now and then while changes keep coming (a long drag)", async () => {
    const save = vi.fn(async () => {});
    const saver = createAutosaver({ save, delayMs: 500, maxWaitMs: 3000 });
    for (let i = 0; i < 100; i++) {
      saver.markDirty();
      await vi.advanceTimersByTimeAsync(100); // a change every 100 ms: never quiet for 500 ms
    }
    expect(save.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(save.mock.calls.length).toBeLessThanOrEqual(4);
  });

  it("flush saves straight away, and only when something changed", async () => {
    const save = vi.fn(async () => {});
    const saver = createAutosaver({ save, delayMs: 500 });
    await saver.flush();
    expect(save).not.toHaveBeenCalled();
    saver.markDirty();
    await saver.flush();
    expect(save).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2000); // the waiting save is gone
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("never runs two saves at once: a change during a save is saved right after it", async () => {
    const { save, finishFirst, pending } = slowSave();
    const saver = createAutosaver({ save, delayMs: 100 });
    saver.markDirty();
    await vi.advanceTimersByTimeAsync(100);
    expect(save).toHaveBeenCalledTimes(1);

    saver.markDirty(); // while the first save is still going
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1); // waits for the first to finish
    finishFirst();
    await vi.advanceTimersByTimeAsync(100);
    expect(save).toHaveBeenCalledTimes(2);
    expect(pending()).toBe(1);
  });

  describe("status", () => {
    it("goes from unsaved to saving to saved", async () => {
      const { save, finishFirst } = slowSave();
      const statuses: SaveStatus[] = [];
      const saver = createAutosaver({ save, delayMs: 100, onStatus: (s) => statuses.push(s) });
      saver.markDirty();
      await vi.advanceTimersByTimeAsync(100);
      finishFirst();
      await vi.advanceTimersByTimeAsync(0);
      expect(statuses.map((s) => s.state)).toEqual(["unsaved", "saving", "saved"]);
    });

    it("reports an error with its message, and tries again on the next change", async () => {
      const { save, finishFirst } = slowSave();
      const statuses: SaveStatus[] = [];
      const saver = createAutosaver({ save, delayMs: 100, onStatus: (s) => statuses.push(s) });
      saver.markDirty();
      await vi.advanceTimersByTimeAsync(100);
      finishFirst(new Error("storage is full"));
      await vi.advanceTimersByTimeAsync(0);
      expect(statuses.at(-1)).toEqual({ state: "error", message: "storage is full" });

      saver.markDirty();
      await vi.advanceTimersByTimeAsync(100);
      expect(save).toHaveBeenCalledTimes(2);
    });

    it("says what went wrong even when the failure is not an Error", async () => {
      const save = vi.fn(() => Promise.reject("nope"));
      const statuses: SaveStatus[] = [];
      const saver = createAutosaver({ save, delayMs: 10, onStatus: (s) => statuses.push(s) });
      saver.markDirty();
      await vi.advanceTimersByTimeAsync(10);
      expect(statuses.at(-1)).toMatchObject({ state: "error" });
      expect(statuses.at(-1)).toHaveProperty("message");
    });
  });

  it("dispose cancels a save that is waiting", async () => {
    const save = vi.fn(async () => {});
    const saver = createAutosaver({ save, delayMs: 500 });
    saver.markDirty();
    saver.dispose();
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).not.toHaveBeenCalled();
  });
});
