/** Where saving stands, for showing to the person (or a test). */
export type SaveStatus =
  | { state: "saved" }
  | { state: "unsaved" }
  | { state: "saving" }
  | { state: "error"; message: string };

export interface AutosaveOptions {
  /** Writes the current board to storage. It is called with no arguments and reads the board itself. */
  save: () => Promise<void>;
  /** How long things must stay quiet before saving, in milliseconds. */
  delayMs?: number;
  /** Even when changes never stop (a long drag), save at least this often. */
  maxWaitMs?: number;
  onStatus?: (status: SaveStatus) => void;
}

export interface Autosaver {
  /** Something changed: save soon. */
  markDirty: () => void;
  /** Save right now if anything is unsaved, and wait until it is done (also used when the page is closing). */
  flush: () => Promise<void>;
  /** Stop for good: a save that is waiting is dropped. */
  dispose: () => void;
}

/**
 * Saves after changes without saving on every one: it waits until things go quiet (`delayMs`), but
 * never longer than `maxWaitMs` in all. Only one save runs at a time; a change during a save is
 * saved right after it. A failed save is reported and tried again at the next change.
 */
export function createAutosaver(options: AutosaveOptions): Autosaver {
  const delayMs = options.delayMs ?? 600;
  const maxWaitMs = options.maxWaitMs ?? 5000;

  let dirty = false;
  let saving = false;
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let firstDirtyAt: number | null = null;
  let current: Promise<void> | null = null;
  let lastState: SaveStatus["state"] | null = null;

  const emit = (status: SaveStatus) => {
    // the same state twice in a row is not news
    if (status.state === lastState && status.state !== "error") return;
    lastState = status.state;
    options.onStatus?.(status);
  };

  const clearTimer = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const run = (): Promise<void> => {
    clearTimer();
    if (disposed || saving || !dirty) return current ?? Promise.resolve();
    dirty = false;
    firstDirtyAt = null;
    saving = true;
    emit({ state: "saving" });

    current = (async () => {
      try {
        await options.save();
        if (!dirty) emit({ state: "saved" });
      } catch (error) {
        dirty = true; // not saved: the next change (or flush) tries again
        emit({ state: "error", message: error instanceof Error ? error.message : String(error) });
      } finally {
        saving = false;
        current = null;
        if (dirty && !disposed && lastState !== "error") schedule();
      }
    })();
    return current;
  };

  function schedule() {
    clearTimer();
    const elapsed = firstDirtyAt === null ? 0 : Date.now() - firstDirtyAt;
    const wait = Math.min(delayMs, Math.max(0, maxWaitMs - elapsed));
    timer = setTimeout(() => void run(), wait);
  }

  return {
    markDirty() {
      if (disposed) return;
      dirty = true;
      if (firstDirtyAt === null) firstDirtyAt = Date.now();
      emit({ state: "unsaved" });
      if (!saving) schedule(); // during a save, the end of the save schedules the next one
    },

    async flush() {
      clearTimer();
      if (current) await current;
      if (dirty) await run();
    },

    dispose() {
      disposed = true;
      clearTimer();
    },
  };
}
