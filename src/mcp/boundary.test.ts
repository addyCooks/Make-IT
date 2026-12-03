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

describe("findBrowserOnlyCode: packages that are allowed", () => {
  async function fixture(files: Record<string, string>) {
    const dir = await mkdtemp(join(tmpdir(), "makeit-walker-"));
    for (const [name, text] of Object.entries(files)) {
      await mkdir(join(dir, name, ".."), { recursive: true });
      await writeFile(join(dir, name), text);
    }
    return dir;
  }

  it("lets through a package that is named as allowed, and still finds the others", async () => {
    const dir = await fixture({
      "a.ts":
        'import * as Y from "yjs";\nimport { useState } from "react";\nexport const a = [Y, useState];',
    });
    const strict = await findBrowserOnlyCode([join(dir, "a.ts")], dir);
    expect(strict.map((f) => f.problem)).toEqual(['imports "react"', 'imports "yjs"']);
    const relaxed = await findBrowserOnlyCode([join(dir, "a.ts")], dir, { allow: ["yjs"] });
    expect(relaxed).toEqual([{ file: "a.ts", problem: 'imports "react"' }]);
    await rm(dir, { recursive: true, force: true });
  });

  it("allows a package and the paths inside it, but not another package of the same family", async () => {
    const dir = await fixture({
      "a.ts":
        'import { x } from "@supabase/supabase-js";\nimport { y } from "@supabase/ssr";\nimport { z } from "y-websocket/bin/utils";\nimport { w } from "y-indexeddb";\nexport const a = [x, y, z, w];',
    });
    const found = await findBrowserOnlyCode([join(dir, "a.ts")], dir, {
      allow: ["@supabase/supabase-js", "y-websocket"],
    });
    expect(found.map((f) => f.problem)).toEqual([
      'imports "@supabase/ssr"',
      'imports "y-indexeddb"',
    ]);
    await rm(dir, { recursive: true, force: true });
  });

  it("can leave folders out when listing the files of a folder", async () => {
    const dir = await fixture({
      "a.ts": "export const a = 1;",
      "hosted/b.ts": "export const b = 2;",
      "testing/c.ts": "export const c = 3;",
    });
    const names = async (skip?: string[]) =>
      (await sourceFilesIn(dir, skip)).map((file) =>
        file.slice(dir.length + 1).replaceAll("\\", "/"),
      );
    expect(await names()).toEqual(["a.ts", "hosted/b.ts"]);
    expect(await names(["testing", "hosted"])).toEqual(["a.ts"]);
    await rm(dir, { recursive: true, force: true });
  });
});

describe("the MCP server code", () => {
  it("reaches nothing that needs a browser", async () => {
    const found = await findBrowserOnlyCode(
      await sourceFilesIn("src/mcp", ["testing", "hosted"]),
      process.cwd(),
    );
    expect(found).toEqual([]);
  });
});

describe("the hosted MCP server code", () => {
  it("uses Yjs and Supabase, which a server may, but nothing that needs a browser", async () => {
    const found = await findBrowserOnlyCode(await sourceFilesIn("src/mcp/hosted"), process.cwd(), {
      allow: ["yjs", "y-websocket", "y-protocols", "lib0", "@supabase/supabase-js"],
    });
    expect(found).toEqual([]);
  });
});
