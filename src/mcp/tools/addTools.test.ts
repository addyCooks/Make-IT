import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { serializeScene } from "@/lib/export/file";
import { ToolError } from "../errors";
import { createFileAccess, type FileAccess } from "../files";
import { readGraph } from "../graph/read";
import { addEdges } from "./addEdges";
import { addNodes } from "./addNodes";
import { createBoard } from "./createBoard";
import type { ToolDefinition } from "./define";

let folder: string;
let access: FileAccess;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "makeit-add-"));
  access = await createFileAccess(folder);
  await createBoard.execute(access, {
    path: "shop.makeit",
    nodes: [
      { id: "web", label: "Web app" },
      { id: "api", label: "API" },
      { id: "db", label: "Database", kind: "diamond" },
    ],
    edges: [
      { from: "web", to: "api" },
      { from: "api", to: "db" },
    ],
  });
});
afterEach(() => rm(folder, { recursive: true, force: true }));

const board = async (path = "shop.makeit") => access.readBoard(path);
const graph = async () => readGraph(await board());
const refused = async (tool: ToolDefinition, input: unknown) => {
  const error = await tool.execute(access, input).then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ToolError);
  return (error as ToolError).message;
};

describe("add_edges", () => {
  it("adds an arrow between two boxes that are on the board", async () => {
    const text = await addEdges.execute(access, {
      path: "shop.makeit",
      edges: [{ from: "web", to: "db", label: "reports" }],
    });
    const edges = (await graph()).edges.map((e) => [e.from, e.to, e.label]);
    expect(edges).toContainEqual(["web", "db", "reports"]);
    expect(edges).toHaveLength(3);
    expect(text).toMatch(/Added 1 edge/);
    expect(text).toMatch(/3 nodes and 3 edges/);
  });

  it("leaves everything that was on the board exactly as it was", async () => {
    const before = await board();
    await addEdges.execute(access, { path: "shop.makeit", edges: [{ from: "db", to: "web" }] });
    const after = await board();
    for (const element of before) expect(after.find((e) => e.id === element.id)).toEqual(element);
    expect(after.length).toBeGreaterThan(before.length);
  });

  it("leaves no temporary files behind", async () => {
    await addEdges.execute(access, { path: "shop.makeit", edges: [{ from: "db", to: "web" }] });
    expect(await readdir(folder)).toEqual(["shop.makeit"]);
  });

  it("refuses an arrow to a box that is not there, and changes nothing", async () => {
    const before = await readFile(join(folder, "shop.makeit"), "utf8");
    const text = await refused(addEdges, {
      path: "shop.makeit",
      edges: [{ from: "web", to: "dbb" }],
    });
    expect(text).toMatch(/Did you mean 'db'\?/);
    expect(await readFile(join(folder, "shop.makeit"), "utf8")).toBe(before);
  });

  it("refuses an arrow that is already there, and one from a box to itself", async () => {
    expect(
      await refused(addEdges, { path: "shop.makeit", edges: [{ from: "web", to: "api" }] }),
    ).toMatch(/already exists/);
    expect(
      await refused(addEdges, { path: "shop.makeit", edges: [{ from: "api", to: "api" }] }),
    ).toMatch(/itself/);
  });

  it("says when the board file is not there, naming the boards that are", async () => {
    expect(
      await refused(addEdges, { path: "nope.makeit", edges: [{ from: "a", to: "b" }] }),
    ).toMatch(/nope\.makeit does not exist.*shop\.makeit/);
  });

  it("needs at least one arrow", async () => {
    expect(await refused(addEdges, { path: "shop.makeit", edges: [] })).toMatch(/edges/);
  });

  it("works on a board that was drawn by hand in the app", async () => {
    const a = createElement("rectangle", { id: "uuid-1", x: 0, y: 0, width: 120, height: 60 });
    const b = createElement("rectangle", { id: "uuid-2", x: 300, y: 0, width: 120, height: 60 });
    await writeFile(join(folder, "hand.makeit"), serializeScene([a, b]));
    await addEdges.execute(access, {
      path: "hand.makeit",
      edges: [{ from: "uuid-1", to: "uuid-2" }],
    });
    expect(readGraph(await board("hand.makeit")).edges.map((e) => [e.from, e.to])).toEqual([
      ["uuid-1", "uuid-2"],
    ]);
  });
});

