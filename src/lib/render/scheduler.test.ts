import { describe, expect, it, vi } from "vitest";
import { createRenderScheduler } from "./scheduler";

/** A fake version of requestAnimationFrame that we control by hand. */
function createFakeFrames() {
  let nextId = 1;
  const callbacks = new Map<number, () => void>();
  return {
    schedule: (callback: () => void) => {
      const id = nextId++;
      callbacks.set(id, callback);
      return id;
    },
    cancel: (id: number) => {
      callbacks.delete(id);
    },
    /** How many frames are waiting to run. */
    get waiting() {
      return callbacks.size;
    },
    /** Pretends the browser is ready to paint the next frame. */
    runFrame() {
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const callback of due) callback();
    },
  };
}

function setup() {
  const frames = createFakeFrames();
  const draw = vi.fn();
  const scheduler = createRenderScheduler(draw, frames.schedule, frames.cancel);
  return { frames, draw, scheduler };
}

describe("createRenderScheduler", () => {
  it("does nothing until a redraw is requested", () => {
    const { frames, draw } = setup();
    expect(frames.waiting).toBe(0);
    frames.runFrame();
    expect(draw).not.toHaveBeenCalled();
  });

  it("draws once, on the next frame, after a request", () => {
    const { frames, draw, scheduler } = setup();
    scheduler.requestRender();
    expect(draw).not.toHaveBeenCalled(); // it waits for the browser's next frame
    frames.runFrame();
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it("merges many requests before a frame into one draw", () => {
    const { frames, draw, scheduler } = setup();
    scheduler.requestRender();
    scheduler.requestRender();
    scheduler.requestRender();
    expect(frames.waiting).toBe(1);
    frames.runFrame();
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it("goes idle after drawing: no more frames until the next request", () => {
    const { frames, draw, scheduler } = setup();
    scheduler.requestRender();
    frames.runFrame();
    expect(frames.waiting).toBe(0);
    frames.runFrame();
    frames.runFrame();
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it("draws again when something changes after a frame", () => {
    const { frames, draw, scheduler } = setup();
    scheduler.requestRender();
    frames.runFrame();
    scheduler.requestRender();
    frames.runFrame();
    expect(draw).toHaveBeenCalledTimes(2);
  });

  it("allows a request made while drawing (for example an animation) to schedule another frame", () => {
    const frames = createFakeFrames();
    let remaining = 2;
    const holder: { scheduler?: ReturnType<typeof createRenderScheduler> } = {};
    const draw = vi.fn(() => {
      remaining -= 1;
      if (remaining > 0) holder.scheduler?.requestRender();
    });
    holder.scheduler = createRenderScheduler(draw, frames.schedule, frames.cancel);

    holder.scheduler.requestRender();
    frames.runFrame();
    expect(frames.waiting).toBe(1);
    frames.runFrame();
    expect(draw).toHaveBeenCalledTimes(2);
    expect(frames.waiting).toBe(0);
  });

  it("reports whether a redraw is waiting", () => {
    const { frames, scheduler } = setup();
    expect(scheduler.isPending).toBe(false);
    scheduler.requestRender();
    expect(scheduler.isPending).toBe(true);
    frames.runFrame();
    expect(scheduler.isPending).toBe(false);
  });

  it("cancel drops a waiting redraw, and later requests still work", () => {
    const { frames, draw, scheduler } = setup();
    scheduler.requestRender();
    scheduler.cancel();
    expect(scheduler.isPending).toBe(false);
    frames.runFrame();
    expect(draw).not.toHaveBeenCalled();

    scheduler.requestRender();
    frames.runFrame();
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it("cancel with nothing waiting is harmless", () => {
    const { scheduler } = setup();
    expect(() => scheduler.cancel()).not.toThrow();
  });

  it("keeps working after a draw throws an error", () => {
    const frames = createFakeFrames();
    const draw = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error("boom");
      })
      .mockImplementation(() => undefined);
    const scheduler = createRenderScheduler(draw, frames.schedule, frames.cancel);

    scheduler.requestRender();
    expect(() => frames.runFrame()).toThrow("boom");
    expect(scheduler.isPending).toBe(false);

    scheduler.requestRender();
    frames.runFrame();
    expect(draw).toHaveBeenCalledTimes(2);
  });
});
