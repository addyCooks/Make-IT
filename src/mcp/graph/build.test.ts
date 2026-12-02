import { describe, expect, it } from "vitest";
import { describeDiagram } from "@/lib/ai/diagramText";
import { getCommonBounds } from "@/lib/elements/bounds";
import { toAbsolutePoints } from "@/lib/elements/linear";
import type { LinearElement, SceneElement } from "@/lib/elements/types";
import { validateElement } from "@/lib/elements/validate";
import { parseScene, serializeScene } from "@/lib/export/file";
import { buildDiagram } from "./build";
import type { EdgeSpec, NodeSpec } from "./types";

const node = (id: string, label = id, kind: NodeSpec["kind"] = "box"): NodeSpec => ({
  id,
  label,
  kind,
});
const edge = (from: string, to: string, label?: string): EdgeSpec => ({ from, to, label });

const find = (elements: readonly SceneElement[], id: string) => {
  const found = elements.find((element) => element.id === id);
  if (!found) throw new Error(`no element ${id}`);
  return found;
};
const arrows = (elements: readonly SceneElement[]) =>
  elements.filter((element): element is LinearElement => element.type === "arrow");

const overlap = (a: SceneElement, b: SceneElement) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe("buildDiagram: shapes", () => {
  it("makes one shape per node, named by the node's id, with the right kind", () => {
    const built = buildDiagram(
      [node("a", "A", "box"), node("b", "B", "diamond"), node("c", "C", "ellipse")],
      [],
    );
    expect(find(built, "a").type).toBe("rectangle");
    expect(find(built, "b").type).toBe("diamond");
    expect(find(built, "c").type).toBe("ellipse");
  });

  it("writes the label in a text in the middle of its shape", () => {
    const built = buildDiagram([node("api", "API server")], []);
    const shape = find(built, "api");
    const label = find(built, "api:label");
    expect(label.type).toBe("text");
    if (label.type !== "text") return;
    expect(label.text).toBe("API server");
    expect(label.textAlign).toBe("center");
    expect(label.x + label.width / 2).toBeCloseTo(shape.x + shape.width / 2, 0);
    expect(label.y + label.height / 2).toBeCloseTo(shape.y + shape.height / 2, 0);
  });

  it("keeps the lines of a label and wraps a long one", () => {
    const built = buildDiagram(
      [
        node("t", "users\nid uuid\nemail text"),
        node("w", "A very long name for a service that does a lot"),
      ],
      [],
    );
    expect((find(built, "t:label") as { text: string }).text).toBe("users\nid uuid\nemail text");
    expect((find(built, "w:label") as { text: string }).text).toContain("\n");
  });

  it("makes a note a sticky note that holds its own words", () => {
    const built = buildDiagram([node("n", "Remember the cache", "note")], []);
    const note = find(built, "n");
    expect(note.type).toBe("sticky");
    if (note.type !== "sticky") return;
    expect(note.text).toBe("Remember the cache");
    expect(built.some((element) => element.id === "n:label")).toBe(false);
  });

  it("never lets shapes overlap", () => {
    const names = ["a", "b", "c", "d", "e", "f", "g"];
    const built = buildDiagram(
      names.map((id, i) => node(id, `Service number ${i}`, i % 3 === 0 ? "diamond" : "box")),
      [
        edge("a", "b"),
        edge("a", "c"),
        edge("a", "d"),
        edge("b", "e"),
        edge("c", "e"),
        edge("e", "f"),
        edge("e", "g"),
      ],
    );
    const shapes = built.filter((element) => names.includes(element.id));
    for (let i = 0; i < shapes.length; i++) {
      for (let j = i + 1; j < shapes.length; j++) {
        expect(overlap(shapes[i], shapes[j])).toBe(false);
      }
    }
  });

  it("gives the same elements for the same input, so a diagram is the same file every time", () => {
    const nodes = [node("a"), node("b"), node("c", "C", "ellipse")];
    const edges = [edge("a", "b", "calls"), edge("b", "c")];
    expect(buildDiagram(nodes, edges)).toEqual(buildDiagram(nodes, edges));
  });

  it("starts the drawing at a corner a little away from 0, 0", () => {
    const bounds = getCommonBounds(buildDiagram([node("a"), node("b")], [edge("a", "b")]))!;
    expect(bounds.x).toBeGreaterThan(0);
    expect(bounds.y).toBeGreaterThan(0);
  });
});

