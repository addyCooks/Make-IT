import { describe, expect, it } from "vitest";
import { interpretWheel, pinchChange, type WheelInput } from "./gestures";
import { wheelZoomFactor } from "./zoom";

const wheel = (over: Partial<WheelInput>): WheelInput => ({
  deltaX: 0,
  deltaY: 0,
  deltaMode: 0,
  ctrlKey: false,
  metaKey: false,
  ...over,
});

describe("interpretWheel", () => {
  it("pans on a plain scroll: scrolling down moves the content up", () => {
    expect(interpretWheel(wheel({ deltaY: 100 }))).toEqual({ type: "pan", dx: 0, dy: -100 });
  });

  it("pans sideways with a horizontal scroll (trackpad)", () => {
    expect(interpretWheel(wheel({ deltaX: 30, deltaY: -10 }))).toEqual({
      type: "pan",
      dx: -30,
      dy: 10,
    });
  });

  it("zooms with Ctrl + wheel (also what a trackpad pinch sends)", () => {
    expect(interpretWheel(wheel({ deltaY: -100, ctrlKey: true }))).toEqual({
      type: "zoom",
      factor: wheelZoomFactor(-100),
    });
  });

  it("zooms with Cmd + wheel (Mac)", () => {
    const action = interpretWheel(wheel({ deltaY: 100, metaKey: true }));
    expect(action).toEqual({ type: "zoom", factor: wheelZoomFactor(100) });
  });

  it("converts line-based wheels (deltaMode 1) to pixels", () => {
    expect(interpretWheel(wheel({ deltaY: 3, deltaMode: 1 }))).toEqual({
      type: "pan",
      dx: 0,
      dy: -48,
    });
  });

  it("converts page-based wheels (deltaMode 2) to pixels using the page size", () => {
    expect(interpretWheel(wheel({ deltaY: 1, deltaMode: 2 }), 600)).toEqual({
      type: "pan",
      dx: 0,
      dy: -600,
    });
  });
});

describe("pinchChange", () => {
  const pair = (ax: number, ay: number, bx: number, by: number) => ({
    a: { x: ax, y: ay },
    b: { x: bx, y: by },
  });

  it("zooms in when the fingers spread apart", () => {
    const change = pinchChange(pair(100, 100, 200, 100), pair(50, 100, 250, 100));
    expect(change?.factor).toBe(2);
  });

  it("zooms out when the fingers come together", () => {
    const change = pinchChange(pair(0, 0, 200, 0), pair(50, 0, 150, 0));
    expect(change?.factor).toBe(0.5);
  });

  it("zooms around where the fingers were, without panning, when they stay centred", () => {
    const change = pinchChange(pair(100, 100, 200, 100), pair(50, 100, 250, 100));
    expect(change?.anchor).toEqual({ x: 150, y: 100 });
    expect(change?.pan).toEqual({ dx: 0, dy: 0 });
  });

  it("pans when both fingers move together", () => {
    const change = pinchChange(pair(100, 100, 200, 100), pair(110, 105, 210, 105));
    expect(change?.factor).toBe(1);
    expect(change?.pan).toEqual({ dx: 10, dy: 5 });
  });

  it("does nothing when the fingers started on the same spot", () => {
    expect(pinchChange(pair(10, 10, 10, 10), pair(0, 0, 50, 50))).toBeNull();
  });

  it("does nothing when the fingers end on the same spot (it would zoom to nothing)", () => {
    expect(pinchChange(pair(0, 0, 50, 50), pair(20, 20, 20, 20))).toBeNull();
  });
});
