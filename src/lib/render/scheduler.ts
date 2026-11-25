export interface RenderScheduler {
  /** Ask for a redraw. Many calls before the next frame still give only one draw. */
  requestRender(): void;
  /** Forget a redraw that has been asked for but has not happened yet. */
  cancel(): void;
  /** True while a redraw is waiting for the next frame. */
  readonly isPending: boolean;
}

type ScheduleFrame = (callback: () => void) => number;
type CancelFrame = (id: number) => void;

// These look up the browser functions only when called, so importing this file on the server is safe.
const browserSchedule: ScheduleFrame = (callback) => requestAnimationFrame(() => callback());
const browserCancel: CancelFrame = (id) => cancelAnimationFrame(id);

/**
 * Makes the canvas redraw only when something changed.
 *
 * Instead of drawing 60 times a second forever, the app calls `requestRender()` whenever the scene
 * or the viewport changes. The scheduler waits for the browser's next frame and draws once.
 * With no changes there are no frames, so an idle board uses no CPU.
 *
 * `schedule` and `cancelFrame` default to requestAnimationFrame / cancelAnimationFrame;
 * tests pass fakes so they can control time.
 */
export function createRenderScheduler(
  draw: () => void,
  schedule: ScheduleFrame = browserSchedule,
  cancelFrame: CancelFrame = browserCancel,
): RenderScheduler {
  let frameId: number | null = null;

  function onFrame(): void {
    // Clear this first: a draw that throws, or one that asks for another redraw, must still work.
    frameId = null;
    draw();
  }

  return {
    requestRender() {
      if (frameId !== null) return;
      frameId = schedule(onFrame);
    },
    cancel() {
      if (frameId === null) return;
      cancelFrame(frameId);
      frameId = null;
    },
    get isPending() {
      return frameId !== null;
    },
  };
}
