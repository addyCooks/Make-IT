import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { buildDiagram } from "./build";
import { readGraph } from "./read";
import type { EdgeSpec, NodeSpec } from "./types";

const node = (id: string, label = id, kind: NodeSpec["kind"] = "box"): NodeSpec => ({
  id,
  label,
  kind,
});
const edge = (from: string, to: string, label?: string): EdgeSpec => ({ from, to, label });

describe("readGraph: boards made by this server", () => {
  const built = buildDiagram(
    [
      node("web", "Web app"),
      node("api", "API", "ellipse"),
      node("db", "Database", "diamond"),
      node("n", "Add a cache", "note"),
    ],
    [edge("web", "api", "HTTPS"), edge("api", "db")],
  );
  const graph = readGraph(built);

  it("finds every box with its kind and its words", () => {
    expect(graph.nodes.map((n) => [n.id, n.kind, n.label])).toEqual([
      ["web", "box", "Web app"],
      ["api", "ellipse", "API"],
      ["db", "diamond", "Database"],
      ["n", "note", "Add a cache"],
    ]);
  });

  it("finds every arrow with its ends and its words", () => {
    expect(graph.edges.map((e) => [e.from, e.to, e.label])).toEqual([
      ["web", "api", "HTTPS"],
      ["api", "db", ""],
    ]);
  });

  it("knows which elements hold the words of a box and of an arrow", () => {
    expect(graph.nodes[0].labelIds).toEqual(["web:label"]);
    expect(graph.nodes[3].labelIds).toEqual([]);
    expect(graph.edges[0].id).toBe("web>api");
    expect(graph.edges[0].labelIds).toEqual(["web>api:label"]);
    expect(graph.edges[1].labelIds).toEqual([]);
  });

  it("keeps the lines of a label", () => {
    const table = readGraph(buildDiagram([node("t", "users\nid uuid\nemail text")], []));
    expect(table.nodes[0].label).toBe("users\nid uuid\nemail text");
  });

  it("reads two arrows that go opposite ways as two edges", () => {
    const pair = readGraph(
      buildDiagram([node("a"), node("b")], [edge("a", "b", "ask"), edge("b", "a", "answer")]),
    );
    expect(pair.edges.map((e) => [e.from, e.to, e.label])).toEqual([
      ["a", "b", "ask"],
      ["b", "a", "answer"],
    ]);
  });
});

describe("readGraph: boards drawn by hand in the app", () => {
  const box = (id: string, x: number, y: number) =>
    createElement("rectangle", { id, x, y, width: 160, height: 80 });
  const text = (id: string, words: string, x: number, y: number) =>
    createElement("text", { id, text: words, x, y, width: 60, height: 25 });
  const arrow = (id: string, from: string | null, to: string | null, extra: object = {}) =>
    createElement("arrow", {
      id,
      x: 160,
      y: 40,
      width: 100,
      height: 0,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      startBinding: from ? { elementId: from } : null,
      endBinding: to ? { elementId: to } : null,
      ...extra,
    });

  it("takes the text round a box's middle as its label, top to bottom", () => {
    const board: SceneElement[] = [
      box("b1", 0, 0),
      text("t2", "email", 20, 45),
      text("t1", "users", 20, 10),
    ];
    expect(readGraph(board).nodes[0].label).toBe("users\nemail");
    expect(readGraph(board).nodes[0].labelIds).toEqual(["t1", "t2"]);
  });

  it("uses the smallest box when texts sit in boxes inside boxes", () => {
    const board: SceneElement[] = [
      createElement("rectangle", { id: "big", x: 0, y: 0, width: 400, height: 300 }),
      createElement("rectangle", { id: "small", x: 50, y: 50, width: 100, height: 60 }),
      text("t", "inner", 60, 65),
    ];
    const nodes = readGraph(board).nodes;
    expect(nodes.find((n) => n.id === "small")?.label).toBe("inner");
    expect(nodes.find((n) => n.id === "big")?.label).toBe("");
  });

  it("treats an arrow bound to a text inside a box as an arrow to that box", () => {
    const board: SceneElement[] = [
      box("b1", 0, 0),
      text("t1", "A", 20, 30),
      box("b2", 300, 0),
      arrow("a1", "t1", "b2"),
    ];
    expect(readGraph(board).edges.map((e) => [e.from, e.to])).toEqual([["b1", "b2"]]);
  });

  it("reads a sticky note and a text that an arrow sticks to as boxes", () => {
    const board: SceneElement[] = [
      createElement("sticky", { id: "s", x: 0, y: 0, text: "Remember" }),
      text("free", "Client", 300, 0),
      arrow("a1", "free", "s"),
    ];
    const graph = readGraph(board);
    expect(graph.nodes.map((n) => [n.id, n.kind, n.label])).toEqual([
      ["s", "note", "Remember"],
      ["free", "text", "Client"],
    ]);
  });

  it("takes a text that is close to an arrow as its label, and leaves the others", () => {
    const board: SceneElement[] = [
      box("b1", 0, 0),
      box("b2", 300, 0),
      arrow("a1", "b1", "b2"),
      text("near", "calls", 190, 20),
      text("far", "unrelated", 190, 400),
    ];
    const graph = readGraph(board);
    expect(graph.edges[0].label).toBe("calls");
    expect(graph.edges[0].labelIds).toEqual(["near"]);
  });

  it("turns an arrow whose only arrowhead is at the start round", () => {
    const board: SceneElement[] = [
      box("b1", 0, 0),
      box("b2", 300, 0),
      arrow("a1", "b1", "b2", { startArrowhead: "arrow", endArrowhead: null }),
    ];
    expect(readGraph(board).edges.map((e) => [e.from, e.to])).toEqual([["b2", "b1"]]);
  });

  it("marks an arrow with a head at both ends", () => {
    const board: SceneElement[] = [
      box("b1", 0, 0),
      box("b2", 300, 0),
      arrow("a1", "b1", "b2", { startArrowhead: "arrow" }),
    ];
    expect(readGraph(board).edges[0].bothWays).toBe(true);
  });

  it("counts arrows that do not join two boxes, and ignores what is deleted", () => {
    const board: SceneElement[] = [
      box("b1", 0, 0),
      arrow("loose", "b1", null),
      createElement("rectangle", {
        id: "gone",
        x: 0,
        y: 200,
        width: 50,
        height: 50,
        isDeleted: true,
      }),
    ];
    const graph = readGraph(board);
    expect(graph.edges).toEqual([]);
    expect(graph.unconnectedArrows).toBe(1);
    expect(graph.nodes.map((n) => n.id)).toEqual(["b1"]);
  });
});