describe("buildDiagram: arrows", () => {
  it("sticks an arrow to the two shapes it joins, ending on their outlines", () => {
    const built = buildDiagram([node("a"), node("b")], [edge("a", "b")]);
    const [arrow] = arrows(built);
    expect(arrow.startBinding?.elementId).toBe("a");
    expect(arrow.endBinding?.elementId).toBe("b");
    expect(arrow.endArrowhead).toBe("arrow");
    const a = find(built, "a");
    const b = find(built, "b");
    const points = toAbsolutePoints(arrow);
    expect(Math.abs(points[0].x - (a.x + a.width))).toBeLessThanOrEqual(6);
    expect(Math.abs(points[points.length - 1].x - b.x)).toBeLessThanOrEqual(6);
  });

  it("writes an arrow's label beside the arrow, not inside a shape", () => {
    const built = buildDiagram([node("a"), node("b")], [edge("a", "b", "sends orders")]);
    const arrow = arrows(built)[0];
    const label = built.find((element) => element.id === `${arrow.id}:label`);
    expect(label?.type).toBe("text");
    for (const shape of [find(built, "a"), find(built, "b")])
      expect(overlap(label!, shape)).toBe(false);
  });

  it("leaves enough room between boxes for the words on an arrow", () => {
    const words = "sends the order to the warehouse";
    const built = buildDiagram([node("a"), node("b")], [edge("a", "b", words)]);
    const a = find(built, "a");
    const b = find(built, "b");
    const label = built.find((element) => element.id === `${arrows(built)[0].id}:label`)!;
    expect(b.x - (a.x + a.width)).toBeGreaterThanOrEqual(label.width);
  });

  it("curves two arrows that go opposite ways between the same boxes, one each side", () => {
    const built = buildDiagram(
      [node("a"), node("b")],
      [edge("a", "b", "request"), edge("b", "a", "reply")],
    );
    const [one, two] = arrows(built);
    expect(one.points.length).toBeGreaterThan(2);
    expect(two.points.length).toBeGreaterThan(2);
    const bend = (arrow: LinearElement) => toAbsolutePoints(arrow)[1];
    expect(Math.abs(bend(one).y - bend(two).y)).toBeGreaterThan(20);
  });

  it("does not draw an arrow through a box that is in its way", () => {
    const built = buildDiagram(
      [node("a"), node("b"), node("c")],
      [edge("a", "b"), edge("b", "c"), edge("a", "c")],
    );
    const long = arrows(built).find(
      (arrow) => arrow.startBinding?.elementId === "a" && arrow.endBinding?.elementId === "c",
    )!;
    expect(long.points.length).toBeGreaterThan(2);
  });
});

describe("buildDiagram: reading it back", () => {
  it("is understood by the board reader the interviewer uses", () => {
    const built = buildDiagram(
      [node("web", "Web app"), node("api", "API", "ellipse"), node("db", "Database", "diamond")],
      [edge("web", "api", "HTTPS"), edge("api", "db", "SQL")],
    );
    const text = describeDiagram(built);
    expect(text).toContain("3 components, 2 connections");
    expect(text).toContain('Web app -> API: "HTTPS"');
    expect(text).toContain('API -> Database: "SQL"');
  });

  it("makes elements that the app accepts, and that survive being saved and opened", () => {
    const built = buildDiagram(
      [node("a"), node("b", "B", "note"), node("c", "C", "diamond")],
      [edge("a", "c", "yes"), edge("c", "a")],
    );
    for (const element of built) expect(validateElement(element).ok).toBe(true);
    const parsed = parseScene(serializeScene(built));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.elements).toHaveLength(built.length);
  });
});

