import type { SceneElement } from "@/lib/elements/types";
import { folderTree, generateComponentFiles, type GeneratedFile } from "./componentFiles";
import { readComponentTree } from "./components";
import type { Problem } from "./diagram";
import { readEr } from "./er";
import { generatePrisma } from "./prisma";
import { generateSql } from "./sql";

/** The two ways a drawing can be read. */
export type CodeMode = "er" | "components";

interface Common {
  /** False when something in the drawing stops code from being made (see the errors in `problems`). */
  ok: boolean;
  /** True when the drawing is fine but has nothing in it to turn into code yet. */
  empty: boolean;
  problems: Problem[];
}

export interface ErCode extends Common {
  mode: "er";
  sql: string;
  prisma: string;
}

export interface ComponentCode extends Common {
  mode: "components";
  files: GeneratedFile[];
  /** The files as a tree for people to read. */
  folders: string;
}

export type CodeResult = ErCode | ComponentCode;

/**
 * Everything the code panel shows for a drawing: reads it in the chosen mode and writes the code. When the
 * drawing can not be converted there is no code, only the problems, which say what to fix.
 */
export function generateCode(elements: readonly SceneElement[], mode: CodeMode): CodeResult {
  if (mode === "er") {
    const { schema, problems } = readEr(elements);
    return {
      mode,
      ok: schema !== null,
      empty: schema !== null && schema.tables.length === 0,
      problems,
      sql: schema ? generateSql(schema) : "",
      prisma: schema ? generatePrisma(schema) : "",
    };
  }
  const { tree, problems } = readComponentTree(elements);
  const files = tree ? generateComponentFiles(tree) : [];
  return {
    mode,
    ok: tree !== null,
    empty: tree !== null && tree.components.length === 0,
    problems,
    files,
    folders: folderTree(files.map((file) => file.path)),
  };
}
