import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { ToolError } from "../errors";
import { createFileAccess, type FileAccess } from "../files";
import { defineTool } from "./define";

let folder: string;
let access: FileAccess;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "makeit-define-"));
  access = await createFileAccess(folder);
});
afterEach(() => rm(folder, { recursive: true, force: true }));

const echo = defineTool({
  name: "echo",
  title: "Echo",
  description: "Says back what it is told.",
  readOnly: true,
  inputSchema: {
    words: z.string().min(1),
    times: z.number().int().min(1).max(3).default(1),
    items: z.array(z.object({ id: z.string().min(1) })).optional(),
  },
  run: async ({ words, times }) => Array.from({ length: times }, () => words).join(" "),
});

const message = async (input: unknown) => {
  const error = await echo.execute(access, input).then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ToolError);
  return (error as ToolError).message;
};

describe("defineTool", () => {
  it("keeps the name, title, description and whether it only reads", () => {
    expect(echo).toMatchObject({ name: "echo", title: "Echo", readOnly: true });
    expect(echo.description).toMatch(/Says back/);
  });

  it("runs with the checked input, filling in what has a default", async () => {
    expect(await echo.execute(access, { words: "hi" })).toBe("hi");
    expect(await echo.execute(access, { words: "hi", times: 2 })).toBe("hi hi");
  });

  it("gives the folder access to the tool", async () => {
    const seen = defineTool({
      name: "seen",
      title: "Seen",
      description: "x",
      readOnly: true,
      inputSchema: {},
      run: async (_input, files) => files.root,
    });
    expect(await seen.execute(access, {})).toBe(access.root);
  });

  it("says which field is wrong and why, with the tool's name", async () => {
    const text = await message({ words: "", times: 9 });
    expect(text).toMatch(/Invalid input for echo/);
    expect(text).toMatch(/words/);
    expect(text).toMatch(/times/);
  });

  it("points at the exact place inside a list", async () => {
    expect(await message({ words: "a", items: [{ id: "ok" }, { id: "" }] })).toMatch(
      /items\[1\]\.id/,
    );
  });

  it("says when a field is missing", async () => {
    expect(await message({})).toMatch(/words/);
  });

  it("refuses a field that does not exist, which is nearly always a typo", async () => {
    expect(await message({ words: "a", wordz: "b" })).toMatch(/wordz/);
  });

  it("refuses input that is not an object", async () => {
    expect(await message("hello")).toMatch(/Invalid input for echo/);
    expect(await message(null)).toMatch(/Invalid input for echo/);
  });

  it("does not write out a long list of problems", async () => {
    const text = await message({
      words: 1,
      times: "x",
      items: Array.from({ length: 30 }, () => ({})),
    });
    expect(text.split("\n").length).toBeLessThanOrEqual(8);
  });
});