describe("add_nodes", () => {
  it("adds boxes, and arrows to boxes that are already there", async () => {
    const text = await addNodes.execute(access, {
      path: "shop.makeit",
      nodes: [
        { id: "cache", label: "Cache", kind: "ellipse" },
        { id: "queue", label: "Queue" },
      ],
      edges: [
        { from: "api", to: "cache", label: "reads" },
        { from: "cache", to: "queue" },
      ],
    });
    const now = await graph();
    expect(now.nodes.map((n) => n.id)).toEqual(["web", "api", "db", "cache", "queue"]);
    expect(now.edges.map((e) => [e.from, e.to])).toContainEqual(["api", "cache"]);
    expect(now.edges.map((e) => [e.from, e.to])).toContainEqual(["cache", "queue"]);
    expect(text).toMatch(/Added 2 nodes and 2 edges/);
    expect(text).toMatch(/5 nodes and 4 edges/);
  });

  it("puts the new boxes below the old drawing and leaves the old elements untouched", async () => {
    const before = await board();
    await addNodes.execute(access, {
      path: "shop.makeit",
      nodes: [{ id: "later", label: "Later" }],
    });
    const after = await board();
    for (const element of before) expect(after.find((e) => e.id === element.id)).toEqual(element);
    const bottom = Math.max(...before.map((e) => e.y + e.height));
    expect(after.find((e) => e.id === "later")!.y).toBeGreaterThan(bottom);
  });

  it("refuses an id that is already a box, and says to use update_node", async () => {
    const text = await refused(addNodes, {
      path: "shop.makeit",
      nodes: [{ id: "api", label: "Second API" }],
    });
    expect(text).toMatch(/'api' is already on the board/);
    expect(text).toMatch(/update_node/);
  });

  it("refuses an id that another element of the board already has", async () => {
    const stray = createElement("text", {
      id: "notes",
      x: 0,
      y: 900,
      text: "x",
      width: 10,
      height: 20,
    });
    await writeFile(join(folder, "hand.makeit"), serializeScene([stray]));
    expect(
      await refused(addNodes, { path: "hand.makeit", nodes: [{ id: "notes", label: "N" }] }),
    ).toMatch(/already used by another element/);
  });

  it("refuses an arrow to a box that is nowhere, and changes nothing", async () => {
    const before = await readFile(join(folder, "shop.makeit"), "utf8");
    const text = await refused(addNodes, {
      path: "shop.makeit",
      nodes: [{ id: "x", label: "X" }],
      edges: [{ from: "x", to: "warehouse" }],
    });
    expect(text).toMatch(/warehouse/);
    expect(await readFile(join(folder, "shop.makeit"), "utf8")).toBe(before);
  });

  it("needs at least one node", async () => {
    expect(await refused(addNodes, { path: "shop.makeit", nodes: [] })).toMatch(/nodes/);
  });

  it("gives each tool a name and a description an agent can use", () => {
    expect(addNodes.name).toBe("add_nodes");
    expect(addEdges.name).toBe("add_edges");
    expect(addNodes.readOnly).toBe(false);
    expect(addEdges.description).toMatch(/node ids/i);
    expect(addNodes.description).toMatch(/below/);
  });
});

describe("adding to a board that has words on its arrows", () => {
  it("never takes the words of an arrow that is already there for the new arrow", async () => {
    await addNodes.execute(access, {
      path: "shop.makeit",
      nodes: [{ id: "cache", label: "Redis cache", kind: "ellipse" }],
      edges: [{ from: "api", to: "cache", label: "reads" }],
    });
    await addEdges.execute(access, {
      path: "shop.makeit",
      edges: [{ from: "web", to: "db", label: "reports" }],
    });
    const edges = (await graph()).edges.map((e) => [e.from, e.to, e.label]);
    expect(edges).toContainEqual(["api", "cache", "reads"]);
    expect(edges).toContainEqual(["web", "db", "reports"]);
  });

  it("keeps every arrow's own words when many arrows are added one after another", async () => {
    await addNodes.execute(access, {
      path: "shop.makeit",
      nodes: [
        { id: "cache", label: "Redis cache", kind: "ellipse" },
        { id: "queue", label: "Job queue" },
      ],
      edges: [
        { from: "api", to: "cache", label: "reads" },
        { from: "api", to: "queue", label: "enqueues" },
      ],
    });
    for (const edge of [
      { from: "web", to: "db", label: "reports" },
      { from: "web", to: "queue", label: "jobs" },
      { from: "queue", to: "db", label: "results" },
      { from: "cache", to: "db", label: "misses" },
    ]) {
      await addEdges.execute(access, { path: "shop.makeit", edges: [edge] });
    }
    const labels = new Map((await graph()).edges.map((e) => [`${e.from}>${e.to}`, e.label]));
    for (const [key, label] of [
      ["web>api", ""],
      ["api>db", ""],
      ["api>cache", "reads"],
      ["api>queue", "enqueues"],
      ["web>db", "reports"],
      ["web>queue", "jobs"],
      ["queue>db", "results"],
      ["cache>db", "misses"],
    ]) {
      expect(labels.get(key), key).toBe(label);
    }
  });
});
