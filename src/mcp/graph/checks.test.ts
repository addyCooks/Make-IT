import { describe, expect, it } from "vitest";
import { ToolError } from "../errors";
import { checkNewGraph, unknownNodeError } from "./checks";
import { edgeKey } from "./layout";
import type { EdgeSpec, NodeSpec } from "./types";

const node = (id: string, kind: NodeSpec["kind"] = "box"): NodeSpec => ({ id, label: id, kind });
const edge = (from: string, to: string): EdgeSpec => ({ from, to });

/** The message of the error that checkNewGraph throws, or null when it accepts the input. */
function problem(
  nodes: NodeSpec[],
  edges: EdgeSpec[],
  known: Record<string, string> = {},
  knownEdges: [string, string][] = [],
): string | null {
  try {
    checkNewGraph({
      nodes,
      edges,
      known: new Map(Object.entries(known)),
      knownEdges: new Set(knownEdges.map(([from, to]) => edgeKey(from, to))),
    });
    return null;
  } catch (error) {
    expect(error).toBeInstanceOf(ToolError);
    return (error as ToolError).message;
  }
}

describe("checkNewGraph", () => {
  it("accepts boxes and arrows that make sense", () => {
    expect(problem([node("a"), node("b")], [edge("a", "b")])).toBeNull();
  });

  it("accepts nothing at all", () => {
    expect(problem([], [])).toBeNull();
  });

  it("refuses an id that is used twice and says which boxes", () => {
    const message = problem([node("a"), node("b"), node("a")], [])!;
    expect(message).toMatch(/'a'/);
    expect(message).toMatch(/twice|more than once/);
    expect(message).toMatch(/nodes? 1 and 3/);
  });

  it("refuses an id that is already on the board, and says what to do instead", () => {
    const message = problem([node("db")], [], { db: "Database" })!;
    expect(message).toMatch(/'db' is already on the board/);
    expect(message).toMatch(/update_node/);
  });

  it("refuses an arrow to a box that does not exist, and suggests the closest name", () => {
    const message = problem([node("api"), node("db")], [edge("api", "dbb")])!;
    expect(message).toMatch(/Edge 1/);
    expect(message).toMatch(/'dbb'/);
    expect(message).toMatch(/Did you mean 'db'\?/);
    expect(message).toMatch(/api, db/);
  });

  it("suggests the same name written with other capital letters", () => {
    expect(problem([node("api")], [edge("API", "api")])).toMatch(/Did you mean 'api'\?/);
  });

  it("does not guess when nothing is close", () => {
    const message = problem([node("api")], [edge("api", "warehouse")])!;
    expect(message).not.toMatch(/Did you mean/);
    expect(message).toMatch(/Known nodes: api/);
  });

  it("numbers the arrows from 1, the way a person counts", () => {
    const message = problem([node("a"), node("b")], [edge("a", "b"), edge("a", "zzz")])!;
    expect(message).toMatch(/Edge 2/);
  });

  it("refuses an arrow from a box to itself", () => {
    const message = problem([node("a")], [edge("a", "a")])!;
    expect(message).toMatch(/Edge 1/);
    expect(message).toMatch(/to itself/);
  });

  it("refuses the same arrow twice, in the list or on the board", () => {
    expect(problem([node("a"), node("b")], [edge("a", "b"), edge("a", "b")])).toMatch(
      /Edge 2.*(twice|already)/,
    );
    const onBoard = problem([], [edge("a", "b")], { a: "A", b: "B" }, [["a", "b"]])!;
    expect(onBoard).toMatch(/already (on the board|exists)/);
  });

  it("allows an arrow back the other way", () => {
    expect(problem([node("a"), node("b")], [edge("a", "b"), edge("b", "a")])).toBeNull();
  });

  it("lets an arrow join a new box to one that is already on the board", () => {
    expect(problem([node("x")], [edge("x", "db")], { db: "Database" })).toBeNull();
  });

  it("refuses to take the board past its limit", () => {
    const known = Object.fromEntries(Array.from({ length: 299 }, (_, i) => [`n${i}`, "x"]));
    const message = problem([node("p"), node("q")], [], known)!;
    expect(message).toMatch(/300/);
  });

  it("does not list a huge number of names", () => {
    const known = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`node${i}`, "x"]));
    const message = problem([], [edge("node1", "elsewhere")], known)!;
    expect(message).toMatch(/and \d+ more/);
    expect(message.length).toBeLessThan(900);
  });
});

describe("unknownNodeError", () => {
  it("names the id, suggests the closest one and lists the known ones", () => {
    const error = unknownNodeError("dbb", ["api", "db"]);
    expect(error).toBeInstanceOf(ToolError);
    expect(error.message).toMatch(/No node with the id 'dbb'/);
    expect(error.message).toMatch(/Did you mean 'db'\?/);
    expect(error.message).toMatch(/Known nodes: api, db/);
  });

  it("does not guess when nothing is close, and says when the board has no nodes", () => {
    expect(unknownNodeError("zzz", ["api"]).message).not.toMatch(/Did you mean/);
    expect(unknownNodeError("zzz", []).message).toMatch(/Known nodes: none/);
  });
});
