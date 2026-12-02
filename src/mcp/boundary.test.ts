import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findBrowserOnlyCode, sourceFilesIn } from "./testing/importWalker";

// The MCP server runs in plain Node, so nothing it uses may need a browser. This follows every import (our own
// files and the @/ ones) from every file in src/mcp and fails if one of them reaches React, Zustand, the DOM and so on.

describe("findBrowserOnlyCode", () => {
  async function fixture(files: Record<string, string>) {
    const dir = await mkdtemp(join(tmpdir(), "makeit-walker-"));
    for (const [name, text] of Object.entries(files)) {
      await mkdir(join(dir, name, ".."), { recursive: true });
      await writeFile(join(dir, name), text);
    }
    return dir;
  }

  it("finds nothing in clean code", async () => {
    const dir = await fixture({
      "a.ts": 'import { b } from "./b";\nexport const a = b;',
      "b.ts": "export const b = 1;",
    });
    expect(await findBrowserOnlyCode([join(dir, "a.ts")], dir)).toEqual([]);
    await rm(dir, { recursive: true, force: true });
  });

  it("finds a browser-only import, even a long way down the chain", async () => {
    const dir = await fixture({
      "a.ts": 'import { b } from "./b";\nexport const a = b;',
      "b.ts": 'import { c } from "./deep/c";\nexport const b = c;',
      "deep/c.ts": 'import { useState } from "react";\nexport const c = useState;',
    });
    const found = await findBrowserOnlyCode([join(dir, "a.ts")], dir);
    expect(found).toEqual([{ file: "deep/c.ts", problem: 'imports "react"' }]);
    await rm(dir, { recursive: true, force: true });
  });

  it("finds the use of a browser object, but not the word in a comment or a text", async () => {
    const dir = await fixture({
      "a.ts": '// the window is open\nexport const a = "window";\nexport const b = document.title;',
    });
    const found = await findBrowserOnlyCode([join(dir, "a.ts")], dir);
    expect(found).toEqual([{ file: "a.ts", problem: "uses document" }]);
    await rm(dir, { recursive: true, force: true });
  });
});

describe("the MCP server code", () => {
  it("reaches nothing that needs a browser", async () => {
    const found = await findBrowserOnlyCode(await sourceFilesIn("src/mcp"), process.cwd());
    expect(found).toEqual([]);
  });
});
