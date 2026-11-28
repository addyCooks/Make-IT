import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { readDiagram } from "./diagram";
import { arrow, box } from "./fixtures";

const scene = (...parts: (SceneElement | { elements: SceneElement[] })[]): SceneElement[] =>
  parts.flatMap((part) => ("elements" in part ? part.elements : [part]));

describe("readDiagram: boxes", () => {
  it("reads the lines of text inside a rectangle", () => {
    const users = box(0, 0, ["users", "id: uuid pk", "email: text unique"]);
    const { blocks, problems } = readDiagram(scene(users), "table");
    expect(problems).toEqual([]);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].id).toBe(users.rect.id);
    expect(blocks[0].lines).toEqual(["users", "id: uuid pk", "email: text unique"]);
  });

  it("puts separate texts in order from the top, whatever order they were drawn in", () => {
    const users = box(0, 0, ["users", "id: uuid pk", "email: text"], { split: true });
    const shuffled = [users.rect, users.texts[2], users.texts[0], users.texts[1]];
    expect(readDiagram(shuffled, "table").blocks[0].lines).toEqual([
      "users",
      "id: uuid pk",
      "email: text",
    ]);
  });

  it("leaves out blank lines and the spaces round a line", () => {
    const users = box(0, 0, ["  users  ", "", "id: uuid pk   ", "   "]);
    expect(readDiagram(scene(users), "table").blocks[0].lines).toEqual(["users", "id: uuid pk"]);
  });

  it("decides by the middle of the text which rectangle it belongs to", () => {
    const a = box(0, 0, ["a"]);
    const stray = createElement("text", { x: 400, y: 0, width: 50, height: 25, text: "far away" });
    expect(readDiagram(scene(a, stray), "table").blocks[0].lines).toEqual(["a"]);
    // a text that sticks out of the rectangle still belongs to it when its middle is inside
    const wide = createElement("text", { x: 100, y: 10, width: 200, height: 25, text: "wide" });
    expect(readDiagram(scene(a, wide), "table").blocks[0].lines).toEqual(["a", "wide"]);
  });

  it("gives a text to the smallest rectangle round it", () => {
    const outer = createElement("rectangle", { x: 0, y: 0, width: 600, height: 400 });
    const inner = box(50, 50, ["users"]);
    const { blocks, problems } = readDiagram(scene(outer, inner), "table");
    expect(blocks.map((b) => b.id)).toEqual([inner.rect.id]);
    expect(problems).toEqual([]); // a frame round other boxes is not a mistake
  });

  it("keeps the order the boxes were drawn in", () => {
    const first = box(300, 0, ["first"]);
    const second = box(0, 0, ["second"]);
    expect(readDiagram(scene(first, second), "table").blocks.map((b) => b.lines[0])).toEqual([
      "first",
      "second",
    ]);
  });

  it("ignores deleted elements", () => {
    const gone = box(0, 0, ["gone"]);
    const deleted = gone.elements.map((e) => ({ ...e, isDeleted: true }));
    expect(readDiagram(deleted, "table")).toEqual({ blocks: [], links: [], problems: [] });
  });

  it("ignores text that is not inside a rectangle, and shapes that are not rectangles", () => {
    const ellipse = createElement("ellipse", { x: 0, y: 0, width: 100, height: 100 });
    const label = createElement("text", { x: 20, y: 40, width: 50, height: 25, text: "inside" });
    expect(readDiagram([ellipse, label], "table").blocks).toEqual([]);
  });

  it("warns about a rectangle with no text, saying what it is for", () => {
    const empty = createElement("rectangle", { x: 0, y: 0, width: 50, height: 50 });
    const { blocks, problems } = readDiagram([empty], "table");
    expect(blocks).toEqual([]);
    expect(problems).toEqual([
      {
        level: "warning",
        message: "A rectangle has no text, so it is not a table. It is left out.",
        elementIds: [empty.id],
      },
    ]);
    expect(readDiagram([empty], "component").problems[0].message).toContain("not a component");
  });

  it("puts several empty rectangles in one warning", () => {
    const a = createElement("rectangle", { x: 0, y: 0, width: 50, height: 50 });
    const b = createElement("rectangle", { x: 100, y: 0, width: 50, height: 50 });
    const { problems } = readDiagram([a, b], "table");
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toContain("2 rectangles have no text");
    expect(problems[0].elementIds).toEqual([a.id, b.id]);
  });
});

