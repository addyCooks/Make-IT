import { describe, expect, it } from "vitest";
import { NOTE_SIZE } from "@/lib/elements/create";
import { charsThatFit, labelLines, labelSize, shapeSize, textWidth } from "./measure";

describe("labelLines", () => {
  it("keeps a short label on one line", () => {
    expect(labelLines("User")).toEqual(["User"]);
  });

  it("wraps a long label at spaces, never in the middle of a word", () => {
    const lines = labelLines("Authentication and authorisation service for every request");
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(" ")).toBe("Authentication and authorisation service for every request");
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(30);
  });

  it("leaves one very long word whole", () => {
    expect(labelLines("Pneumonoultramicroscopicsilicovolcanoconiosis")).toHaveLength(1);
  });

  it("keeps the lines the writer chose, and does not wrap them (an ER table needs its lines)", () => {
    const text = "users\nid uuid primary key\nemail varchar(255) unique not null";
    expect(labelLines(text)).toEqual([
      "users",
      "id uuid primary key",
      "email varchar(255) unique not null",
    ]);
  });

  it("drops empty lines and spaces around lines", () => {
    expect(labelLines("  a  \n\n b ")).toEqual(["a", "b"]);
  });
});

describe("labelSize", () => {
  it("is wider for a longer line and taller for more lines", () => {
    const short = labelSize(["ab"]);
    const long = labelSize(["abcdefghij"]);
    const tall = labelSize(["ab", "ab", "ab"]);
    expect(long.width).toBeGreaterThan(short.width);
    expect(tall.height).toBeGreaterThan(short.height);
    expect(tall.width).toBe(short.width);
  });

  it("takes a font size, for the smaller words written along an arrow", () => {
    const normal = labelSize(["hello world"]);
    const small = labelSize(["hello world"], 16);
    expect(small.width).toBeLessThan(normal.width);
    expect(small.height).toBeLessThan(normal.height);
  });
});

describe("shapeSize", () => {
  it("never makes a box smaller than a comfortable minimum", () => {
    const box = shapeSize("box", ["A"]);
    expect(box.width).toBeGreaterThanOrEqual(120);
    expect(box.height).toBeGreaterThanOrEqual(60);
  });

  it("makes every shape big enough for its words, with room round them", () => {
    const lines = ["Payment service", "(Stripe)"];
    const text = labelSize(lines);
    for (const kind of ["box", "ellipse", "diamond"] as const) {
      const size = shapeSize(kind, lines);
      expect(size.width).toBeGreaterThan(text.width);
      expect(size.height).toBeGreaterThan(text.height);
    }
  });

  it("gives a diamond twice the room, because its words only fit in the middle", () => {
    const lines = ["Is the user logged in?"];
    const text = labelSize(lines);
    const diamond = shapeSize("diamond", lines);
    expect(diamond.width).toBeGreaterThanOrEqual(text.width * 2);
    expect(diamond.height).toBeGreaterThanOrEqual(text.height * 2);
  });

  it("gives sizes in whole numbers", () => {
    const size = shapeSize("ellipse", ["Some odd label here"]);
    expect(Number.isInteger(size.width)).toBe(true);
    expect(Number.isInteger(size.height)).toBe(true);
  });

  it("keeps a note at the normal note size, and grows the paper for a lot of words", () => {
    expect(shapeSize("note", ["Remember to add caching"])).toEqual({
      width: NOTE_SIZE,
      height: NOTE_SIZE,
    });
    const big = shapeSize("note", [
      "A long note that goes on and on about the retry policy of the worker and what happens to a job that fails three times in a row, including how long to wait",
    ]);
    expect(big.width).toBeGreaterThan(NOTE_SIZE);
    expect(big.height).toBe(big.width);
  });
});

describe("wrapping to a width", () => {
  it("wraps a long label at fewer letters when asked", () => {
    const label = "The public API gateway that every client talks to";
    const normal = labelLines(label);
    const narrow = labelLines(label, 12);
    expect(narrow.length).toBeGreaterThan(normal.length);
    for (const line of narrow) expect(line.length).toBeLessThanOrEqual(12);
    expect(narrow.join(" ")).toBe(label);
  });

  it("wraps a short label too when the width is small", () => {
    expect(labelLines("Orders API", 6)).toEqual(["Orders", "API"]);
  });

  it("says how many letters fit in a box of a given width", () => {
    expect(charsThatFit(120)).toBeGreaterThanOrEqual(6);
    expect(charsThatFit(400)).toBeGreaterThan(charsThatFit(200));
    // the words that fit really do fit in a box of that width
    const letters = charsThatFit(240);
    expect(shapeSize("box", ["x".repeat(letters)]).width).toBeLessThanOrEqual(240);
  });
});

describe("textWidth", () => {
  it("is wider for more letters and for a bigger font, and zero for nothing", () => {
    expect(textWidth("", 20)).toBe(0);
    expect(textWidth("abcd", 20)).toBeGreaterThan(textWidth("ab", 20));
    expect(textWidth("abcd", 30)).toBeGreaterThan(textWidth("abcd", 20));
  });

  it("agrees with the width of a one-line label", () => {
    expect(textWidth("Web app", 20)).toBe(labelSize(["Web app"]).width);
  });
});
