import {
  mkdir,
  readdir,
  readFile,
  realpath,
  rename,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { SceneElement } from "@/lib/elements/types";
import { parseScene, serializeScene } from "@/lib/export/file";
import { ToolError } from "./errors";

/** The biggest board file that is read (the app's own files are far smaller). */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

const BOARD_ENDING = [".makeit"] as const;
/** Names that Windows treats as devices, with or without an ending ("CON", "nul.txt"). */
const RESERVED_NAME = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;

interface WriteOptions {
  /** Replace a file that is already there. Without it an existing file is never touched. */
  overwrite: boolean;
}

export interface FileAccess {
  /** The folder every path must stay inside (its real path, with links followed). */
  readonly root: string;
  /** The full path of `path`, if it is inside the folder and ends in one of `extensions`. Otherwise a ToolError. */
  resolve(path: string, extensions: readonly string[]): Promise<string>;
  readBoard(path: string): Promise<SceneElement[]>;
  /** Writes a .makeit file and returns its path relative to the folder, with forward slashes. */
  writeBoard(
    path: string,
    elements: readonly SceneElement[],
    options: WriteOptions,
  ): Promise<string>;
  writeText(
    path: string,
    text: string,
    options: WriteOptions & { extensions: readonly string[] },
  ): Promise<string>;
}

const inside = (root: string, path: string) => {
  const rel = relative(root, path);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
};

const forwardSlashes = (path: string) => path.split(sep).join("/");

/** The path of the nearest part of `path` that exists, with links followed (so a link out of the folder is seen). */
async function nearestRealPath(path: string): Promise<string> {
  for (let probe = path; ; probe = dirname(probe)) {
    try {
      return await realpath(probe);
    } catch {
      if (dirname(probe) === probe) return probe;
    }
  }
}

/**
 * Safe access to the files of one folder, the only place the server may read or write. Every path is checked: it must
 * be inside the folder (no `..`, no absolute path elsewhere, no link that leads out), must not be a Windows device or
 * stream name, and must end in an allowed ending. Nothing is replaced unless the caller says so.
 */
export async function createFileAccess(folder: string): Promise<FileAccess> {
  let root: string;
  try {
    root = await realpath(folder);
  } catch {
    throw new ToolError(
      `The folder ${folder} does not exist. Create it first, or pass another folder.`,
    );
  }
  if (!(await stat(root)).isDirectory()) {
    throw new ToolError(`${folder} is not a folder. Pass the folder that holds the boards.`);
  }

  async function resolvePath(path: string, extensions: readonly string[]): Promise<string> {
    if (typeof path !== "string" || path.trim() === "") {
      throw new ToolError("The path is empty. Give a file name such as design.makeit.");
    }
    if (path.includes("\0"))
      throw new ToolError("That path is not allowed (it has a NUL character).");
    const full = resolve(root, path.replaceAll("\\", "/"));
    if (!inside(root, full)) {
      throw new ToolError(
        `The path ${path} is outside the folder the server works in (${root}). Use a path inside it, such as design.makeit.`,
      );
    }
    const rel = relative(root, full);
    if (rel === "") throw new ToolError("That path is the folder itself. Give a file name.");
    if (rel.includes(":"))
      throw new ToolError(`The path ${path} is not allowed (":" is not used in file names).`);
    if (rel.split(sep).some((part) => RESERVED_NAME.test(part))) {
      throw new ToolError(
        `The path ${path} uses a name that is reserved by Windows. Choose another name.`,
      );
    }
    const lower = full.toLowerCase();
    if (!extensions.some((ending) => lower.endsWith(ending))) {
      throw new ToolError(
        `The file name must end in ${extensions.join(" or ")} (you gave ${path}).`,
      );
    }
    // links are followed last: a folder inside that really points somewhere else must not be a way out
    if (!inside(root, await nearestRealPath(full))) {
      throw new ToolError(
        `The path ${path} leads outside the folder the server works in (${root}) through a link. Use a path inside it.`,
      );
    }
    return full;
  }

  /** The .makeit files at the top of the folder, for the "did you mean" part of a message. */
  async function boardNames(): Promise<string> {
    const names = (await readdir(root)).filter((name) => name.toLowerCase().endsWith(".makeit"));
    return names.length === 0 ? "none yet" : names.slice(0, 20).sort().join(", ");
  }

  async function writeSafely(full: string, path: string, text: string, overwrite: boolean) {
    await mkdir(dirname(full), { recursive: true });
    try {
      if (!overwrite) {
        await writeFile(full, text, { flag: "wx" }); // "wx": fails if the file is there, so nothing is ever replaced by accident
      } else {
        const temporary = join(
          dirname(full),
          `.${basename(full)}.${process.pid}.${Date.now()}.tmp`,
        );
        try {
          await writeFile(temporary, text);
          await rename(temporary, full); // the file is replaced in one step, never half written
        } catch (error) {
          await unlink(temporary).catch(() => undefined);
          throw error;
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") {
        throw new ToolError(
          `${path} already exists. Pass overwrite: true to replace it, or choose another file name.`,
        );
      }
      throw new ToolError(`Could not write ${path}: ${(error as Error).message}`);
    }
    return forwardSlashes(relative(root, full));
  }

  return {
    root,
    resolve: resolvePath,

    async readBoard(path) {
      const full = await resolvePath(path, BOARD_ENDING);
      let size: number;
      try {
        size = (await stat(full)).size;
      } catch {
        throw new ToolError(
          `${path} does not exist in the folder. Boards in the folder: ${await boardNames()}.`,
        );
      }
      if (size > MAX_FILE_BYTES) {
        throw new ToolError(
          `${path} is too big (${Math.round(size / 1024 / 1024)} MB; the limit is 5 MB).`,
        );
      }
      const parsed = parseScene(await readFile(full, "utf8"));
      if (!parsed.ok) throw new ToolError(`${path}: ${parsed.error}`);
      return parsed.elements;
    },

    async writeBoard(path, elements, options) {
      const full = await resolvePath(path, BOARD_ENDING);
      return writeSafely(full, path, serializeScene(elements), options.overwrite);
    },

    async writeText(path, text, options) {
      const full = await resolvePath(path, options.extensions);
      return writeSafely(full, path, text, options.overwrite);
    },
  };
}
