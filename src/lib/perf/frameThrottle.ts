type ScheduleFrame = (callback: () => void) => number;
type CancelFrame = (id: number) => void;

// These look up the browser functions only when called, so importing this file on the server is safe.
const browserSchedule: ScheduleFrame = (callback) => requestAnimationFrame(() => callback());
const browserCancel: CancelFrame = (id) => cancelAnimationFrame(id);

export interface FrameThrottle<A extends unknown[]> {
  /** Ask for the work to be done with these arguments (right now, or at the next frame). */
  call: (...args: A) => void;
  /** Run the waiting call right now (if there is one), for example when the pointer is let go. */
  flush: () => void;
  /** Forget the waiting call. */
  cancel: () => void;
  /** True while a call is waiting for the next frame. */
  readonly pending: boolean;
}

/**
 * Makes sure expensive work happens at most once per animation frame. A mouse can send hundreds of
 * move events a second, but the screen only shows 60 frames: doing the work for every event only
 * makes the board lag.
 *
 * The first call runs at once (so a normal mouse feels exactly as before). Calls that come in
 * before the next frame are replaced by the latest one, which runs at the next frame, with the
 * newest position. After a frame in which nothing came in, the next call is "first" again.
 *
 * `schedule` and `cancelFrame` default to requestAnimationFrame and cancelAnimationFrame; tests pass
 * fakes so they decide when a frame comes.
 */
export function createFrameThrottle<A extends unknown[]>(
  run: (...args: A) => void,
  schedule: ScheduleFrame = browserSchedule,
  cancelFrame: CancelFrame = browserCancel,
): FrameThrottle<A> {
  let latest: A | null = null;
  let frameId: number | null = null;
  /** True from a call that ran at once until a whole frame has passed with nothing new. */
  let cooling = false;

  const onFrame = () => {
    frameId = null;
    const args = latest;
    latest = null;
    if (!args) {
      cooling = false;
      return;
    }
    frameId = schedule(onFrame); // stay careful for one more frame
    run(...args);
  };

  return {
    call(...args) {
      if (cooling) {
        latest = args;
        return;
      }
      cooling = true;
      frameId = schedule(onFrame);
      run(...args);
    },
    flush() {
      const args = latest;
      latest = null;
      if (args) run(...args);
    },
    cancel() {
      if (frameId !== null) cancelFrame(frameId);
      frameId = null;
      latest = null;
      cooling = false;
    },
    get pending() {
      return latest !== null;
    },
  };
}
