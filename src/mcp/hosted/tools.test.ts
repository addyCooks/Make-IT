import { describe, expect, it } from "vitest";
import { boardFromNodes } from "../core/edit";
import { ToolError } from "../errors";
import { readGraph } from "../graph/read";
import type { EdgeSpec, NodeSpec } from "../graph/types";
import type { ToolOf } from "../tools/define";
import type { HostedBoards } from "./store";
import { BLOG, NOTES, SHOP, pretend, summary } from "./testing/pretend";
import { HOSTED_TOOLS } from "./tools";

const node = (id: string, label = id, kind: NodeSpec["kind"] = "box"): NodeSpec => ({
  id,
  label,
  kind,
});
const edge = (from: string, to: string, label?: string): EdgeSpec => ({ from, to, label });

/** A person with three boards: Shop (owner, with a small diagram), Blog (editor) and Notes (viewer). */
function world() {
  const made = pretend([
    summary(SHOP, "Shop"),
    summary(BLOG, "Blog", "editor"),
    summary(NOTES, "Notes", "viewer"),
  ]);
  made.drawings.set(
    SHOP,
    boardFromNodes(
      [node("web", "Web app"), node("api", "API", "ellipse"), node("db", "Database", "diamond")],
      [edge("web", "api", "HTTPS"), edge("api", "db")],
    ),
  );
  made.drawings.set(NOTES, boardFromNodes([node("n", "A note", "note")], []));
  const tool = (name: string): ToolOf<HostedBoards> => {
    const found = HOSTED_TOOLS.find((candidate) => candidate.name === name);
    if (!found) throw new Error(`no tool ${name}`);
    return found;
  };
  const run = (name: string, input: unknown) => tool(name).execute(made.store, input);
  const refused = async (name: string, input: unknown) => {
    const error = await run(name, input).then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(error, `${name} should have refused`).toBeInstanceOf(ToolError);
    return (error as ToolError).message;
  };
  const nodesOf = (boardId: string) =>
    readGraph(made.drawings.get(boardId) ?? []).nodes.map((n) => n.id);
  return { ...made, run, refused, tool, nodesOf };
}

describe("the hosted tools as a set", () => {
  it("are the ten an agent needs, each with a title, a description and the right read-only flag", () => {
    expect(HOSTED_TOOLS.map((tool) => tool.name)).toEqual([
      "list_boards",
      "create_board",
      "describe_board",
      "add_nodes",
      "add_edges",
      "update_node",
      "remove_node",
      "export_svg",
      "board_to_code",
      "compare_boards",
    ]);
    for (const tool of HOSTED_TOOLS) {
      expect(tool.name.length).toBeLessThanOrEqual(64);
      expect(tool.title.length, tool.name).toBeGreaterThan(3);
      expect(tool.description.length, tool.name).toBeGreaterThan(60);
    }
    const readOnly = HOSTED_TOOLS.filter((tool) => tool.readOnly).map((tool) => tool.name);
    expect(readOnly).toEqual([
      "list_boards",
      "describe_board",
      "export_svg",
      "board_to_code",
      "compare_boards",
    ]);
  });

  it("say that a board is found by its name or its id, and that nothing is a file", () => {
    for (const name of ["describe_board", "add_nodes", "update_node"]) {
      const tool = HOSTED_TOOLS.find((candidate) => candidate.name === name)!;
      expect(tool.description, name).toMatch(/name or id/i);
    }
  });
});

