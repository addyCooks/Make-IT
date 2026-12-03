import { z } from "zod";
import { codeFrom } from "../core/read";
import { defineTool } from "./define";
import { boardPath } from "./schemas";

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
    return codeFrom(await access.readBoard(path), { mode, format }, path);
  },
});
