import { describe, expect, it, vi } from "vitest";
import { createFrameThrottle } from "./frameThrottle";

/** A pretend browser that only runs a waiting frame callback when the test says a frame has come. */
function fakeFrames() {
  const waiting = new Map<number, () => void>();
  let next = 1;
  return {
    schedule: (callback: () => void) => {
      const id = next++;
      waiting.set(id, callback);
      return id;
    },
    cancel: (id: number) => void waiting.delete(id),
    frame: () => {
      const callbacks = [...waiting.values()];
      waiting.clear();
      callbacks.forEach((callback) => callback());
    },
    get waiting() {
      return waiting.size;
    },
  };
}

describe("createFrameThrottle", () => {
  it("runs the first call at once, so nothing is slower than before", () => {
    const frames = fakeFrames();
    const run = vi.fn();
    const throttle = createFrameThrottle(run, frames.schedule, frames.cancel);
    throttle.call(1);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith(1);
  });

  it("holds back the calls that come in the same frame and runs only the latest at the next frame", () => {
    const frames = fakeFrames();
    const run = vi.fn();
    const throttle = createFrameThrottle(run, frames.schedule, frames.cancel);
    throttle.call(1);
    throttle.call(2);
    throttle.call(3);
    throttle.call(4);
    expect(run.mock.calls).toEqual([[1]]);
    frames.frame();
    expect(run.mock.calls).toEqual([[1], [4]]);
  });

  it("runs the next call at once after a frame with nothing waiting", () => {
    const frames = fakeFrames();
    const run = vi.fn();
    const throttle = createFrameThrottle(run, frames.schedule, frames.cancel);
    throttle.call("a");
    frames.frame(); // nothing came in during the frame
    throttle.call("b");
    expect(run.mock.calls).toEqual([["a"], ["b"]]);
  });

  it("never runs more than once per frame, however many calls come in", () => {
    const frames = fakeFrames();
    const run = vi.fn();
    const throttle = createFrameThrottle(run, frames.schedule, frames.cancel);
    for (let frame = 0; frame < 5; frame++) {
      for (let i = 0; i < 100; i++) throttle.call(frame * 100 + i);
      frames.frame();
    }
    // the first call, then one call for each of the 5 frames
    expect(run).toHaveBeenCalledTimes(6);
  });

  it("asks for only one frame at a time", () => {
    const frames = fakeFrames();
    const throttle = createFrameThrottle(vi.fn(), frames.schedule, frames.cancel);
    for (let i = 0; i < 50; i++) throttle.call(i);
    expect(frames.waiting).toBe(1);
  });

  it("stops asking for frames when nothing is coming in any more", () => {
    const frames = fakeFrames();
    const throttle = createFrameThrottle(vi.fn(), frames.schedule, frames.cancel);
    throttle.call(1);
    throttle.call(2);
    frames.frame(); // runs 2 and waits one more frame
    expect(frames.waiting).toBe(1);
    frames.frame(); // nothing new: done
    expect(frames.waiting).toBe(0);
  });

  describe("flush (the pointer was let go: apply the last position right now)", () => {
    it("runs the waiting call at once, and it does not run again at the frame", () => {
      const frames = fakeFrames();
      const run = vi.fn();
      const throttle = createFrameThrottle(run, frames.schedule, frames.cancel);
      throttle.call("first");
      throttle.call("last");
      throttle.flush();
      expect(run.mock.calls).toEqual([["first"], ["last"]]);
      frames.frame();
      expect(run).toHaveBeenCalledTimes(2);
    });

    it("does nothing when nothing is waiting", () => {
      const frames = fakeFrames();
      const run = vi.fn();
      const throttle = createFrameThrottle(run, frames.schedule, frames.cancel);
      throttle.flush();
      throttle.call("only");
      throttle.flush();
      expect(run).toHaveBeenCalledTimes(1);
    });
  });

  describe("cancel", () => {
    it("throws the waiting call away and lets the next call run at once", () => {
      const frames = fakeFrames();
      const run = vi.fn();
      const throttle = createFrameThrottle(run, frames.schedule, frames.cancel);
      throttle.call(1);
      throttle.call(2);
      throttle.cancel();
      expect(throttle.pending).toBe(false);
      frames.frame();
      expect(run.mock.calls).toEqual([[1]]);
      throttle.call(3);
      expect(run.mock.calls).toEqual([[1], [3]]);
    });
  });

  it("says whether a call is waiting for a frame", () => {
    const frames = fakeFrames();
    const throttle = createFrameThrottle(vi.fn(), frames.schedule, frames.cancel);
    expect(throttle.pending).toBe(false);
    throttle.call(1);
    expect(throttle.pending).toBe(false); // the first one already ran
    throttle.call(2);
    expect(throttle.pending).toBe(true);
    frames.frame();
    expect(throttle.pending).toBe(false);
  });

  it("keeps working when the function it runs asks for another call", () => {
    const frames = fakeFrames();
    const seen: number[] = [];
    const throttle = createFrameThrottle(
      (n: number) => {
        seen.push(n);
        if (n < 3) throttle.call(n + 1);
      },
      frames.schedule,
      frames.cancel,
    );
    throttle.call(1);
    frames.frame();
    frames.frame();
    frames.frame();
    expect(seen).toEqual([1, 2, 3]);
  });
});