describe("buildDiagram: adding to a board that is already there", () => {
  const first = buildDiagram([node("old1"), node("old2")], [edge("old1", "old2")]);

  it("puts the new boxes below what is there, so nothing lands on top of it", () => {
    const added = buildDiagram([node("x"), node("y")], [edge("x", "y")], first);
    const before = getCommonBounds(first)!;
    const after = getCommonBounds(added)!;
    expect(after.y).toBeGreaterThanOrEqual(before.y + before.height);
    for (const fresh of added) for (const old of first) expect(overlap(fresh, old)).toBe(false);
  });

  it("can draw an arrow from a new box to one that is already there", () => {
    const added = buildDiagram([node("x")], [edge("x", "old1", "reads")], first);
    const [arrow] = arrows(added);
    expect(arrow.startBinding?.elementId).toBe("x");
    expect(arrow.endBinding?.elementId).toBe("old1");
    const points = toAbsolutePoints(arrow);
    const old = find(first, "old1");
    const end = points[points.length - 1];
    const near =
      end.x >= old.x - 6 &&
      end.x <= old.x + old.width + 6 &&
      end.y >= old.y - 6 &&
      end.y <= old.y + old.height + 6;
    expect(near).toBe(true);
  });

  it("returns only the new elements and leaves the old ones alone", () => {
    const snapshot = JSON.stringify(first);
    const added = buildDiagram([node("x")], [edge("x", "old1")], first);
    expect(added.some((element) => first.some((old) => old.id === element.id))).toBe(false);
    expect(JSON.stringify(first)).toBe(snapshot);
  });
});

describe("buildDiagram: a crowded diagram", () => {
  const nodes = [
    node("client", "Browser", "ellipse"),
    node("web", "Web app"),
    node("api", "API gateway"),
    node("auth", "Auth service"),
    node("db", "Orders database", "diamond"),
    node("cache", "Redis cache", "ellipse"),
    node("queue", "Job queue"),
    node("worker", "Email worker"),
  ];
  const edges = [
    edge("client", "web", "HTTPS"),
    edge("web", "api", "REST"),
    edge("client", "api", "websocket"),
    edge("api", "auth", "verify token"),
    edge("auth", "api", "claims"),
    edge("api", "db", "SQL"),
    edge("api", "cache", "reads"),
    edge("api", "queue"),
    edge("queue", "worker"),
    edge("worker", "db"),
  ];

  it("gives the words of every arrow back to that arrow when the board is read", async () => {
    const { readGraph } = await import("./read");
    const read = readGraph(buildDiagram(nodes, edges));
    for (const wanted of edges) {
      const found = read.edges.find((e) => e.from === wanted.from && e.to === wanted.to);
      expect(found?.label, `${wanted.from} -> ${wanted.to}`).toBe(wanted.label ?? "");
    }
  });

  it("never writes the words of an arrow over a box, another arrow or other words", async () => {
    const built = buildDiagram(nodes, edges);
    const words = built.filter((element) => element.type === "text" && element.id.includes(">"));
    const boxes = built.filter((element) =>
      ["rectangle", "diamond", "ellipse", "sticky"].includes(element.type),
    );
    for (const label of words) {
      for (const box of boxes) expect(overlap(label, box), `${label.id} on ${box.id}`).toBe(false);
      for (const other of words)
        if (other !== label)
          expect(overlap(label, other), `${label.id} on ${other.id}`).toBe(false);
      for (const arrow of arrows(built)) {
        if (label.id.startsWith(`${arrow.id}:`)) continue;
        const points = toAbsolutePoints(arrow);
        for (let i = 0; i + 1 < points.length; i++) {
          for (let t = 0; t <= 1; t += 0.02) {
            const x = points[i].x + (points[i + 1].x - points[i].x) * t;
            const y = points[i].y + (points[i + 1].y - points[i].y) * t;
            const inside =
              x > label.x && x < label.x + label.width && y > label.y && y < label.y + label.height;
            expect(inside, `${label.id} on arrow ${arrow.id}`).toBe(false);
          }
        }
      }
    }
  });
});
