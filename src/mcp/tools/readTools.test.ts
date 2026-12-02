import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { serializeScene } from "@/lib/export/file";
import { ToolError } from "../errors";
import { createFileAccess, type FileAccess } from "../files";
import { addNodes } from "./addNodes";
import { compareBoards } from "./compareBoards";
import { createBoard } from "./createBoard";
import type { ToolDefinition } from "./define";
import { describeBoard } from "./describeBoard";
import { removeNode } from "./removeNode";
import { updateNode } from "./updateNode";

let folder: string;
let access: FileAccess;
const shop = {
  nodes: [
    { id: "web", label: "Web app" },
    { id: "api", label: "API", kind: "ellipse" },
    { id: "db", label: "Database", kind: "diamond" },
    { id: "todo", label: "Add caching", kind: "note" },
  ],
  edges: [
    { from: "web", to: "api", label: "HTTPS" },
    { from: "api", to: "db" },
  ],
};
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "makeit-read-"));
  access = await createFileAccess(folder);
  await createBoard.execute(access, { path: "shop.makeit", ...shop });
});
afterEach(() => rm(folder, { recursive: true, force: true }));

const refused = async (tool: ToolDefinition, input: unknown) => {
  const error = await tool.execute(access, input).then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ToolError);
  return (error as ToolError).message;
};

describe("describe_board", () => {
  it("gives the text the interviewer reads", async () => {
    const text = await describeBoard.execute(access, { path: "shop.makeit" });
    expect(text).toContain("Board summary: 3 components, 2 connections, 1 note");
    expect(text).toContain('Web app -> API: "HTTPS"');
  });

  it("lists every node with its id, kind and words, and every edge", async () => {
    const text = await describeBoard.execute(access, { path: "shop.makeit" });
    expect(text).toContain("- web (box): Web app");
    expect(text).toContain("- api (ellipse): API");
    expect(text).toContain("- db (diamond): Database");
    expect(text).toContain("- todo (note): Add caching");
    expect(text).toContain('- web -> api: "HTTPS"');
    expect(text).toContain("- api -> db");
  });

  it("writes the lines of a label on one line", async () => {
    await createBoard.execute(access, {
      path: "er.makeit",
      nodes: [{ id: "users", label: "users\nid uuid\nemail text" }],
    });
    expect(await describeBoard.execute(access, { path: "er.makeit" })).toContain(
      "- users (box): users / id uuid / email text",
    );
  });

  it("says when the board is empty", async () => {
    await writeFile(join(folder, "empty.makeit"), serializeScene([]));
    const text = await describeBoard.execute(access, { path: "empty.makeit" });
    expect(text).toContain("The board is empty.");
    expect(text).not.toContain("Nodes");
  });

  it("works on a board that was drawn by hand, using the element ids", async () => {
    const a = createElement("rectangle", { id: "uuid-a", x: 0, y: 0, width: 120, height: 60 });
    const b = createElement("rectangle", { id: "uuid-b", x: 300, y: 0, width: 120, height: 60 });
    const words = createElement("text", {
      id: "t",
      text: "Users",
      x: 30,
      y: 18,
      width: 60,
      height: 25,
    });
    await writeFile(join(folder, "hand.makeit"), serializeScene([a, b, words]));
    const text = await describeBoard.execute(access, { path: "hand.makeit" });
    expect(text).toContain("- uuid-a (box): Users");
    expect(text).toContain("- uuid-b (box)");
  });

  it("changes nothing", async () => {
    const before = await readFile(join(folder, "shop.makeit"), "utf8");
    const modified = (await stat(join(folder, "shop.makeit"))).mtimeMs;
    await describeBoard.execute(access, { path: "shop.makeit" });
    expect(await readFile(join(folder, "shop.makeit"), "utf8")).toBe(before);
    expect((await stat(join(folder, "shop.makeit"))).mtimeMs).toBe(modified);
  });

  it("names the boards that are there when the file is not", async () => {
    expect(await refused(describeBoard, { path: "nope.makeit" })).toMatch(
      /nope\.makeit does not exist.*shop\.makeit/,
    );
  });

  it("is a tool that only reads", () => {
    expect(describeBoard.name).toBe("describe_board");
    expect(describeBoard.readOnly).toBe(true);
    expect(describeBoard.description).toMatch(/ids/);
  });
});

describe("compare_boards", () => {
  const compare = (a = "shop.makeit", b = "other.makeit") =>
    compareBoards.execute(access, { pathA: a, pathB: b });
  const copy = async (to = "other.makeit") => {
    await writeFile(join(folder, to), await readFile(join(folder, "shop.makeit"), "utf8"));
  };

  it("says two boards are the same when they are", async () => {
    await copy();
    expect(await compare()).toMatch(/identical/);
  });

  it("lists the nodes and edges that were added", async () => {
    await copy();
    await addNodes.execute(access, {
      path: "other.makeit",
      nodes: [{ id: "cache", label: "Cache", kind: "ellipse" }],
      edges: [{ from: "api", to: "cache", label: "reads" }],
    });
    const text = await compare();
    expect(text).toMatch(/Comparing shop\.makeit \(before\) with other\.makeit \(after\)/);
    expect(text).toContain("node 'cache' added (ellipse \"Cache\")");
    expect(text).toContain('edge api -> cache added ("reads")');
    expect(text).toMatch(/\d+ added, 0 removed/);
  });

  it("lists what was removed and what was reworded", async () => {
    await copy();
    await removeNode.execute(access, { path: "other.makeit", id: "db" });
    await updateNode.execute(access, { path: "other.makeit", id: "api", label: "Orders API" });
    const text = await compare();
    expect(text).toContain("node 'db' removed");
    expect(text).toContain("edge api -> db removed");
    expect(text).toContain('node \'api\' words changed: "API" -> "Orders API"');
  });

  it("lists a change of kind", async () => {
    await copy();
    await updateNode.execute(access, { path: "other.makeit", id: "web", kind: "diamond" });
    expect(await compare()).toContain("node 'web' kind changed: box -> diamond");
  });

  it("goes the other way round when the paths are swapped", async () => {
    await copy();
    await addNodes.execute(access, {
      path: "other.makeit",
      nodes: [{ id: "cache", label: "Cache" }],
    });
    expect(await compare("other.makeit", "shop.makeit")).toContain("node 'cache' removed");
  });

  it("also lists the element-level changes, a few lines of them", async () => {
    await copy();
    await removeNode.execute(access, { path: "other.makeit", id: "todo" });
    expect(await compare()).toMatch(/Sticky note "Add caching" removed/);
  });

  it("does not write out a huge list", async () => {
    await createBoard.execute(access, {
      path: "big.makeit",
      nodes: Array.from({ length: 80 }, (_, i) => ({ id: `n${i}`, label: `Node ${i}` })),
    });
    const text = await compare("shop.makeit", "big.makeit");
    expect(text.split("\n").length).toBeLessThan(140);
    expect(text).toMatch(/more/);
  });

  it("refuses a file that is not there, or outside the folder, and changes nothing", async () => {
    expect(await refused(compareBoards, { pathA: "shop.makeit", pathB: "nope.makeit" })).toMatch(
      /nope\.makeit does not exist/,
    );
    expect(await refused(compareBoards, { pathA: "../shop.makeit", pathB: "shop.makeit" })).toMatch(
      /outside the folder/,
    );
  });

  it("is a tool that only reads", () => {
    expect(compareBoards.name).toBe("compare_boards");
    expect(compareBoards.readOnly).toBe(true);
  });
});
