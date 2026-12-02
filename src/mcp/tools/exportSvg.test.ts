import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { serializeScene } from "@/lib/export/file";
import { DARK_BACKGROUND, LIGHT_BACKGROUND } from "@/lib/style/theme";
import { ToolError } from "../errors";
import { createFileAccess, type FileAccess } from "../files";
import { createBoard } from "./createBoard";
import { exportSvg } from "./exportSvg";

let folder: string;
let access: FileAccess;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "makeit-svg-"));
  access = await createFileAccess(folder);
  await createBoard.execute(access, {
    path: "shop.makeit",
    nodes: [
      { id: "web", label: "Web app" },
      { id: "api", label: "API", kind: "ellipse" },
      { id: "todo", label: "Add caching", kind: "note" },
    ],
    edges: [{ from: "web", to: "api", label: "HTTPS" }],
  });
});
afterEach(() => rm(folder, { recursive: true, force: true }));

const svg = (name = "shop.svg") => readFile(join(folder, name), "utf8");
const run = (input: object = {}) => exportSvg.execute(access, { path: "shop.makeit", ...input });
const refused = async (input: object) => {
  const error = await run(input).then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ToolError);
  return (error as ToolError).message;
};
const widthOf = (text: string) => Number(/<svg[^>]* width="(\d+)"/.exec(text)![1]);

describe("export_svg", () => {
  it("writes a picture next to the board, with the same name", async () => {
    const text = await run();
    const picture = await svg();
    expect(picture.startsWith("<?xml")).toBe(true);
    expect(picture.trimEnd().endsWith("</svg>")).toBe(true);
    expect(picture).toContain("Web app");
    expect(picture).toContain("HTTPS");
    // the words of a sticky note are wrapped to the paper, so they may sit on separate lines
    expect(picture).toContain("Add");
    expect(picture).toContain("caching");
    expect(text).toMatch(/Wrote shop\.svg/);
  });

  it("draws the shapes, not only the words", async () => {
    await run();
    expect((await svg()).match(/<path /g)!.length).toBeGreaterThan(5);
  });

  it("writes where it is told, inside the folder", async () => {
    await run({ outputPath: "pictures/shop-v1.svg" });
    expect(await readdir(join(folder, "pictures"))).toEqual(["shop-v1.svg"]);
  });

  it("never replaces a file unless told to", async () => {
    await writeFile(join(folder, "shop.svg"), "mine");
    const text = await refused({});
    expect(text).toMatch(/already exists/);
    expect(text).toMatch(/overwrite: true/);
    expect(await svg()).toBe("mine");
    await run({ overwrite: true });
    expect(await svg()).toContain("<svg");
  });

  it("refuses a place outside the folder and a name that is not .svg, and writes nothing", async () => {
    expect(await refused({ outputPath: "../shop.svg" })).toMatch(/outside the folder/);
    expect(await refused({ outputPath: "shop.png" })).toMatch(/must end in \.svg/);
    expect(await readdir(folder)).toEqual(["shop.makeit"]);
  });

  it("paints a background by default, the dark one for the dark theme, and none when asked", async () => {
    await run();
    expect(await svg()).toContain(LIGHT_BACKGROUND);
    await run({ theme: "dark", overwrite: true });
    expect(await svg()).toContain(DARK_BACKGROUND);
    await run({ background: false, overwrite: true });
    const bare = await svg();
    expect(bare).not.toContain(LIGHT_BACKGROUND);
    expect(bare).not.toContain(DARK_BACKGROUND);
  });

  it("makes the picture bigger with a bigger scale", async () => {
    await run();
    const small = widthOf(await svg());
    await run({ scale: 2, overwrite: true });
    expect(widthOf(await svg())).toBeGreaterThanOrEqual(small * 2 - 1);
  });

  it("gives the same picture for the same board", async () => {
    await run();
    const first = await svg();
    await run({ overwrite: true });
    expect(await svg()).toBe(first);
  });

  it("says there is nothing to draw for an empty board", async () => {
    await writeFile(join(folder, "empty.makeit"), serializeScene([]));
    expect(await refused({ path: "empty.makeit" })).toMatch(/nothing to draw/i);
    expect(await readdir(folder)).not.toContain("empty.svg");
  });

  it("does not change the board", async () => {
    const before = await readFile(join(folder, "shop.makeit"), "utf8");
    await run();
    expect(await readFile(join(folder, "shop.makeit"), "utf8")).toBe(before);
  });

  it("refuses a scale it can not do, and an option it does not know", async () => {
    expect(await refused({ scale: 9 })).toMatch(/scale/);
    expect(await refused({ theme: "blue" })).toMatch(/theme/);
    expect(await refused({ format: "png" })).toMatch(/format/);
  });

  it("is a tool that writes a new file, and says so", () => {
    expect(exportSvg.name).toBe("export_svg");
    expect(exportSvg.readOnly).toBe(false);
    expect(exportSvg.description).toMatch(/overwrite/);
  });
});
