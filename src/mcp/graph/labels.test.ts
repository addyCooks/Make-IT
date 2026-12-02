import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { arrowLabelCorner } from "./arrows";
import { obstaclesFor, placeArrowLabel, type Obstacles } from "./labels";
import { segmentTouchesBox, type Spot } from "./layout";

const line: Spot[] = [
  { x: 0, y: 0 },
  { x: 300, y: 0 },
];
const size = { width: 80, height: 20 };
const none: Obstacles = { boxes: [], words: [], paths: [] };
const rectAt = (corner: Spot) => ({ ...corner, ...size });
const middleOf = (corner: Spot) => ({
  x: corner.x + size.width / 2,
  y: corner.y + size.height / 2,
});

describe("placeArrowLabel", () => {
  it("puts the words in the middle of a free arrow, above it", () => {
    const corner = placeArrowLabel(line, size, null, none);
    expect(corner).toEqual(arrowLabelCorner(line, size, null));
    expect(middleOf(corner).x).toBeCloseTo(150, 0);
    expect(middleOf(corner).y).toBeLessThan(0);
  });

  it("moves the words when another arrow runs through the usual place", () => {
    const across: Spot[] = [
      { x: 150, y: -60 },
      { x: 150, y: 30 },
    ];
    const corner = placeArrowLabel(line, size, null, { ...none, paths: [across] });
    expect(segmentTouchesBox(across[0], across[1], rectAt(corner), 0)).toBe(false);
    expect(Math.abs(middleOf(corner).y)).toBeLessThan(40); // still beside its own arrow
  });

  it("moves the words off a box", () => {
    const box = { x: 100, y: -60, width: 100, height: 50 };
    const corner = placeArrowLabel(line, size, null, { ...none, boxes: [box] });
    const words = rectAt(corner);
    const apart =
      words.x + words.width <= box.x ||
      box.x + box.width <= words.x ||
      words.y + words.height <= box.y ||
      box.y + box.height <= words.y;
    expect(apart).toBe(true);
  });

  it("keeps the words nearer to their own arrow than to any other arrow", () => {
    const near: Spot[] = [
      { x: 0, y: -24 },
      { x: 300, y: -24 },
    ];
    const corner = placeArrowLabel(line, size, null, { ...none, paths: [near] });
    // the other arrow is just above, so the words go below (the other side) rather than between the two
    expect(middleOf(corner).y).toBeGreaterThan(0);
  });

  it("uses the usual place when there is nowhere that reads back right", () => {
    const wall = { x: -500, y: -500, width: 1300, height: 1000 };
    expect(placeArrowLabel(line, size, null, { ...none, boxes: [wall] })).toEqual(
      arrowLabelCorner(line, size, null),
    );
  });

  it("gives the same place every time", () => {
    const obstacles = {
      ...none,
      paths: [
        [
          { x: 150, y: -60 },
          { x: 150, y: 30 },
        ],
      ],
    };
    expect(placeArrowLabel(line, size, null, obstacles)).toEqual(
      placeArrowLabel(line, size, null, obstacles),
    );
  });
});

describe("obstaclesFor", () => {
  const shape = createElement("rectangle", { id: "s", x: 0, y: 0, width: 100, height: 50 });
  const note = createElement("sticky", { id: "n", x: 200, y: 0, text: "hi" });
  const ownWords = createElement("text", {
    id: "own",
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    text: "a",
  });
  const otherWords = createElement("text", {
    id: "other",
    x: 50,
    y: 0,
    width: 10,
    height: 10,
    text: "b",
  });
  const arrow = (id: string, y: number) =>
    createElement("arrow", {
      id,
      x: 0,
      y,
      width: 100,
      height: 0,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
    });
  const board: SceneElement[] = [
    shape,
    note,
    ownWords,
    otherWords,
    arrow("mine", 0),
    arrow("theirs", 80),
  ];

  it("lists the boxes, the other words and the other arrows, but not the arrow's own words or itself", () => {
    const found = obstaclesFor(board, "mine", new Set(["own"]));
    expect(found.boxes).toHaveLength(2);
    expect(found.words).toHaveLength(1);
    expect(found.paths).toEqual([
      [
        { x: 0, y: 80 },
        { x: 100, y: 80 },
      ],
    ]);
  });

  it("leaves out what is deleted", () => {
    const gone = createElement("rectangle", {
      id: "g",
      x: 0,
      y: 0,
      width: 5,
      height: 5,
      isDeleted: true,
    });
    expect(obstaclesFor([gone], "x").boxes).toEqual([]);
  });
});
