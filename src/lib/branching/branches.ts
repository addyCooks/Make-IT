import type { SceneElement } from "@/lib/elements/types";
import { parseScene, serializeScene, type BoardAppState } from "@/lib/export/file";
import {
  CURRENT_KEY,
  loadSavedBoard,
  type BoardStorage,
  type LoadedBoard,
} from "@/lib/storage/board";

/**
 * Branches and snapshots of the personal board, kept in this browser's storage next to the board itself.
 *
 * - The **main** board is the one that has always been saved (under `current`), so a board made before
 *   branches existed is simply the main branch.
 * - Every other branch is another board: its drawing under `branch:<id>`, and a copy of how the board was
 *   when it was made (or last merged) under `base:<id>`, which is what a merge is worked out from.
 * - The list of branches, who each one's parent is and which one is open is kept under `branches`.
 * - Snapshots of a branch (named copies that can be restored) are kept under `snapshots:<id>`.
 */

export const MAIN_ID = "main";
const INDEX_KEY = "branches";
const MAX_BRANCH_NAME = 40;
const MAX_SNAPSHOT_NAME = 60;

export interface BranchMeta {
  id: string;
  name: string;
  /** The branch this one was forked from; null for the main board. */
  parentId: string | null;
  createdAt: string;
}

export interface BranchIndex {
  /** The branch that is open (and autosaved). */
  active: string;
  branches: BranchMeta[];
}

export interface Snapshot {
  id: string;
  name: string;
  createdAt: string;
  elements: SceneElement[];
}

export type BranchErrorCode =
  "invalid_name" | "name_taken" | "not_found" | "cannot_delete_main" | "has_children";

/** A problem with a branch action, with a code the screens can turn into a sentence. */
export class BranchError extends Error {
  constructor(
    readonly code: BranchErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "BranchError";
  }
}

/** A name as it will be kept (spaces squeezed), or null when it is empty or too long. */
export function cleanName(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim();
  return name === "" || name.length > max ? null : name;
}
export const cleanBranchName = (value: unknown) => cleanName(value, MAX_BRANCH_NAME);

const branchKey = (id: string) => (id === MAIN_ID ? CURRENT_KEY : `branch:${id}`);
const baseKey = (id: string) => `base:${id}`;
const snapshotsKey = (id: string) => `snapshots:${id}`;

const MAIN: BranchMeta = {
  id: MAIN_ID,
  name: "main",
  parentId: null,
  createdAt: new Date(0).toISOString(),
};

function readMeta(value: unknown): BranchMeta | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, name, parentId, createdAt } = value as Record<string, unknown>;
  if (typeof id !== "string" || typeof name !== "string" || typeof createdAt !== "string")
    return null;
  if (parentId !== null && typeof parentId !== "string") return null;
  return { id, name, parentId: parentId as string | null, createdAt };
}

function defaultIndex(): BranchIndex {
  return { active: MAIN_ID, branches: [MAIN] };
}

export interface BranchServiceOptions {
  now?: () => Date;
  newId?: () => string;
}

