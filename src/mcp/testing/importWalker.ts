import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";

// A tool for the tests: it follows every import from some files and reports code that needs a browser. It is not part
// of the server.

export interface BrowserOnlyFinding {
  /** The file, relative to the base folder, with forward slashes. */
  file: string;
  problem: string;
}

/** Packages and parts of this project that only make sense in a browser or in the React app. */
const BAD_IMPORT =
  /^(react|react-dom|zustand|next|yjs|y-[a-z-]+|@supabase\/.+|@\/store|@\/components|@\/app)(\/.*)?$/;
/** Things a browser provides and Node does not. */
const BROWSER_GLOBAL =
  /\b(document|window|localStorage|sessionStorage|indexedDB|navigator|HTMLCanvasElement|OffscreenCanvas|Path2D|requestAnimationFrame)\b/;
const ENDINGS = [".ts", ".tsx", ".mts", ".js"];

const withoutComments = (code: string) =>
  code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
/** Quoted text is not code: a message that says "the window" is no use of `window`. */
const withoutStrings = (code: string) => code.replace(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g, '""');

function resolveImport(from: string, spec: string, base: string): string | null {
  const target = spec.startsWith("@/")
    ? join(base, "src", spec.slice(2))
    : spec.startsWith(".")
      ? resolve(dirname(from), spec)
      : null;
  if (!target) return null;
  for (const candidate of [...ENDINGS.map((ending) => target + ending), join(target, "index.ts")]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/** The files under `dir` that are code (not tests, not this folder of test tools), as full paths. */
export async function sourceFilesIn(
  dir: string,
  skipFolders: readonly string[] = ["testing"],
): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(resolve(dir), { withFileTypes: true })) {
    const full = join(resolve(dir), entry.name);
    if (entry.isDirectory()) {
      if (!skipFolders.includes(entry.name))
        files.push(...(await sourceFilesIn(full, skipFolders)));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|e2e)\.tsx?$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files.sort();
}

/** Follows the imports of `entries` (`@/` means `<base>/src/`) and lists what needs a browser, in a steady order. */
export async function findBrowserOnlyCode(
  entries: readonly string[],
  base: string,
  options: { allow?: readonly string[] } = {},
): Promise<BrowserOnlyFinding[]> {
  /** A package named in `allow` (and anything inside it) is let through. */
  const allowed = (spec: string) =>
    (options.allow ?? []).some((name) => spec === name || spec.startsWith(`${name}/`));
  const seen = new Set<string>();
  const findings: BrowserOnlyFinding[] = [];
  const nameOf = (file: string) => relative(base, file).split("\\").join("/");

  async function visit(file: string): Promise<void> {
    if (seen.has(file)) return;
    seen.add(file);
    const code = withoutComments(await readFile(file, "utf8"));
    const problems = new Set<string>();
    for (const match of code.matchAll(
      /(?:import|export)\s[^"';]*?from\s+["']([^"']+)["']|import\s*\(?\s*["']([^"']+)["']/g,
    )) {
      const spec = match[1] ?? match[2];
      if (BAD_IMPORT.test(spec) && !allowed(spec)) problems.add(`imports "${spec}"`);
      const next = resolveImport(file, spec, base);
      if (next) await visit(next);
    }
    const used = withoutStrings(code).match(BROWSER_GLOBAL);
    if (used) problems.add(`uses ${used[0]}`);
    for (const problem of problems) findings.push({ file: nameOf(file), problem });
  }

  for (const entry of entries) await visit(resolve(entry));
  return findings.sort(
    (a, b) => a.file.localeCompare(b.file) || a.problem.localeCompare(b.problem),
  );
}