describe("readDiagram: arrows", () => {
  it("links the box an arrow starts on to the box it points at", () => {
    const orders = box(0, 0, ["orders"]);
    const users = box(400, 0, ["users"]);
    const link = arrow(orders.rect, users.rect);
    const { links, problems } = readDiagram(scene(orders, users, link), "table");
    expect(problems).toEqual([]);
    expect(links).toHaveLength(1);
    expect(links[0].arrowId).toBe(link.id);
    expect(links[0].from.id).toBe(orders.rect.id);
    expect(links[0].to.id).toBe(users.rect.id);
  });

  it("goes by the arrowhead when it is at the start", () => {
    const a = box(0, 0, ["a"]);
    const b = box(400, 0, ["b"]);
    const { links } = readDiagram(scene(a, b, arrow(a.rect, b.rect, { reversed: true })), "table");
    expect(links[0].from.id).toBe(b.rect.id);
    expect(links[0].to.id).toBe(a.rect.id);
  });

  it("goes start to end when there is no head", () => {
    const a = box(0, 0, ["a"]);
    const b = box(400, 0, ["b"]);
    const { links } = readDiagram(scene(a, b, arrow(a.rect, b.rect, { headless: true })), "table");
    expect(links[0].from.id).toBe(a.rect.id);
  });

  it("counts an arrow that sticks to the text inside a box as sticking to the box", () => {
    const orders = box(0, 0, ["orders", "id: uuid pk"]);
    const users = box(400, 0, ["users", "id: uuid pk"]);
    const link = arrow(orders.rect, users.texts[0]); // the end sticks to the text, not the frame
    const { links, problems } = readDiagram(scene(orders, users, link), "table");
    expect(problems).toEqual([]);
    expect(links[0].to.id).toBe(users.rect.id);
  });

  it("keeps several arrows, both ways and between the same two boxes", () => {
    const a = box(0, 0, ["a"]);
    const b = box(400, 0, ["b"]);
    const { links } = readDiagram(
      scene(a, b, arrow(a.rect, b.rect), arrow(b.rect, a.rect), arrow(a.rect, b.rect)),
      "table",
    );
    expect(links).toHaveLength(3);
  });

  it("allows an arrow from a box to itself", () => {
    const a = box(0, 0, ["a"]);
    const { links } = readDiagram(scene(a, arrow(a.rect, a.rect)), "table");
    expect(links[0].from.id).toBe(links[0].to.id);
  });

  it("ignores lines and deleted arrows", () => {
    const a = box(0, 0, ["a"]);
    const b = box(400, 0, ["b"]);
    const line = { ...arrow(a.rect, b.rect), type: "line" as const };
    const deleted = { ...arrow(a.rect, b.rect), isDeleted: true };
    expect(readDiagram(scene(a, b, line, deleted), "table").links).toEqual([]);
  });
});

describe("readDiagram: arrows that can not be used", () => {
  const two = () => {
    const a = box(0, 0, ["a"]);
    const b = box(400, 0, ["b"]);
    return { a, b };
  };

  it("reports an arrow that sticks to nothing", () => {
    const { a, b } = two();
    const loose = arrow(a.rect, b.rect, { unbound: "both" });
    const { links, problems } = readDiagram(scene(a, b, loose), "table");
    expect(links).toEqual([]);
    expect(problems).toEqual([
      {
        level: "error",
        message: "An arrow is not connected to any table: neither end sticks to one.",
        elementIds: [loose.id],
      },
    ]);
  });

  it("says which end of the arrow is loose", () => {
    const { a, b } = two();
    const noStart = arrow(a.rect, b.rect, { unbound: "start" });
    const noEnd = arrow(a.rect, b.rect, { unbound: "end" });
    const { problems } = readDiagram(scene(a, b, noStart, noEnd), "table");
    expect(problems.map((p) => p.message)).toEqual([
      "An arrow does not start on a table. Drag its start onto a table so it sticks.",
      "An arrow does not end on a table. Drag its end onto a table so it sticks.",
    ]);
    expect(problems.map((p) => p.elementIds)).toEqual([[noStart.id], [noEnd.id]]);
  });

  it("uses the word component in the other mode", () => {
    const { a, b } = two();
    const { problems } = readDiagram(
      scene(a, b, arrow(a.rect, b.rect, { unbound: "end" })),
      "component",
    );
    expect(problems[0].message).toBe(
      "An arrow does not end on a component. Drag its end onto a component so it sticks.",
    );
  });

  it("reports an arrow that sticks to something that is not a box with text", () => {
    const { a } = two();
    const ellipse = createElement("ellipse", { x: 400, y: 0, width: 80, height: 80 });
    const empty = createElement("rectangle", { x: 400, y: 200, width: 80, height: 80 });
    const toEllipse = arrow(a.rect, ellipse);
    const toEmpty = arrow(a.rect, empty);
    const { links, problems } = readDiagram(scene(a, ellipse, empty, toEllipse, toEmpty), "table");
    expect(links).toEqual([]);
    expect(problems.filter((p) => p.level === "error").map((p) => p.message)).toEqual([
      "An arrow ends on an ellipse, which is not a table. Connect it to a rectangle with the table's name in it.",
      "An arrow ends on a rectangle that has no text, so it is not a table. Write the table's name inside it.",
    ]);
    // the empty rectangle is already explained by the arrow's error, so it gets no warning of its own
    expect(problems.filter((p) => p.level === "warning")).toEqual([]);
  });

  it("reports an arrow that sticks to a shape that was deleted", () => {
    const { a, b } = two();
    const link = arrow(a.rect, b.rect);
    const withoutB = scene(a, link, ...b.elements.map((e) => ({ ...e, isDeleted: true })));
    const { problems } = readDiagram(withoutB, "table");
    expect(problems[0].message).toBe(
      "An arrow ends on something that is not there any more. Connect it to a table again.",
    );
  });

  it("keeps good arrows when another one is wrong", () => {
    const { a, b } = two();
    const good = arrow(a.rect, b.rect);
    const bad = arrow(a.rect, b.rect, { unbound: "end" });
    const { links, problems } = readDiagram(scene(a, b, good, bad), "table");
    expect(links).toHaveLength(1);
    expect(problems).toHaveLength(1);
  });
});