export function createBranchService(storage: BoardStorage, options: BranchServiceOptions = {}) {
  const now = options.now ?? (() => new Date());
  const newId =
    options.newId ??
    (() => crypto.getRandomValues(new Uint32Array(2)).reduce((s, n) => s + n.toString(36), ""));

  async function readIndex(): Promise<BranchIndex> {
    let raw: string | null;
    try {
      raw = await storage.read(INDEX_KEY);
    } catch {
      return defaultIndex();
    }
    if (raw === null) return defaultIndex();
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (!Array.isArray(parsed.branches)) return defaultIndex();
      const branches = parsed.branches
        .map(readMeta)
        .filter((meta): meta is BranchMeta => meta !== null && meta.id !== MAIN_ID);
      const all = [MAIN, ...branches];
      const active =
        typeof parsed.active === "string" && all.some((b) => b.id === parsed.active)
          ? parsed.active
          : MAIN_ID;
      return { active, branches: all };
    } catch {
      return defaultIndex();
    }
  }

  const writeIndex = (index: BranchIndex) =>
    storage.write(
      INDEX_KEY,
      JSON.stringify({ version: 1, active: index.active, branches: index.branches }),
    );

  const find = (index: BranchIndex, id: string): BranchMeta => {
    const meta = index.branches.find((branch) => branch.id === id);
    if (!meta) throw new BranchError("not_found", "That branch does not exist.");
    return meta;
  };

  const checkName = (index: BranchIndex, name: string, exceptId?: string): string => {
    const clean = cleanBranchName(name);
    if (clean === null) {
      throw new BranchError(
        "invalid_name",
        `Give the branch a name of 1 to ${MAX_BRANCH_NAME} letters.`,
      );
    }
    const taken = index.branches.some(
      (branch) => branch.id !== exceptId && branch.name.toLowerCase() === clean.toLowerCase(),
    );
    if (taken) throw new BranchError("name_taken", `There is already a branch called "${clean}".`);
    return clean;
  };

  const assertRemovable = (index: BranchIndex, id: string): BranchMeta => {
    if (id === MAIN_ID) {
      throw new BranchError("cannot_delete_main", "The main board can not be deleted.");
    }
    const meta = find(index, id);
    if (index.branches.some((branch) => branch.parentId === id)) {
      throw new BranchError(
        "has_children",
        "This branch has branches of its own. Delete or merge those first.",
      );
    }
    return meta;
  };

  const live = (elements: readonly SceneElement[]) =>
    elements.filter((element) => !element.isDeleted);

  async function readSnapshots(
    id: string,
  ): Promise<Array<{ id: string; name: string; createdAt: string; scene: string }>> {
    const raw = await storage.read(snapshotsKey(id));
    if (raw === null) return [];
    try {
      const parsed = JSON.parse(raw) as { snapshots?: unknown };
      if (!Array.isArray(parsed.snapshots)) return [];
      return parsed.snapshots.filter(
        (item): item is { id: string; name: string; createdAt: string; scene: string } =>
          typeof item === "object" &&
          item !== null &&
          ["id", "name", "createdAt", "scene"].every(
            (key) => typeof (item as Record<string, unknown>)[key] === "string",
          ),
      );
    } catch {
      return [];
    }
  }

  return {
    readIndex,

    async setActive(id: string): Promise<void> {
      const index = await readIndex();
      find(index, id);
      await writeIndex({ ...index, active: id });
    },

    /** The saved board of a branch. */
    loadScene: (id: string): Promise<LoadedBoard> => loadSavedBoard(storage, branchKey(id)),

    /** Saves the text of a branch's board (see serializeScene). */
    saveScene: (id: string, text: string): Promise<void> => storage.write(branchKey(id), text),

    /** How the board was when the branch was made or last merged, or null for the main board. */
    async loadBase(id: string): Promise<SceneElement[] | null> {
      if (id === MAIN_ID) return null;
      const raw = await storage.read(baseKey(id));
      if (raw === null) return null;
      const parsed = parseScene(raw);
      return parsed.ok ? parsed.elements : null;
    },

    async setBase(id: string, elements: readonly SceneElement[]): Promise<void> {
      find(await readIndex(), id);
      await storage.write(baseKey(id), serializeScene(live(elements)));
    },

    /** Makes a branch of `parentId` from the board as it is now, and opens it. */
    async fork(
      parentId: string,
      name: string,
      elements: readonly SceneElement[],
      appState?: BoardAppState,
    ): Promise<BranchMeta> {
      const index = await readIndex();
      find(index, parentId);
      const clean = checkName(index, name);
      const meta: BranchMeta = {
        id: newId(),
        name: clean,
        parentId,
        createdAt: now().toISOString(),
      };
      const copy = live(elements);
      // the index last: a failure part way never leaves it pointing at a branch that is not there
      await storage.write(branchKey(meta.id), serializeScene(copy, { appState }));
      await storage.write(baseKey(meta.id), serializeScene(copy));
      await writeIndex({ active: meta.id, branches: [...index.branches, meta] });
      return meta;
    },

    async rename(id: string, name: string): Promise<void> {
      const index = await readIndex();
      find(index, id);
      const clean = checkName(index, name, id);
      await writeIndex({
        ...index,
        branches: index.branches.map((branch) =>
          branch.id === id ? { ...branch, name: clean } : branch,
        ),
      });
    },

    /** Throws (with the reason) when this branch may not be deleted. */
    async checkRemovable(id: string): Promise<void> {
      assertRemovable(await readIndex(), id);
    },

    /** Deletes a branch and everything kept for it. The main board and branches that have branches stay. */
    async remove(id: string): Promise<void> {
      const index = await readIndex();
      const meta = assertRemovable(index, id);
      await writeIndex({
        active: index.active === id ? (meta.parentId ?? MAIN_ID) : index.active,
        branches: index.branches.filter((branch) => branch.id !== id),
      });
      await Promise.all([
        storage.remove(branchKey(id)),
        storage.remove(baseKey(id)),
        storage.remove(snapshotsKey(id)),
      ]);
    },

    async listSnapshots(id: string): Promise<Snapshot[]> {
      const stored = await readSnapshots(id);
      return stored.flatMap((item) => {
        const parsed = parseScene(item.scene);
        return parsed.ok
          ? [{ id: item.id, name: item.name, createdAt: item.createdAt, elements: parsed.elements }]
          : [];
      });
    },

    async saveSnapshot(
      id: string,
      name: string,
      elements: readonly SceneElement[],
    ): Promise<Snapshot> {
      const clean = cleanName(name, MAX_SNAPSHOT_NAME);
      if (clean === null) {
        throw new BranchError(
          "invalid_name",
          `Give the snapshot a name of 1 to ${MAX_SNAPSHOT_NAME} letters.`,
        );
      }
      const copy = live(elements);
      const snapshot = {
        id: newId(),
        name: clean,
        createdAt: now().toISOString(),
        scene: serializeScene(copy),
      };
      const stored = await readSnapshots(id);
      await storage.write(
        snapshotsKey(id),
        JSON.stringify({ version: 1, snapshots: [...stored, snapshot] }),
      );
      return {
        id: snapshot.id,
        name: clean,
        createdAt: snapshot.createdAt,
        elements: copy.map((e) => ({ ...e })),
      };
    },

    async deleteSnapshot(id: string, snapshotId: string): Promise<void> {
      const stored = await readSnapshots(id);
      const rest = stored.filter((item) => item.id !== snapshotId);
      if (rest.length === 0) await storage.remove(snapshotsKey(id));
      else await storage.write(snapshotsKey(id), JSON.stringify({ version: 1, snapshots: rest }));
    },
  };
}

export type BranchService = ReturnType<typeof createBranchService>;
