import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { describeDiagram } from "@/lib/ai/diagramText";
import { parseScene } from "@/lib/export/file";
import { ToolError } from "../errors";
import { createFileAccess, type FileAccess } from "../files";
import { createBoard } from "./createBoard";

let folder: string;
let access: FileAccess;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "makeit-create-"));
  access = await createFileAccess(folder);
});
afterEach(() => rm(folder, { recursive: true, force: true }));

const shop = {
  path: "shop.makeit",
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

const refused = async (input: unknown) => {
  const error = await createBoard.execute(access, input).then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ToolError);
  return (error as ToolError).message;
};

describe("create_board", () => {
  it("writes a board file that Make IT can open", async () => {
    await createBoard.execute(access, shop);
    const parsed = parseScene(await readFile(join(folder, "shop.makeit"), "utf8"));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const text = describeDiagram(parsed.elements);
    expect(text).toContain("3 components, 2 connections, 1 note");
    expect(text).toContain('Web app -> API: "HTTPS"');
    expect(text).toContain("API -> Database");
  });

  it("says what it made and the ids to use next", async () => {
    const text = await createBoard.execute(access, shop);
    expect(text).toMatch(/shop\.makeit/);
    expect(text).toMatch(/4 nodes/);
    expect(text).toMatch(/2 edges/);
    for (const id of ["web", "api", "db", "todo"]) expect(text).toContain(id);
  });

  it("makes a box when no kind is given", async () => {
    await createBoard.execute(access, { path: "a.makeit", nodes: [{ id: "a", label: "A" }] });
    const parsed = parseScene(await readFile(join(folder, "a.makeit"), "utf8"));
    expect(parsed.ok && parsed.elements.find((element) => element.id === "a")?.type).toBe(
      "rectangle",
    );
  });

  it("works without any arrows", async () => {
    const text = await createBoard.execute(access, {
      path: "a.makeit",
      nodes: [{ id: "a", label: "A" }],
    });
    expect(text).toMatch(/0 edges/);
  });

  it("makes the folders in the path", async () => {
    await createBoard.execute(access, { ...shop, path: "designs/2026/shop.makeit" });
    expect(await readdir(join(folder, "designs", "2026"))).toEqual(["shop.makeit"]);
  });

  it("never replaces a file unless told to", async () => {
    await writeFile(join(folder, "shop.makeit"), "mine");
    const text = await refused(shop);
    expect(text).toMatch(/already exists/);
    expect(text).toMatch(/overwrite: true/);
    expect(await readFile(join(folder, "shop.makeit"), "utf8")).toBe("mine");
  });

  it("replaces a file when told to", async () => {
    await writeFile(join(folder, "shop.makeit"), "old");
    await createBoard.execute(access, { ...shop, overwrite: true });
    expect(parseScene(await readFile(join(folder, "shop.makeit"), "utf8")).ok).toBe(true);
  });

  it("refuses a path outside the folder, and writes nothing", async () => {
    expect(await refused({ ...shop, path: "../shop.makeit" })).toMatch(/outside the folder/);
    expect(await refused({ ...shop, path: "shop.txt" })).toMatch(/must end in \.makeit/);
    expect(await readdir(folder)).toEqual([]);
  });

  it("refuses an arrow to a box that is not there, with a hint", async () => {
    const text = await refused({ ...shop, edges: [{ from: "api", to: "dbb" }] });
    expect(text).toMatch(/Did you mean 'db'\?/);
    expect(await readdir(folder)).toEqual([]);
  });

  it("refuses two boxes with the same id", async () => {
    expect(
      await refused({ ...shop, nodes: [...shop.nodes, { id: "web", label: "Again" }] }),
    ).toMatch(/twice/);
  });

  it("refuses ids that would clash with the names it gives the pieces", async () => {
    expect(await refused({ ...shop, nodes: [{ id: "a:label", label: "A" }], edges: [] })).toMatch(
      /nodes\[0\]\.id/,
    );
    expect(await refused({ ...shop, nodes: [{ id: "a>b", label: "A" }], edges: [] })).toMatch(
      /nodes\[0\]\.id/,
    );
    expect(await refused({ ...shop, nodes: [{ id: "a ", label: "A" }], edges: [] })).toMatch(
      /nodes\[0\]\.id/,
    );
  });

  it("accepts ids with spaces, dashes, dots and other alphabets", async () => {
    await createBoard.execute(access, {
      path: "a.makeit",
      nodes: [
        { id: "auth service", label: "Auth" },
        { id: "user-db", label: "DB" },
        { id: "v1.2", label: "V" },
        { id: "données", label: "D" },
      ],
    });
    expect(await readdir(folder)).toEqual(["a.makeit"]);
  });

  it("refuses nothing-to-draw, a wrong kind, a label that is empty or too long, and too many nodes", async () => {
    expect(await refused({ path: "a.makeit", nodes: [] })).toMatch(/nodes/);
    expect(
      await refused({ path: "a.makeit", nodes: [{ id: "a", label: "A", kind: "circle" }] }),
    ).toMatch(/nodes\[0\]\.kind/);
    expect(await refused({ path: "a.makeit", nodes: [{ id: "a", label: "  " }] })).toMatch(
      /nodes\[0\]\.label/,
    );
    expect(
      await refused({ path: "a.makeit", nodes: [{ id: "a", label: "x".repeat(201) }] }),
    ).toMatch(/nodes\[0\]\.label/);
    const many = Array.from({ length: 101 }, (_, i) => ({ id: `n${i}`, label: "x" }));
    expect(await refused({ path: "a.makeit", nodes: many })).toMatch(/nodes/);
  });

  it("refuses an option it does not know, such as a misspelled overwrite", async () => {
    expect(await refused({ ...shop, overwite: true })).toMatch(/overwite/);
  });

  it("has a description that tells an agent how to use it", () => {
    expect(createBoard.name).toBe("create_board");
    expect(createBoard.readOnly).toBe(false);
    expect(createBoard.description).toMatch(/overwrite/);
    expect(createBoard.description).toMatch(/layout/i);
  });
});
