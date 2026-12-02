import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { toAbsolutePoints } from "@/lib/elements/linear";
import type { LinearElement } from "@/lib/elements/types";
import { serializeScene } from "@/lib/export/file";
import { ToolError } from "../errors";
import { createFileAccess, type FileAccess } from "../files";
import { readGraph } from "../graph/read";
import { createBoard } from "./createBoard";
import { removeNode } from "./removeNode";

let folder: string;
let access: FileAccess;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "makeit-remove-"));
  access = await createFileAccess(folder);
  await createBoard.execute(access, {
    path: "shop.makeit",
    nodes: [
      { id: "web", label: "Web app" },
      { id: "api", label: "API" },
      { id: "db", label: "Database", kind: "diamond" },
      { id: "todo", label: "Add caching", kind: "note" },
    ],
    edges: [
      { from: "web", to: "api", label: "HTTPS" },
      { from: "api", to: "db", label: "SQL" },
      { from: "web", to: "db" },
    ],
  });
});
afterEach(() => rm(folder, { recursive: true, force: true }));

const board = () => access.readBoard("shop.makeit");
const refused = async (input: unknown) => {
  const error = await removeNode.execute(access, input).then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ToolError);
  return (error as ToolError).message;
};

describe("remove_node", () => {
  it("removes the box, its words, and every arrow that was stuck to it, with their words", async () => {
    await removeNode.execute(access, { path: "shop.makeit", id: "api" });
    const ids = (await board()).map((element) => element.id);
    for (const gone of ["api", "api:label", "web>api", "web>api:label", "api>db", "api>db:label"]) {
      expect(ids).not.toContain(gone);
    }
    expect(ids).toContain("web>db");
    const graph = readGraph(await board());
    expect(graph.nodes.map((n) => n.id)).toEqual(["web", "db", "todo"]);
    expect(graph.edges.map((e) => [e.from, e.to])).toEqual([["web", "db"]]);
  });

  it("says what went with it", async () => {
    const text = await removeNode.execute(access, { path: "shop.makeit", id: "api" });
    expect(text).toMatch(/Removed 'api'/);
    expect(text).toMatch(/2 edges/);
    expect(text).toMatch(/web -> api/);
    expect(text).toMatch(/api -> db/);
    expect(text).toMatch(/3 nodes and 1 edge remain/);
  });

  it("leaves the other boxes and arrows exactly as they were", async () => {
    const before = await board();
    await removeNode.execute(access, { path: "shop.makeit", id: "todo" });
    const after = await board();
    for (const element of after) expect(before.find((e) => e.id === element.id)).toEqual(element);
    expect(after).toHaveLength(before.length - 1);
  });

  it("removes a sticky note, which has no words of its own to remove", async () => {
    await removeNode.execute(access, { path: "shop.makeit", id: "todo" });
    expect(readGraph(await board()).nodes.map((n) => n.id)).toEqual(["web", "api", "db"]);
  });

  it("refuses a node that is not there, with a hint, and changes nothing", async () => {
    const before = await readFile(join(folder, "shop.makeit"), "utf8");
    const text = await refused({ path: "shop.makeit", id: "apii" });
    expect(text).toMatch(/Did you mean 'api'\?/);
    expect(await readFile(join(folder, "shop.makeit"), "utf8")).toBe(before);
  });

  it("removes all the words typed into a box drawn by hand, and lets an arrow that stuck to it go", async () => {
    const box = createElement("rectangle", { id: "b1", x: 0, y: 0, width: 160, height: 80 });
    const one = createElement("text", {
      id: "t1",
      text: "users",
      x: 20,
      y: 10,
      width: 60,
      height: 25,
    });
    const two = createElement("text", {
      id: "t2",
      text: "email",
      x: 20,
      y: 45,
      width: 60,
      height: 25,
    });
    const other = createElement("rectangle", { id: "b2", x: 400, y: 0, width: 160, height: 80 });
    const loose = createElement("arrow", {
      id: "a1",
      x: 160,
      y: 40,
      width: 240,
      height: 0,
      points: [
        { x: 0, y: 0 },
        { x: 240, y: 0 },
      ],
      startBinding: { elementId: "b1" },
      endBinding: null,
    });
    await writeFile(join(folder, "hand.makeit"), serializeScene([box, one, two, other, loose]));
    await removeNode.execute(access, { path: "hand.makeit", id: "b1" });
    const after = await access.readBoard("hand.makeit");
    expect(after.map((e) => e.id)).toEqual(["b2", "a1"]);
    const arrow = after.find((e) => e.id === "a1") as LinearElement;
    expect(arrow.startBinding).toBeNull();
    expect(toAbsolutePoints(arrow)).toHaveLength(2);
  });

  it("has a description that says it removes the arrows too", () => {
    expect(removeNode.name).toBe("remove_node");
    expect(removeNode.readOnly).toBe(false);
    expect(removeNode.description).toMatch(/arrows/);
  });
});
