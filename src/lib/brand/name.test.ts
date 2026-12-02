import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The project is called Make IT. It used to be called REA, and this keeps that old name from creeping back
 * into anything a visitor or a reader can see: the pages, the messages, the comments and the docs.
 *
 * What is deliberately NOT checked: the names the browser stores things under (the "rea" IndexedDB database,
 * the "rea.identity" key, ...) and the old ".rea" file type that is still opened. Renaming those would make
 * people lose the boards saved in their browsers, so they keep their old name on purpose (see docs/brand.md).
 */
const root = process.cwd();

function filesIn(dir: string, extensions: string[]): string[] {
  const start = join(root, dir);
  if (!existsSync(start)) return [];
  const found: string[] = [];
  const walk = (folder: string) => {
    for (const name of readdirSync(folder)) {
      if (name === "node_modules" || name === ".next" || name.startsWith(".")) continue;
      const path = join(folder, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (extensions.some((extension) => name.endsWith(extension))) found.push(path);
    }
  };
  walk(start);
  return found;
}

const isTest = (path: string) => /\.(test|spec)\.[tj]sx?$/.test(path);
const shown = (path: string) => relative(root, path).replaceAll("\\", "/");

/** The files (and the line numbers) where the old name is used as a word. */
function oldNameIn(paths: string[]): string[] {
  const hits: string[] = [];
  for (const path of paths) {
    readFileSync(path, "utf8")
      .split(/\r?\n/)
      .forEach((line, index) => {
        if (/\bREA\b/.test(line)) hits.push(`${shown(path)}:${index + 1}  ${line.trim()}`);
      });
  }
  return hits;
}

describe("the project is called Make IT, not REA", () => {
  it("nothing in the website's code, messages or comments says REA", () => {
    const code = [
      ...filesIn("src", [".ts", ".tsx"]),
      ...filesIn("server", [".js"]),
      ...filesIn("dev-backend", [".mjs"]),
      ...filesIn("scripts", [".mjs", ".ts"]),
      ...filesIn("supabase", [".sql"]),
    ].filter((path) => !isTest(path));
    expect(oldNameIn(code)).toEqual([]);
  });

  it("the README, CLAUDE.md and the docs say Make IT (docs/brand.md may mention the old name)", () => {
    const docs = [
      join(root, "README.md"),
      join(root, "CLAUDE.md"),
      ...filesIn("docs", [".md"]).filter((path) => shown(path) !== "docs/brand.md"),
    ];
    expect(oldNameIn(docs)).toEqual([]);
  });

  it("every page title says Make IT", () => {
    // (the home page's own file is skipped: its "title:" lines are the names of its features, and its
    // page title comes from the layout)
    const pages = filesIn("src/app", [".tsx"])
      .filter((path) => /(page|layout)\.tsx$/.test(path))
      .filter((path) => shown(path) !== "src/app/page.tsx");
    const titles: { page: string; title: string }[] = [];
    for (const page of pages) {
      const source = readFileSync(page, "utf8");
      for (const match of source.matchAll(/\btitle:\s*"([^"]+)"/g)) {
        titles.push({ page: shown(page), title: match[1] });
      }
    }
    expect(titles.length).toBeGreaterThanOrEqual(7); // the home page and the six others
    expect(titles.filter(({ title }) => !title.includes("Make IT"))).toEqual([]);
  });

  it("only the code that reads old files and the file picker know the old .rea ending", () => {
    const allowed = new Set(["src/lib/export/file.ts", "src/components/board/menu/Menu.tsx"]);
    const hits = filesIn("src", [".ts", ".tsx"])
      .filter((path) => !isTest(path) && !allowed.has(shown(path)))
      .filter((path) => /\.rea\b/.test(readFileSync(path, "utf8")))
      .map(shown);
    expect(hits).toEqual([]);
  });
});
