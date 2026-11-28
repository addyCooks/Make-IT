import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import {
  THUMBNAIL_MAX_CHARS,
  THUMBNAIL_MAX_HEIGHT,
  THUMBNAIL_MAX_WIDTH,
  makeThumbnail,
  thumbnailScale,
} from "./thumbnail";

const rect = (x: number, y: number, width: number, height: number) =>
  createElement("rectangle", { id: `r-${x}-${y}`, x, y, width, height });

/** A pretend canvas: its picture is as long as the test says for each quality it is asked for. */
function fakeRenderer(sizeFor: (scale: number, quality: number) => number) {
  const calls: Array<{ scale: number; quality: number | null }> = [];
  return {
    calls,
    render: (scale: number) => {
      calls.push({ scale, quality: null });
      return {
        toDataURL: (_type: string, quality: number) => {
          calls[calls.length - 1].quality = quality;
          return "data:image/jpeg;base64," + "A".repeat(sizeFor(scale, quality));
        },
      };
    },
  };
}

describe("thumbnailScale", () => {
  it("never makes a small drawing bigger", () => {
    expect(thumbnailScale({ width: 100, height: 60 })).toBe(1);
  });

  it("shrinks a wide drawing to fit the width", () => {
    expect(thumbnailScale({ width: THUMBNAIL_MAX_WIDTH * 4, height: 100 })).toBeCloseTo(0.25);
  });

  it("shrinks a tall drawing to fit the height", () => {
    expect(thumbnailScale({ width: 100, height: THUMBNAIL_MAX_HEIGHT * 5 })).toBeCloseTo(0.2);
  });

  it("uses whichever side needs the most shrinking", () => {
    const scale = thumbnailScale({
      width: THUMBNAIL_MAX_WIDTH * 2,
      height: THUMBNAIL_MAX_HEIGHT * 10,
    });
    expect(scale).toBeCloseTo(0.1);
  });

  it("copes with a drawing that has no size", () => {
    expect(thumbnailScale({ width: 0, height: 0 })).toBe(1);
  });
});

describe("makeThumbnail", () => {
  it("is a small picture of the board as a data address", () => {
    const renderer = fakeRenderer(() => 5000);
    const picture = makeThumbnail([rect(0, 0, 200, 100)], renderer);
    expect(picture).toMatch(/^data:image\/jpeg;base64,A+$/);
    expect(renderer.calls).toHaveLength(1);
  });

  it("draws a big board shrunk to fit, not at full size", () => {
    const renderer = fakeRenderer(() => 1000);
    makeThumbnail([rect(0, 0, 5000, 3000)], renderer);
    expect(renderer.calls[0].scale).toBeLessThan(0.2);
  });

  it("is nothing for an empty board (there is nothing to look at)", () => {
    const renderer = fakeRenderer(() => 10);
    expect(makeThumbnail([], renderer)).toBeNull();
    expect(makeThumbnail([{ ...rect(0, 0, 10, 10), isDeleted: true }], renderer)).toBeNull();
    expect(renderer.calls).toHaveLength(0);
  });

  it("tries a smaller picture when the first one is too big for the database", () => {
    // the picture only fits once it is drawn at a smaller scale
    const renderer = fakeRenderer((scale, quality) =>
      scale > 0.4 || quality > 0.5 ? THUMBNAIL_MAX_CHARS * 2 : 1000,
    );
    const picture = makeThumbnail([rect(0, 0, 400, 250)], renderer);
    expect(picture).not.toBeNull();
    expect(picture!.length).toBeLessThanOrEqual(THUMBNAIL_MAX_CHARS);
    expect(renderer.calls.length).toBeGreaterThan(1);
  });

  it("gives up (null) when even the smallest try is too big, and never returns something over the limit", () => {
    const renderer = fakeRenderer(() => THUMBNAIL_MAX_CHARS * 2);
    expect(makeThumbnail([rect(0, 0, 400, 250)], renderer)).toBeNull();
    expect(renderer.calls.length).toBeGreaterThan(1);
  });

  it("is null when the browser could not make a canvas", () => {
    expect(makeThumbnail([rect(0, 0, 100, 100)], { render: () => null })).toBeNull();
  });

  it("stays well inside what the database accepts", () => {
    expect(THUMBNAIL_MAX_CHARS).toBeLessThan(200_000);
  });
});
