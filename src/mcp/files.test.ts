import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { parseScene } from "@/lib/export/file";
import { ToolError } from "./errors";
import { MAX_FILE_BYTES, createFileAccess, type FileAccess } from "./files";

let base: string;
let root: string;
let outside: string;
let access: FileAccess;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "makeit-mcp-"));
  root = join(base, "boards");
  outside = join(base, "outside");
  await mkdir(root);
  await mkdir(outside);
  access = await createFileAccess(root);
});
afterEach(() => rm(base, { recursive: true, force: true }));

const refused = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ToolError);
  return (error as ToolError).message;
};

describe("createFileAccess", () => {
  it("needs a folder that exists", async () => {
    expect(await refused(createFileAccess(join(base, "nope")))).toMatch(/does not exist/);
  });

  it("needs a folder, not a file", async () => {
    const file = join(base, "file.txt");
    await writeFile(file, "x");
    expect(await refused(createFileAccess(file))).toMatch(/not a folder/);
  });
});

describe("resolve: only paths inside the folder", () => {
  it("gives the full path of a file inside", async () => {
    expect(await access.resolve("a.makeit", [".makeit"])).toBe(join(access.root, "a.makeit"));
    expect(await access.resolve("sub/dir/a.makeit", [".makeit"])).toBe(
      join(access.root, "sub", "dir", "a.makeit"),
    );
  });

  it("accepts an absolute path that is inside the folder", async () => {
    const inside = join(access.root, "a.makeit");
    expect(await access.resolve(inside, [".makeit"])).toBe(inside);
  });

  it.each(["../x.makeit", "sub/../../x.makeit", "..\\x.makeit"])("refuses %s", async (path) => {
    expect(await refused(access.resolve(path, [".makeit"]))).toMatch(/outside the folder/);
  });

  it("refuses an absolute path outside the folder", async () => {
    const message = await refused(access.resolve(join(outside, "x.makeit"), [".makeit"]));
    expect(message).toMatch(/outside the folder/);
  });

  it("refuses an empty path and one with a NUL character", async () => {
    expect(await refused(access.resolve("", [".makeit"]))).toMatch(/path is empty/);
    expect(await refused(access.resolve("a\0.makeit", [".makeit"]))).toMatch(/not allowed/);
  });

  it("refuses Windows stream names and device names", async () => {
    expect(await refused(access.resolve("a.makeit:hidden", [".makeit"]))).toMatch(/not allowed/);
    expect(await refused(access.resolve("CON.makeit", [".makeit"]))).toMatch(/reserved/);
    expect(await refused(access.resolve("sub/nul.makeit", [".makeit"]))).toMatch(/reserved/);
  });

  it("refuses the wrong kind of file and says which are allowed", async () => {
    const message = await refused(access.resolve("a.txt", [".makeit"]));
    expect(message).toMatch(/must end in \.makeit/);
  });

  it("refuses a folder that is really a link to somewhere outside", async () => {
    await symlink(outside, join(access.root, "link"), "junction");
    expect(await refused(access.resolve("link/x.makeit", [".makeit"]))).toMatch(
      /outside the folder/,
    );
  });
});

describe("readBoard", () => {
  it("reads the elements of a .makeit file", async () => {
    const box = createElement("rectangle", { id: "api", x: 10, y: 20, width: 100, height: 50 });
    await access.writeBoard("a.makeit", [box], { overwrite: false });
    const elements = await access.readBoard("a.makeit");
    expect(elements.map((element) => element.id)).toEqual(["api"]);
  });

  it("says when the file is missing and names the boards that are there", async () => {
    await access.writeBoard("one.makeit", [], { overwrite: false });
    await access.writeBoard("two.makeit", [], { overwrite: false });
    const message = await refused(access.readBoard("three.makeit"));
    expect(message).toMatch(/three\.makeit does not exist/);
    expect(message).toMatch(/one\.makeit, two\.makeit/);
  });

  it("says plainly when the file is not a board", async () => {
    await writeFile(join(access.root, "bad.makeit"), "not json at all");
    expect(await refused(access.readBoard("bad.makeit"))).toMatch(/isn't a Make IT board/);
  });

  it("refuses a file that is too big", async () => {
    await writeFile(join(access.root, "big.makeit"), "x".repeat(MAX_FILE_BYTES + 1));
    expect(await refused(access.readBoard("big.makeit"))).toMatch(/too big/);
  });
});

describe("writeBoard and writeText", () => {
  it("writes a board that the app's own reader accepts", async () => {
    const box = createElement("rectangle", { id: "api", x: 0, y: 0, width: 100, height: 50 });
    const written = await access.writeBoard("out/a.makeit", [box], { overwrite: false });
    expect(written).toBe("out/a.makeit");
    const parsed = parseScene(await readFile(join(access.root, "out", "a.makeit"), "utf8"));
    expect(parsed.ok).toBe(true);
  });

  it("never replaces a file unless told to", async () => {
    await access.writeBoard("a.makeit", [], { overwrite: false });
    const message = await refused(access.writeBoard("a.makeit", [], { overwrite: false }));
    expect(message).toMatch(/already exists/);
    expect(message).toMatch(/overwrite: true/);
  });

  it("replaces a file when told to, and leaves no temporary files behind", async () => {
    await access.writeBoard("a.makeit", [], { overwrite: false });
    const box = createElement("rectangle", { id: "new", x: 0, y: 0, width: 10, height: 10 });
    await access.writeBoard("a.makeit", [box], { overwrite: true });
    expect((await access.readBoard("a.makeit")).map((element) => element.id)).toEqual(["new"]);
    expect(await readdir(access.root)).toEqual(["a.makeit"]);
  });

  it("writes other text files, but only with an allowed ending", async () => {
    await access.writeText("pic.svg", "<svg/>", { overwrite: false, extensions: [".svg"] });
    expect(await readFile(join(access.root, "pic.svg"), "utf8")).toBe("<svg/>");
    const message = await refused(
      access.writeText("pic.exe", "x", { overwrite: false, extensions: [".svg"] }),
    );
    expect(message).toMatch(/must end in \.svg/);
  });

  it("does not write outside the folder", async () => {
    const message = await refused(
      access.writeText("../evil.svg", "x", { overwrite: true, extensions: [".svg"] }),
    );
    expect(message).toMatch(/outside the folder/);
    expect(await readdir(outside)).toEqual([]);
  });
});
