import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { serializeScene } from "@/lib/export/file";
import { ToolError } from "../errors";
import { createFileAccess, type FileAccess } from "../files";
import { boardToCode } from "./boardToCode";
import { createBoard } from "./createBoard";

let folder: string;
let access: FileAccess;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "makeit-code-"));
  access = await createFileAccess(folder);
  await createBoard.execute(access, {
    path: "shop.makeit",
    nodes: [
      { id: "users", label: "users\nid: uuid pk\nemail: text unique" },
      { id: "orders", label: "orders\nid: uuid pk\ntotal: integer" },
    ],
    edges: [{ from: "orders", to: "users" }],
  });
  await createBoard.execute(access, {
    path: "ui.makeit",
    nodes: [
      { id: "app", label: "App" },
      { id: "header", label: "Header" },
      { id: "footer", label: "Footer" },
    ],
    edges: [
      { from: "app", to: "header" },
      { from: "app", to: "footer" },
    ],
  });
});
afterEach(() => rm(folder, { recursive: true, force: true }));

const run = (input: object) => boardToCode.execute(access, input);
const refused = async (input: object) => {
  const error = await run(input).then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ToolError);
  return (error as ToolError).message;
};

describe("board_to_code: an ER diagram", () => {
  it("writes the SQL and the Prisma schema, with the foreign key an arrow stands for", async () => {
    const text = await run({ path: "shop.makeit", mode: "er" });
    expect(text).toContain("CREATE TABLE users");
    expect(text).toContain("user_id uuid NOT NULL REFERENCES users (id)");
    expect(text).toMatch(/model User \{/);
    expect(text).toMatch(/model Order \{/);
    expect(text).toMatch(/2 tables/);
  });

  it("can write only one of them", async () => {
    const sql = await run({ path: "shop.makeit", mode: "er", format: "sql" });
    expect(sql).toContain("CREATE TABLE users");
    expect(sql).not.toMatch(/model User \{/);
    const prisma = await run({ path: "shop.makeit", mode: "er", format: "prisma" });
    expect(prisma).toMatch(/model User \{/);
    expect(prisma).not.toContain("CREATE TABLE");
  });

  it("puts the code in fenced blocks an agent can copy", async () => {
    const text = await run({ path: "shop.makeit", mode: "er" });
    expect(text).toMatch(/```sql\n[\s\S]*CREATE TABLE[\s\S]*```/);
    expect(text).toMatch(/```prisma\n[\s\S]*model User[\s\S]*```/);
  });
});

describe("board_to_code: a component tree", () => {
  it("lists the folders and gives every file", async () => {
    const text = await run({ path: "ui.makeit", mode: "components" });
    expect(text).toContain("components/App/App.tsx");
    expect(text).toContain("components/App/Header/Header.tsx");
    expect(text).toContain("components/App/Footer/Footer.tsx");
    expect(text).toMatch(/export function Header\(\)/);
    expect(text).toMatch(/3 components/);
  });

  it("shows a folder tree first", async () => {
    const text = await run({ path: "ui.makeit", mode: "components" });
    expect(text.indexOf("Folders:")).toBeGreaterThan(-1);
    expect(text.indexOf("Folders:")).toBeLessThan(text.indexOf("export function"));
  });

  it("does not write out an endless list of files", async () => {
    await createBoard.execute(access, {
      path: "big.makeit",
      nodes: [
        { id: "root", label: "Root" },
        ...Array.from({ length: 70 }, (_, i) => ({ id: `c${i}`, label: `Part${i}` })),
      ],
      edges: Array.from({ length: 70 }, (_, i) => ({ from: "root", to: `c${i}` })),
    });
    const text = await run({ path: "big.makeit", mode: "components" });
    expect(text).toMatch(/more files/);
  });
});

describe("board_to_code: what can not be converted", () => {
  it("passes on a warning with the code", async () => {
    await createBoard.execute(access, {
      path: "stray.makeit",
      nodes: [
        { id: "app", label: "App" },
        { id: "header", label: "Header" },
        { id: "stray", label: "Stray" },
      ],
      edges: [{ from: "app", to: "header" }],
    });
    const text = await run({ path: "stray.makeit", mode: "components" });
    expect(text).toContain("Warnings:");
    expect(text).toMatch(/"Stray" is not connected/);
    expect(text).toContain("components/App/App.tsx");
  });

  it("fails with the reasons when something stops the code, and says what to change", async () => {
    await createBoard.execute(access, {
      path: "bad.makeit",
      nodes: [
        { id: "app", label: "App" },
        { id: "choice", label: "Which page?", kind: "diamond" },
      ],
      edges: [{ from: "app", to: "choice" }],
    });
    const text = await refused({ path: "bad.makeit", mode: "components" });
    expect(text).toMatch(/Could not convert/);
    expect(text).toMatch(/diamond/);
    expect(text).toMatch(/box/);
  });

  it("fails when there is nothing in the board to turn into code", async () => {
    await createBoard.execute(access, {
      path: "notes.makeit",
      nodes: [{ id: "n", label: "Just a note", kind: "note" }],
    });
    expect(await refused({ path: "notes.makeit", mode: "er" })).toMatch(/nothing to convert/i);
    await writeFile(join(folder, "empty.makeit"), serializeScene([]));
    expect(await refused({ path: "empty.makeit", mode: "components" })).toMatch(
      /nothing to convert/i,
    );
  });

  it("explains that only box nodes are read", async () => {
    await createBoard.execute(access, {
      path: "e.makeit",
      nodes: [{ id: "n", label: "x", kind: "ellipse" }],
    });
    expect(await refused({ path: "e.makeit", mode: "er" })).toMatch(/box/);
  });
});

describe("board_to_code: care", () => {
  it("needs a mode, and only knows two", async () => {
    expect(await refused({ path: "shop.makeit" })).toMatch(/mode/);
    expect(await refused({ path: "shop.makeit", mode: "uml" })).toMatch(/mode/);
    expect(await refused({ path: "shop.makeit", mode: "er", format: "xml" })).toMatch(/format/);
  });

  it("changes nothing and writes nothing", async () => {
    const before = await readFile(join(folder, "shop.makeit"), "utf8");
    const files = await readdir(folder);
    await run({ path: "shop.makeit", mode: "er" });
    expect(await readFile(join(folder, "shop.makeit"), "utf8")).toBe(before);
    expect(await readdir(folder)).toEqual(files);
  });

  it("names the boards that are there when the file is not", async () => {
    expect(await refused({ path: "nope.makeit", mode: "er" })).toMatch(
      /nope\.makeit does not exist/,
    );
  });

  it("is a tool that only reads, and says which boxes it understands", () => {
    expect(boardToCode.name).toBe("board_to_code");
    expect(boardToCode.readOnly).toBe(true);
    expect(boardToCode.description).toMatch(/box/);
    expect(boardToCode.description).toMatch(/first line/);
  });
});
