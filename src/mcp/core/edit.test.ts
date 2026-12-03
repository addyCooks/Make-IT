import { describe, expect, it } from "vitest";
import type { SceneElement } from "@/lib/elements/types";
import { ToolError } from "../errors";
import { readGraph } from "../graph/read";
import type { EdgeSpec, NodeSpec } from "../graph/types";
import { addEdgesTo, addNodesTo, boardFromNodes, removeNodeFrom, updateNodeIn } from "./edit";

const node = (id: string, label = id, kind: NodeSpec["kind"] = "box"): NodeSpec => ({
  id,
  label,
  kind,
});
const edge = (from: string, to: string, label?: string): EdgeSpec => ({ from, to, label });

const base = () =>
  boardFromNodes(
    [node("web", "Web app"), node("api", "API", "ellipse"), node("db", "Database", "diamond")],
    [edge("web", "api", "HTTPS"), edge("api", "db")],
  );

/** The message of the ToolError a core throws. */
function refusal(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ToolError);
    return (error as ToolError).message;
  }
  throw new Error("it did not refuse");
}

describe("boardFromNodes", () => {
  it("makes the elements of a new board, after checking the nodes and edges", () => {
    const graph = readGraph(base());
    expect(graph.nodes.map((n) => n.id)).toEqual(["web", "api", "db"]);
    expect(graph.edges.map((e) => [e.from, e.to, e.label])).toEqual([
      ["web", "api", "HTTPS"],
      ["api", "db", ""],
    ]);
  });

  it("refuses an arrow to a box that is not there", () => {
    expect(refusal(() => boardFromNodes([node("a")], [edge("a", "b")]))).toMatch(/'b'/);
  });
});

describe("addNodesTo", () => {
  it("adds nodes and arrows, says what the board has now, and leaves the old elements as they were", () => {
    const before = base();
    const snapshot = JSON.stringify(before);
    const result = addNodesTo(
      before,
      { nodes: [node("cache", "Cache", "ellipse")], edges: [edge("api", "cache", "reads")] },
      "Shop",
    );
    expect(result.changed).toBe(true);
    expect(result.message).toMatch(
      /Added 1 node and 1 edge to Shop\. The board now has 4 nodes and 3 edges\./,
    );
    expect(result.message).toMatch(/New node ids: cache\./);
    expect(readGraph(result.elements).nodes.map((n) => n.id)).toEqual([
      "web",
      "api",
      "db",
      "cache",
    ]);
    expect(JSON.stringify(before)).toBe(snapshot);
  });

  it("refuses an id that is already a node, and one another element has", () => {
    expect(refusal(() => addNodesTo(base(), { nodes: [node("api")], edges: [] }, "Shop"))).toMatch(
      /update_node/,
    );
    expect(
      refusal(() => addNodesTo(base(), { nodes: [node("web>api")], edges: [] }, "Shop")),
    ).toBeTruthy();
  });
});

describe("addEdgesTo", () => {
  it("adds an arrow between two nodes that are there", () => {
    const result = addEdgesTo(base(), { edges: [edge("web", "db", "reports")] }, "Shop");
    expect(result.message).toMatch(
      /Added 1 edge to Shop\. The board now has 3 nodes and 3 edges\./,
    );
    expect(readGraph(result.elements).edges.map((e) => e.label)).toContain("reports");
  });

  it("refuses an unknown node with a hint, and a repeated arrow", () => {
    expect(refusal(() => addEdgesTo(base(), { edges: [edge("web", "dbb")] }, "Shop"))).toMatch(
      /Did you mean 'db'\?/,
    );
    expect(refusal(() => addEdgesTo(base(), { edges: [edge("web", "api")] }, "Shop"))).toMatch(
      /already exists/,
    );
  });
});

describe("updateNodeIn", () => {
  it("changes the words and says so", () => {
    const result = updateNodeIn(base(), { id: "api", label: "Orders API" });
    expect(result.changed).toBe(true);
    expect(result.message).toMatch(/Updated 'api': words\./);
    expect(readGraph(result.elements).nodes.find((n) => n.id === "api")?.label).toBe("Orders API");
  });

  it("changes nothing when the node already is as asked, and says that", () => {
    const before = base();
    const result = updateNodeIn(before, { id: "api", label: "API", kind: "ellipse" });
    expect(result.changed).toBe(false);
    expect(result.message).toMatch(/Nothing changed/);
    expect(result.elements).toEqual(before);
  });

  it("asks for something to change, and refuses an unknown node with a hint", () => {
    expect(refusal(() => updateNodeIn(base(), { id: "api" }))).toMatch(/label.*kind/);
    expect(refusal(() => updateNodeIn(base(), { id: "apii", label: "x" }))).toMatch(
      /Did you mean 'api'\?/,
    );
  });
});

describe("removeNodeFrom", () => {
  it("removes a node with its words and its arrows, and says which arrows", () => {
    const result = removeNodeFrom(base(), { id: "api" });
    expect(result.changed).toBe(true);
    expect(result.message).toMatch(/Removed 'api' \(API\)/);
    expect(result.message).toMatch(/web -> api, api -> db/);
    expect(result.message).toMatch(/2 nodes and 0 edges remain\./);
    expect(readGraph(result.elements).nodes.map((n) => n.id)).toEqual(["web", "db"]);
  });

  it("refuses a node that is not there, with a hint", () => {
    expect(refusal(() => removeNodeFrom(base(), { id: "dbb" }))).toMatch(/Did you mean 'db'\?/);
  });

  it("does not change the elements it was given", () => {
    const before: SceneElement[] = base();
    const snapshot = JSON.stringify(before);
    removeNodeFrom(before, { id: "db" });
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});
