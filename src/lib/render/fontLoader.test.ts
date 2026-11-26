import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureFontsLoaded } from "./fontLoader";

describe("ensureFontsLoaded", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks the browser to load the handwriting font, and says yes when it did", async () => {
    const load = vi.fn(async () => [{ family: "Kalam" }]);
    expect(await ensureFontsLoaded({ load })).toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
    expect((load.mock.calls[0] as unknown as [string])[0]).toMatch(/^\d+px "Kalam"/);
  });

  it("says no when the browser has no such font", async () => {
    expect(await ensureFontsLoaded({ load: async () => [] })).toBe(false);
  });

  it("says no, and does not throw, when loading fails", async () => {
    const load = vi.fn(() => Promise.reject(new Error("network")));
    expect(await ensureFontsLoaded({ load })).toBe(false);
  });

  it("says no when there is no font loading at all (an old browser, or no browser)", async () => {
    expect(await ensureFontsLoaded(undefined)).toBe(false);
  });

  it("stops waiting after the timeout, so a slow font never blocks the board", async () => {
    const load = vi.fn(() => new Promise<unknown[]>(() => {})); // never finishes
    const result = ensureFontsLoaded({ load }, { timeoutMs: 1500 });
    await vi.advanceTimersByTimeAsync(1499);
    let settled = false;
    void result.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(await result).toBe(false);
  });

  it("does not wait for the timeout when the font is quick", async () => {
    const result = ensureFontsLoaded({ load: async () => [{}] }, { timeoutMs: 60_000 });
    expect(await result).toBe(true);
    expect(vi.getTimerCount()).toBe(0); // the timer was cleaned up
  });
});