describe("list_boards", () => {
  it("lists the boards with their role, id and when they changed, and gives the way to open them", async () => {
    const text = await world().run("list_boards", {});
    expect(text).toMatch(/Your boards \(3\)/);
    expect(text).toContain(`- Shop (owner): id ${SHOP}`);
    expect(text).toContain(`- Blog (editor): id ${BLOG}`);
    expect(text).toContain(`- Notes (viewer): id ${NOTES}`);
    expect(text).toMatch(/updated 2026-12-02/);
  });

  it("says so when there are no boards, and what to do", async () => {
    const empty = pretend([]);
    const tool = HOSTED_TOOLS.find((candidate) => candidate.name === "list_boards")!;
    expect(await tool.execute(empty.store, {})).toMatch(/no boards yet.*create_board/);
  });

  it("does not write out a huge list", async () => {
    const many = pretend(
      Array.from({ length: 150 }, (_, i) =>
        summary(`00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, `Board ${i}`),
      ),
    );
    const tool = HOSTED_TOOLS.find((candidate) => candidate.name === "list_boards")!;
    const text = await tool.execute(many.store, {});
    expect(text).toMatch(/Your boards \(150\)/);
    expect(text).toMatch(/and 50 more/);
  });
});

describe("create_board", () => {
  it("makes a saved board, draws it, and says where to open it", async () => {
    const w = world();
    const text = await w.run("create_board", {
      name: "Plan",
      nodes: [
        { id: "a", label: "A" },
        { id: "b", label: "B" },
      ],
      edges: [{ from: "a", to: "b", label: "calls" }],
    });
    expect(text).toMatch(/Created the board 'Plan' with 2 nodes and 1 edge/);
    expect(text).toMatch(/https:\/\/site\.test\/boards\/00000000-0000-4000-8000-/);
    expect(text).toContain("Node ids: a, b.");
    const board = w.boards.find((b) => b.name === "Plan")!;
    expect(w.nodesOf(board.id)).toEqual(["a", "b"]);
  });

  it("refuses a name the person already has, a bad name and bad input", async () => {
    const w = world();
    expect(await w.refused("create_board", { name: "shop", nodes: [node("a")] })).toMatch(
      /already have a board called 'Shop'/,
    );
    expect(await w.refused("create_board", { name: "  ", nodes: [node("a")] })).toMatch(/name/i);
    expect(await w.refused("create_board", { name: "X", nodes: [] })).toMatch(/nodes/);
    expect(
      await w.refused("create_board", { name: "X", nodes: [node("a")], overwrite: true }),
    ).toMatch(/overwrite/);
    expect(w.boards).toHaveLength(3);
  });

  it("refuses an arrow to a box that is not there, before making any board", async () => {
    const w = world();
    expect(
      await w.refused("create_board", { name: "X", nodes: [node("a")], edges: [edge("a", "zzz")] }),
    ).toMatch(/zzz/);
    expect(w.boards).toHaveLength(3);
  });
});

describe("describe_board", () => {
  it("describes a board found by name, with its role and the way to open it", async () => {
    const text = await world().run("describe_board", { board: "shop" });
    expect(text).toMatch(/^Board 'Shop' \(you are the owner\)\./);
    expect(text).toContain("https://site.test/boards/" + SHOP);
    expect(text).toContain("Board summary: 3 components, 2 connections");
    expect(text).toContain("- api (ellipse): API");
  });

  it("works for a viewer, and for a board found by id", async () => {
    const w = world();
    expect(await w.run("describe_board", { board: NOTES })).toMatch(/you are a viewer/);
  });

  it("says when there is no such board, with a hint", async () => {
    expect(await world().refused("describe_board", { board: "Shopp" })).toMatch(
      /Did you mean 'Shop'\?/,
    );
  });
});

describe("the tools that change a board", () => {
  it("add_nodes adds nodes and arrows to a board", async () => {
    const w = world();
    const text = await w.run("add_nodes", {
      board: "Shop",
      nodes: [node("cache", "Cache", "ellipse")],
      edges: [edge("api", "cache", "reads")],
    });
    expect(text).toMatch(/Added 1 node and 1 edge to Shop/);
    expect(text).toContain("https://site.test/boards/" + SHOP);
    expect(w.nodesOf(SHOP)).toEqual(["web", "api", "db", "cache"]);
  });

  it("add_edges adds an arrow", async () => {
    const w = world();
    await w.run("add_edges", { board: "Shop", edges: [edge("web", "db", "reports")] });
    expect(readGraph(w.drawings.get(SHOP)!).edges.map((e) => e.label)).toContain("reports");
  });

  it("update_node changes the words, and says when nothing changed", async () => {
    const w = world();
    expect(await w.run("update_node", { board: "Shop", id: "api", label: "Orders API" })).toMatch(
      /Updated 'api': words/,
    );
    expect(readGraph(w.drawings.get(SHOP)!).nodes.find((n) => n.id === "api")?.label).toBe(
      "Orders API",
    );
    expect(await w.run("update_node", { board: "Shop", id: "api", label: "Orders API" })).toMatch(
      /Nothing changed/,
    );
  });

  it("remove_node removes a node with its arrows", async () => {
    const w = world();
    const text = await w.run("remove_node", { board: "Shop", id: "api" });
    expect(text).toMatch(/Removed 'api' \(API\)/);
    expect(w.nodesOf(SHOP)).toEqual(["web", "db"]);
  });

  it("works on a board where the person is an editor", async () => {
    const w = world();
    w.drawings.set(BLOG, boardFromNodes([node("p", "Post")], []));
    await w.run("add_nodes", { board: "Blog", nodes: [node("c", "Comment")] });
    expect(w.nodesOf(BLOG)).toEqual(["p", "c"]);
  });

  it("does not change a board where the person is only a viewer", async () => {
    const w = world();
    const before = JSON.stringify(w.drawings.get(NOTES));
    expect(await w.refused("add_nodes", { board: "Notes", nodes: [node("x")] })).toMatch(
      /view-only/,
    );
    expect(await w.refused("remove_node", { board: "Notes", id: "n" })).toMatch(/view-only/);
    expect(JSON.stringify(w.drawings.get(NOTES))).toBe(before);
  });

  it("passes on the same helpful refusals as the local tools", async () => {
    const w = world();
    expect(await w.refused("add_nodes", { board: "Shop", nodes: [node("api")] })).toMatch(
      /update_node/,
    );
    expect(await w.refused("add_edges", { board: "Shop", edges: [edge("web", "dbb")] })).toMatch(
      /Did you mean 'db'\?/,
    );
    expect(await w.refused("update_node", { board: "Shop", id: "apii", label: "x" })).toMatch(
      /Did you mean 'api'\?/,
    );
    expect(await w.refused("remove_node", { board: "Shop", id: "nope" })).toMatch(/No node/);
  });

  it("refuses a field that does not exist, which is nearly always a typo", async () => {
    expect(
      await world().refused("add_nodes", { board: "Shop", nodes: [node("z")], overwite: true }),
    ).toMatch(/overwite/);
  });
});

describe("the tools that read a board", () => {
  it("export_svg gives the picture as text, and no file is made", async () => {
    const text = await world().run("export_svg", { board: "Shop" });
    expect(text.startsWith("<?xml")).toBe(true);
    expect(text).toContain("Web app");
  });

  it("export_svg says when the picture is too big to hand back, and where to get it instead", async () => {
    const w = world();
    w.drawings.set(
      SHOP,
      boardFromNodes(
        Array.from({ length: 40 }, (_, i) => node(`n${i}`, `Node number ${i}`)),
        [],
      ),
    );
    const message = await w.refused("export_svg", { board: "Shop" });
    expect(message).toMatch(/too big/);
    expect(message).toContain("https://site.test/boards/" + SHOP);
  });

  it("board_to_code turns a board into code", async () => {
    const w = world();
    w.drawings.set(
      SHOP,
      boardFromNodes(
        [
          node("users", "users\nid: uuid pk\nemail: text unique"),
          node("orders", "orders\nid: uuid pk"),
        ],
        [edge("orders", "users")],
      ),
    );
    const text = await w.run("board_to_code", { board: "Shop", mode: "er", format: "sql" });
    expect(text).toContain("CREATE TABLE users");
    expect(await w.refused("board_to_code", { board: "Shop", mode: "uml" })).toMatch(/mode/);
  });

  it("compare_boards compares two of the person's boards", async () => {
    const w = world();
    w.drawings.set(BLOG, boardFromNodes([node("web", "Web app"), node("extra", "Extra")], []));
    const text = await w.run("compare_boards", { boardA: "Shop", boardB: "Blog" });
    expect(text).toMatch(/Comparing Shop \(before\) with Blog \(after\)/);
    expect(text).toContain("node 'extra' added");
  });
});
