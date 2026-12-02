import { z } from "zod";
import { elementsToSvg } from "@/lib/export/svg";
import { ToolError } from "../errors";
import { createNodeSvgDeps } from "../svgDeps";
import { defineTool } from "./define";
import { boardPath } from "./schemas";

export const exportSvg = defineTool({
  name: "export_svg",
  title: "Export a board as a picture",
  description:
    "Draws a board as an SVG picture (the hand-drawn look, as in Make IT) and saves it as a file next to the board, or at outputPath. " +
    "The file must not exist yet: an existing file is never replaced unless overwrite is true. The picture is a new file; the board is not changed. " +
    "Options: theme (light or dark), background (true paints the paper colour), scale (1 to 3, how big the picture is shown).",
  readOnly: false,
  inputSchema: {
    path: boardPath,
    outputPath: z
      .string()
      .min(1)
      .max(300)
      .optional()
      .describe(
        "Where to write the picture, inside the folder, ending in .svg. Default: the board's name with .svg.",
      ),
    overwrite: z
      .boolean()
      .default(false)
      .describe("Replace the file if it already exists. Default false."),
    theme: z.enum(["light", "dark"]).default("light"),
    background: z
      .boolean()
      .default(true)
      .describe("Paint the paper colour behind the drawing. Default true."),
    scale: z
      .number()
      .int()
      .min(1)
      .max(3)
      .default(1)
      .describe("1, 2 or 3: how big the picture is shown."),
  },
  async run({ path, outputPath, overwrite, theme, background, scale }, access) {
    const elements = await access.readBoard(path);
    const picture = elementsToSvg(elements, { background, theme, scale }, createNodeSvgDeps());
    if (picture === null) {
      throw new ToolError(
        `There is nothing to draw: ${path} is empty. Add nodes first (create_board or add_nodes).`,
      );
    }
    const target = outputPath ?? path.replace(/\.makeit$/i, ".svg");
    const written = await access.writeText(target, picture, { overwrite, extensions: [".svg"] });
    const size = /<svg[^>]* width="(\d+)" height="(\d+)"/.exec(picture);
    const kilobytes = Math.max(1, Math.round(Buffer.byteLength(picture) / 1024));
    return `Wrote ${written} (${kilobytes} KB${size ? `, ${size[1]} x ${size[2]} px` : ""}). Open it in a browser or any image viewer. The board file was not changed.`;
  },
});
