import type { ElementType, SceneElement } from "@/lib/elements/types";

/**
 * How a new shape or note arrives on the board. Two kinds:
 * - "pop": starts small and see-through, grows a little too big, then settles (notes and text);
 * - "settle": starts a touch too big and shrinks into place (boxes, diamonds and ellipses).
 * Strokes and lines do not animate: a stroke that twitches when you lift the pen feels wrong.
 */
export type AppearKind = "pop" | "settle";

/** How a thing looks at one moment of its arrival: scaled around its middle, and this solid. */
export interface AppearLook {
  scale: number;
  /** 0 (invisible) to 1 (solid); multiplied with the element's own opacity. */
  opacity: number;
}

export const POP_MS = 280;
export const SETTLE_MS = 200;

const POP_FROM = 0.6;
const SETTLE_FROM = 1.05;
/** The pop is fully solid after this share of its time. */
const POP_SOLID_AT = 0.4;

/** Eases out and swings past the end a little before coming back: the "pop". */
export function easeOutBack(t: number): number {
  if (t <= 0) return 0; // exactly, not "almost": the arithmetic below leaves a speck of rounding at the ends
  if (t >= 1) return 1;
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/** Eases out without any overshoot: fast at first, then slowing to a stop. */
export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function appearKind(type: ElementType): AppearKind | null {
  switch (type) {
    case "sticky":
    case "text":
      return "pop";
    case "rectangle":
    case "diamond":
    case "ellipse":
      return "settle";
    default:
      return null;
  }
}

/** The look `elapsedMs` after the start, or null once the arrival is over. */
export function appearLook(kind: AppearKind, elapsedMs: number): AppearLook | null {
  const duration = kind === "pop" ? POP_MS : SETTLE_MS;
  if (elapsedMs >= duration) return null;
  const t = Math.max(0, elapsedMs) / duration;
  if (kind === "pop") {
    return {
      scale: POP_FROM + (1 - POP_FROM) * easeOutBack(t),
      opacity: Math.min(1, t / POP_SOLID_AT),
    };
  }
  return { scale: 1 + (SETTLE_FROM - 1) * (1 - easeOutCubic(t)), opacity: 1 };
}

export interface AppearTracker {
  /**
   * Tell it the scene as it is now. Elements it has not seen before start to arrive, unless `quiet` is set:
   * then they are only remembered. (A note someone just typed was already on screen, in the editor, exactly
   * where it now sits, so it must not shrink and pop back in.)
   */
  update(elements: readonly SceneElement[], options?: { quiet?: boolean }): void;
  /** The look of everything that is still arriving, right now. Finished ones are forgotten. */
  looks(): ReadonlyMap<string, AppearLook>;
  /** True while something is still arriving, so the canvas must draw another frame. */
  isAnimating(): boolean;
}

export interface AppearTrackerDeps {
  now: () => number;
  /** True when the person asked for less motion: nothing arrives with an animation then. */
  reduced: () => boolean;
  /** More new elements than this at once (a load, a big paste) just appear, with no animation. */
  maxBurst?: number;
}

/**
 * Watches the list of elements and notices which are new, so the canvas can animate their arrival.
 * What is on the board the first time it looks is not new, and neither is a big crowd arriving at once.
 */
export function createAppearTracker(deps: AppearTrackerDeps): AppearTracker {
  const maxBurst = deps.maxBurst ?? 3;
  let known: Set<string> | null = null;
  const started = new Map<string, { kind: AppearKind; at: number }>();

  function looks(): ReadonlyMap<string, AppearLook> {
    const now = deps.now();
    const result = new Map<string, AppearLook>();
    for (const [id, { kind, at }] of started) {
      const look = appearLook(kind, now - at);
      if (look) result.set(id, look);
      else started.delete(id);
    }
    return result;
  }

  return {
    update(elements, options) {
      const live = new Set<string>();
      const fresh: SceneElement[] = [];
      for (const el of elements) {
        if (el.isDeleted) continue;
        live.add(el.id);
        if (known && !known.has(el.id)) fresh.push(el);
      }
      known = live;
      if (fresh.length === 0 || fresh.length > maxBurst || options?.quiet || deps.reduced()) return;
      const at = deps.now();
      for (const el of fresh) {
        const kind = appearKind(el.type);
        if (kind) started.set(el.id, { kind, at });
      }
    },
    looks,
    isAnimating: () => looks().size > 0,
  };
}
