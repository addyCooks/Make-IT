import { describe, expect, it } from "vitest";
import { createElement, updateElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import {
  POP_MS,
  SETTLE_MS,
  appearKind,
  appearLook,
  createAppearTracker,
  easeOutBack,
  easeOutCubic,
} from "./appear";

const rect = (x = 0) => createElement("rectangle", { x, y: 0, width: 100, height: 60 });
const note = () => createElement("sticky", { x: 0, y: 0 });

function setup(options: { reduced?: boolean; maxBurst?: number } = {}) {
  let time = 1000;
  const tracker = createAppearTracker({
    now: () => time,
    reduced: () => options.reduced ?? false,
    maxBurst: options.maxBurst,
  });
  return {
    tracker,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

describe("easing", () => {
  it("easeOutBack starts at 0, ends at 1 and overshoots in between", () => {
    expect(easeOutBack(0)).toBeCloseTo(0, 5);
    expect(easeOutBack(1)).toBeCloseTo(1, 5);
    const peak = Math.max(...[0.3, 0.5, 0.6, 0.7, 0.8].map(easeOutBack));
    expect(peak).toBeGreaterThan(1.02);
  });

  it("easeOutCubic is 0 to 1, fast at first and without overshoot", () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
    expect(easeOutCubic(0.9)).toBeLessThanOrEqual(1);
  });
});

describe("appearKind", () => {
  it("notes and text pop; boxes settle; strokes and lines do not animate", () => {
    expect(appearKind("sticky")).toBe("pop");
    expect(appearKind("text")).toBe("pop");
    expect(appearKind("rectangle")).toBe("settle");
    expect(appearKind("diamond")).toBe("settle");
    expect(appearKind("ellipse")).toBe("settle");
    expect(appearKind("pen")).toBeNull();
    expect(appearKind("line")).toBeNull();
    expect(appearKind("arrow")).toBeNull();
  });
});

describe("appearLook", () => {
  it("a pop starts small and see-through, overshoots, and is over after POP_MS", () => {
    expect(appearLook("pop", 0)).toEqual({ scale: 0.6, opacity: 0 });
    expect(appearLook("pop", POP_MS)).toBeNull();
    const scales = [0.5, 0.6, 0.7, 0.8].map((t) => appearLook("pop", POP_MS * t)!.scale);
    expect(Math.max(...scales)).toBeGreaterThan(1);
  });

  it("a pop's opacity never goes down and is solid before the end", () => {
    let last = -1;
    for (let t = 0; t < POP_MS; t += 10) {
      const look = appearLook("pop", t)!;
      expect(look.opacity).toBeGreaterThanOrEqual(last);
      expect(look.opacity).toBeLessThanOrEqual(1);
      last = look.opacity;
    }
    expect(appearLook("pop", POP_MS * 0.6)!.opacity).toBe(1);
  });

  it("a settle shrinks from a little bigger back to normal and stays solid", () => {
    expect(appearLook("settle", 0)).toEqual({ scale: 1.05, opacity: 1 });
    expect(appearLook("settle", SETTLE_MS)).toBeNull();
    let last = Infinity;
    for (let t = 0; t < SETTLE_MS; t += 10) {
      const look = appearLook("settle", t)!;
      expect(look.scale).toBeLessThanOrEqual(last);
      expect(look.scale).toBeGreaterThanOrEqual(1);
      expect(look.opacity).toBe(1);
      last = look.scale;
    }
  });

  it("a time before the start counts as the start", () => {
    expect(appearLook("pop", -50)).toEqual({ scale: 0.6, opacity: 0 });
  });
});

describe("createAppearTracker", () => {
  it("does not animate what is already on the board the first time it looks", () => {
    const { tracker } = setup();
    tracker.update([rect(), note()]);
    expect(tracker.looks().size).toBe(0);
    expect(tracker.isAnimating()).toBe(false);
  });

  it("animates a new element and stops when its time is up", () => {
    const { tracker, advance } = setup();
    tracker.update([]);
    const fresh = note();
    tracker.update([fresh]);
    expect(tracker.isAnimating()).toBe(true);
    expect(tracker.looks().get(fresh.id)).toEqual({ scale: 0.6, opacity: 0 });

    advance(POP_MS / 2);
    expect(tracker.looks().get(fresh.id)!.scale).toBeGreaterThan(0.6);

    advance(POP_MS);
    expect(tracker.looks().size).toBe(0);
    expect(tracker.isAnimating()).toBe(false);
  });

  it("does not animate an element that only changed", () => {
    const { tracker } = setup();
    const first = rect();
    tracker.update([first]);
    tracker.update([updateElement(first, { x: 40 })]);
    expect(tracker.looks().size).toBe(0);
  });

  it("ignores deleted elements and animates one that comes back (undo)", () => {
    const { tracker } = setup();
    const gone = { ...rect(), isDeleted: true } as SceneElement;
    tracker.update([]);
    tracker.update([gone]);
    expect(tracker.looks().size).toBe(0);
    tracker.update([updateElement(gone, { isDeleted: false })]);
    expect(tracker.looks().has(gone.id)).toBe(true);
  });

  it("gives strokes and lines no animation but still remembers them", () => {
    const { tracker } = setup();
    tracker.update([]);
    const stroke = createElement("pen", { x: 0, y: 0 });
    tracker.update([stroke]);
    expect(tracker.looks().size).toBe(0);
    tracker.update([stroke, rect()]);
    expect(tracker.looks().size).toBe(1);
  });

  it("does not animate a crowd that arrives at once (a load, a paste of many, someone else's board)", () => {
    const { tracker } = setup({ maxBurst: 3 });
    tracker.update([]);
    tracker.update([rect(0), rect(1), rect(2), rect(3)]);
    expect(tracker.looks().size).toBe(0);
  });

  it("remembers a crowd, so the next single new element still animates", () => {
    const { tracker } = setup({ maxBurst: 3 });
    const crowd = [rect(0), rect(1), rect(2), rect(3)];
    tracker.update([]);
    tracker.update(crowd);
    const next = rect(9);
    tracker.update([...crowd, next]);
    expect([...tracker.looks().keys()]).toEqual([next.id]);
  });

  it("animates a small group that arrives together", () => {
    const { tracker } = setup({ maxBurst: 3 });
    tracker.update([]);
    tracker.update([rect(0), rect(1), rect(2)]);
    expect(tracker.looks().size).toBe(3);
  });

  it("lets new elements just appear when told to be quiet (a note the person typed right where it now sits)", () => {
    const { tracker } = setup();
    tracker.update([]);
    const typed = note();
    tracker.update([typed], { quiet: true });
    expect(tracker.looks().size).toBe(0);
    // and it is known from then on, so a later change does not make it pop
    tracker.update([updateElement(typed, { x: 5 })]);
    expect(tracker.looks().size).toBe(0);
  });

  it("never animates for someone who asked for less motion", () => {
    const { tracker } = setup({ reduced: true });
    tracker.update([]);
    tracker.update([note(), rect()]);
    expect(tracker.looks().size).toBe(0);
    expect(tracker.isAnimating()).toBe(false);
  });
});
