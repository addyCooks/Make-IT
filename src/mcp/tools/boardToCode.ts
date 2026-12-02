import { z } from "zod";
import { readComponentTree } from "@/lib/codegen/components";
import type { Problem } from "@/lib/codegen/diagram";
import { readEr } from "@/lib/codegen/er";
import { generateCode } from "@/lib/codegen/generate";
import { ToolError } from "../errors";
import { defineTool } from "./define";
import { boardPath } from "./schemas";
import { plural } from "./text";

/** The most files whose code is written out in one answer. */
const MAX_FILES_SHOWN = 40;

const fenced = (language: string, code: string) => `\`\`\`${language}\n${code.trimEnd()}\n\`\`\``;
const bullets = (problems: readonly Problem[]) =>
  problems.map((problem) => `- ${problem.message}`).join("\n");

export const boardToCode = defineTool({
  name: "board_to_code",
  title: "Turn a board into code",
  description:
    'Turns a board into code and returns it as text (no files are written; save them with your own file tools). mode "er": every box is a table (the first line is its name, then one column per line such as "email: text unique", with words like pk, unique or fk) and every arrow is a foreign key from the table it leaves to the table it points at; you get SQL and a Prisma schema (format: sql, prisma or both, default both). ' +
    'mode "components": every box is a React component (named by its first line) and an arrow means the component it leaves renders the component it points at; you get the folder tree and the files. ' +
    "Only box nodes are read: diamonds, ellipses and notes are not tables or components, and an arrow must join two boxes. Warnings come after the code; when the board can not be converted you get the reasons as an error.",
  readOnly: true,
  inputSchema: {
    path: boardPath,
    mode: z
      .enum(["er", "components"])
      .describe('"er" for tables and foreign keys, "components" for a React component tree.'),
    format: z
      .enum(["sql", "prisma", "both"])
      .optional()
      .describe('For mode "er" only: which code to write. Default both.'),
  },
  async run({ path, mode, format }, access) {
    const elements = await access.readBoard(path);
    const result = generateCode(elements, mode);
    const noun = mode === "er" ? "table" : "component";
    const errors = result.problems.filter((problem) => problem.level === "error");
    const warnings = result.problems.filter((problem) => problem.level === "warning");

    if (!result.ok) {
      throw new ToolError(
        [
          `Could not convert ${path} to code:`,
          bullets(errors),
          `Only box nodes are read as ${noun}s, and every arrow must join two boxes. Change the board (update_node, add_edges, remove_node) and try again.`,
        ].join("\n"),
      );
    }
    if (result.empty) {
      throw new ToolError(
        `There is nothing to convert yet: ${path} has no ${noun}s. Only box nodes with words in them are read as ${noun}s (not diamonds, ellipses or notes).${
          mode === "er"
            ? " The first line is the table's name, then one column per line."
            : " The first line is the component's name."
        }`,
      );
    }

    const sections: string[] = [];
    if (result.mode === "er") {
      const tables = readEr(elements).schema?.tables.length ?? 0;
      sections.push(`ER diagram: ${plural(tables, "table")}.`);
      const wanted = format ?? "both";
      if (wanted !== "prisma") sections.push(["SQL:", fenced("sql", result.sql)].join("\n"));
      if (wanted !== "sql") sections.push(["Prisma:", fenced("prisma", result.prisma)].join("\n"));
    } else {
      const components = readComponentTree(elements).tree?.components.length ?? 0;
      sections.push(
        `Component tree: ${plural(components, "component")}, ${plural(result.files.length, "file")}.`,
      );
      sections.push(["Folders:", result.folders].join("\n"));
      for (const file of result.files.slice(0, MAX_FILES_SHOWN)) {
        const language = file.path.endsWith(".tsx") ? "tsx" : "ts";
        sections.push([`${file.path}:`, fenced(language, file.content)].join("\n"));
      }
      if (result.files.length > MAX_FILES_SHOWN) {
        sections.push(`(and ${result.files.length - MAX_FILES_SHOWN} more files not shown)`);
      }
    }
    if (warnings.length > 0) sections.push(["Warnings:", bullets(warnings)].join("\n"));
    return sections.join("\n\n");
  },
});
