import { describe, expect, it } from "vitest";
import { arrow, box, type Box } from "@/lib/codegen/fixtures";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { describeDiagram } from "./diagramText";

const scene = (...parts: (SceneElement | Box)[]): SceneElement[] =>
  parts.flatMap((part) => ("elements" in part ? part.elements : [part]));

const client = () => box(0, 0, ["Client"]);
const server = () => box(400, 0, ["API Server"]);
const db = () => box(800, 0, ["Database"]);

describe("describeDiagram", () => {
  it("says so when the board is empty", () => {
    expect(describeDiagram([])).toBe("The board is empty.");
  });

  it("lists the boxes with their labels and the arrows between them", () => {
    const c = client();
    const s = server();
    const d = db();
    expect(describeDiagram(scene(c, s, d, arrow(c.rect, s.rect), arrow(s.rect, d.rect)))).toBe(
      [
        "Board summary: 3 components, 2 connections.",
        "",
        "Components:",
        "- Client (rectangle)",
        "- API Server (rectangle)",
        "- Database (rectangle)",
        "",
        "Connections:",
        "- Client -> API Server",
        "- API Server -> Database",
      ].join("\n"),
    );
  });

  it("uses the singular for one of something", () => {
    expect(describeDiagram(scene(client()))).toContain(
      "Board summary: 1 component, 0 connections.",
    );
  });

  it("names diamonds and ellipses by their shape", () => {
    const e = createElement("ellipse", { x: 0, y: 0, width: 200, height: 100 });
    const t = createElement("text", { x: 40, y: 30, width: 100, height: 25, text: "Cache" });
    const d = createElement("diamond", { x: 400, y: 0, width: 200, height: 100 });
    const u = createElement("text", {
      x: 440,
      y: 30,
      width: 100,
      height: 25,
      text: "Is it fresh?",
    });
    const text = describeDiagram([e, t, d, u]);
    expect(text).toContain("- Cache (ellipse)");
    expect(text).toContain("- Is it fresh? (diamond)");
  });

  it("joins the lines of a label, and keeps a long one short", () => {
    const twoLines = box(0, 0, ["Load", "Balancer"]);
    const long = box(400, 0, ["x".repeat(200)], { width: 2400 });
    const text = describeDiagram(scene(twoLines, long));
    expect(text).toContain("- Load / Balancer (rectangle)");
    const line = text.split("\n").find((l) => l.startsWith("- xxx"))!;
    expect(line.length).toBeLessThan(110);
    expect(line).toContain("…");
  });

  it("gives boxes with no words a name, and numbers repeated names", () => {
    const empty1 = createElement("rectangle", { x: 0, y: 0, width: 100, height: 60 });
    const empty2 = createElement("rectangle", { x: 200, y: 0, width: 100, height: 60 });
    const a = box(400, 0, ["Worker"]);
    const b = box(700, 0, ["Worker"]);
    const text = describeDiagram(scene(empty1, empty2, a, b));
    expect(text).toContain("- Unlabeled rectangle 1 (rectangle)");
    expect(text).toContain("- Unlabeled rectangle 2 (rectangle)");
    expect(text).toContain("- Worker (rectangle)");
    expect(text).toContain("- Worker (2) (rectangle)");
  });

  it("gives the text to the smallest box round it", () => {
    const outer = createElement("rectangle", { x: 0, y: 0, width: 600, height: 400 });
    const inner = box(50, 50, ["Cache"]);
    const text = describeDiagram(scene(outer, inner));
    expect(text).toContain("- Cache (rectangle)");
    expect(text).toContain("- Unlabeled rectangle 1 (rectangle)"); // the big frame
  });

  it("uses a text next to an arrow as the arrow's label", () => {
    const c = client();
    const s = server();
    const link = arrow(c.rect, s.rect);
    const label = createElement("text", {
      x: (link.x + link.x + link.width) / 2 - 20,
      y: link.y - 30,
      width: 60,
      height: 25,
      text: "HTTPS",
    });
    const text = describeDiagram(scene(c, s, link, label));
    expect(text).toContain('- Client -> API Server: "HTTPS"');
    expect(text).not.toContain("Notes:");
  });

  it("lists words that are far from every arrow as notes", () => {
    const c = client();
    const note = createElement("text", {
      x: 0,
      y: 600,
      width: 200,
      height: 25,
      text: "single point\nof failure?",
    });
    const text = describeDiagram(scene(c, note));
    expect(text).toContain("Notes:");
    expect(text).toContain('- "single point of failure?"');
    expect(text).toContain("1 note");
  });

  it("shows which way each arrow points", () => {
    const a = box(0, 0, ["A"]);
    const b = box(400, 0, ["B"]);
    const text = describeDiagram(
      scene(
        a,
        b,
        arrow(a.rect, b.rect),
        arrow(a.rect, b.rect, { reversed: true }),
        arrow(a.rect, b.rect, { headless: true }),
      ),
    );
    expect(text).toContain("- A -> B");
    expect(text).toContain("- B -> A");
    expect(text).toContain("- A -- B (no arrowhead)");
  });

  it("shows an arrow with a head at both ends as two-way", () => {
    const a = box(0, 0, ["A"]);
    const b = box(400, 0, ["B"]);
    const both = { ...arrow(a.rect, b.rect), startArrowhead: "arrow" as const };
    expect(describeDiagram(scene(a, b, both))).toContain("- A <-> B");
  });

  it("says where an arrow is not connected", () => {
    const a = box(0, 0, ["A"]);
    const b = box(400, 0, ["B"]);
    const text = describeDiagram(
      scene(
        a,
        b,
        arrow(a.rect, b.rect, { unbound: "end" }),
        arrow(a.rect, b.rect, { unbound: "both" }),
      ),
    );
    expect(text).toContain("- A -> (not connected)");
    expect(text).toContain("- (not connected) -> (not connected)");
  });

  it("counts an arrow that sticks to the words inside a box as sticking to the box", () => {
    const a = box(0, 0, ["A"]);
    const b = box(400, 0, ["B"]);
    expect(describeDiagram(scene(a, b, arrow(a.rect, b.texts[0])))).toContain("- A -> B");
  });

  it("treats words that an arrow sticks to, outside any box, as a part of the diagram", () => {
    const a = box(0, 0, ["A"]);
    const label = createElement("text", { x: 500, y: 20, width: 80, height: 25, text: "Internet" });
    const text = describeDiagram(scene(a, label, arrow(a.rect, label)));
    expect(text).toContain("- Internet (text)");
    expect(text).toContain("- A -> Internet");
    expect(text).not.toContain("Notes:");
  });

  it("lists the groups and what is in them", () => {
    const a = box(0, 0, ["Auth"]);
    const b = box(400, 0, ["Users DB"]);
    const c = box(800, 0, ["Client"]);
    const grouped = scene(a, b, c).map((el) =>
      el.id === c.rect.id || c.texts.some((t) => t.id === el.id) ? el : { ...el, groupIds: ["g1"] },
    );
    const text = describeDiagram(grouped);
    expect(text).toContain("Groups:");
    expect(text).toContain("- Group 1: Auth, Users DB");
    expect(text).toContain("1 group");
  });

  it("numbers groups in the order they appear, nested ones too", () => {
    const a = box(0, 0, ["A"]);
    const b = box(400, 0, ["B"]);
    const marked = scene(a, b).map((el) => {
      if (a.rect.id === el.id || a.texts.some((t) => t.id === el.id))
        return { ...el, groupIds: ["inner", "outer"] };
      return { ...el, groupIds: ["outer"] };
    });
    const text = describeDiagram(marked);
    expect(text).toContain("- Group 1: A");
    expect(text).toContain("- Group 2: A, B");
  });

  it("mentions what it can not read: freehand drawings and plain lines", () => {
    const pen = createElement("pen", {
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ],
    });
    const line = createElement("line", {
      x: 0,
      y: 100,
      width: 100,
      height: 0,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
    });
    const text = describeDiagram(scene(client(), pen, line));
    expect(text).toContain("Not read: 1 freehand drawing, 1 plain line.");
  });

  it("ignores deleted elements", () => {
    const c = client();
    const deleted = c.elements.map((e) => ({ ...e, isDeleted: true }));
    expect(describeDiagram(deleted)).toBe("The board is empty.");
  });

  it("keeps the description short for a huge board", () => {
    const many = Array.from({ length: 200 }, (_, i) =>
      box((i % 20) * 300, Math.floor(i / 20) * 200, [`Service ${i}`]),
    );
    const text = describeDiagram(scene(...many));
    expect(text).toContain("200 components");
    expect(text).toContain("(80 more components not shown)");
    expect(text.split("\n").filter((l) => l.startsWith("- Service")).length).toBe(120);
    expect(text.length).toBeLessThan(12_000);
  });

  it("describes the same board the same way every time", () => {
    const c = client();
    const s = server();
    const elements = scene(c, s, arrow(c.rect, s.rect));
    expect(describeDiagram(elements)).toBe(describeDiagram([...elements]));
  });
});
