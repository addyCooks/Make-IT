import { create } from "zustand";
import {
  MAIN_ID,
  type BranchMeta,
  type BranchService,
  type Snapshot,
} from "@/lib/branching/branches";
import type { SceneElement } from "@/lib/elements/types";
import { serializeScene } from "@/lib/export/file";
import { openBoard, showBoard } from "./boardActions";
import { currentAppState, currentBoardText } from "./boardText";
import { useSceneStore } from "./sceneStore";

interface BranchState {
  /** Has the list of branches been read from storage yet? */
  ready: boolean;
  branches: BranchMeta[];
  /** The branch that is on screen (and autosaved). */
  activeId: string;
  /** The last thing that went wrong, in words. */
  error: string | null;
}

/** The three versions a merge is worked out from, with the two branches they belong to. */
export interface MergeInfo {
  branch: BranchMeta;
  parent: BranchMeta;
  /** How the board was when the branch was made (or last merged). */
  base: SceneElement[];
  /** The parent now. */
  mine: SceneElement[];
  /** The branch now. */
  theirs: SceneElement[];
}

interface BranchActions {
  /** Reads the list of branches. Returns the branch that was open, whose board the page should show. */
  init: (
    service: BranchService,
    options?: { refit?: (elements: SceneElement[]) => readonly SceneElement[] },
  ) => Promise<string>;
  /** Saves the board on screen into the branch that is open (what autosave calls). */
  saveOpen: () => Promise<void>;
  /** Makes a branch of the open one, from the board as it is now, and opens it. Null (with `error`) if it can not. */
  fork: (name: string) => Promise<BranchMeta | null>;
  switchTo: (id: string) => Promise<boolean>;
  rename: (id: string, name: string) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  /** Two branches' boards, to compare: the open one as it is on screen, any other as it was saved. */
  compare: (aId: string, bId: string) => Promise<{ a: SceneElement[]; b: SceneElement[] } | null>;
  mergeInfo: (branchId: string) => Promise<MergeInfo | null>;
  /** Puts the merged board into the parent (after saving a snapshot of it), moves the fork point, opens the parent. */
  applyMerge: (branchId: string, merged: readonly SceneElement[]) => Promise<boolean>;
  snapshots: () => Promise<Snapshot[]>;
  saveSnapshot: (name: string) => Promise<boolean>;
  restoreSnapshot: (snapshot: Snapshot) => void;
  deleteSnapshot: (id: string) => Promise<void>;
  clearError: () => void;
}

export const initialBranchState: BranchState = {
  ready: false,
  branches: [{ id: MAIN_ID, name: "main", parentId: null, createdAt: new Date(0).toISOString() }],
  activeId: MAIN_ID,
  error: null,
};

let service: BranchService | null = null;
let refit: (elements: SceneElement[]) => readonly SceneElement[] = (elements) => elements;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const live = (elements: readonly SceneElement[]) =>
  elements.filter((element) => !element.isDeleted);

/**
 * Branches of the personal board, like Git: fork the board you are looking at, work on the copy, compare it
 * with another branch and merge it back into its parent, and keep named snapshots to go back to. Everything is
 * kept in this browser (see lib/branching/branches). Switching branches saves the one you leave and puts the
 * other one on screen; there is nothing to undo across branches.
 */
export const useBranchStore = create<BranchState & BranchActions>((set, get) => {
  const need = (): BranchService => {
    if (!service) throw new Error("Branches are not ready yet.");
    return service;
  };

  /** One branch's elements: the open one from the screen, another from storage. */
  async function sceneOf(id: string): Promise<SceneElement[]> {
    if (id === get().activeId) return live(useSceneStore.getState().elements);
    const loaded = await need().loadScene(id);
    if (loaded.status === "ok") return loaded.elements;
    if (loaded.status === "empty") return [];
    throw new Error(
      loaded.status === "broken"
        ? `The board of that branch could not be read (${loaded.error}).`
        : loaded.message,
    );
  }

  /** Runs an action; a problem becomes `error` and the fallback. */
  async function attempt<T>(action: () => Promise<T>, fallback: T): Promise<T> {
    set({ error: null });
    try {
      return await action();
    } catch (error) {
      set({ error: messageOf(error) });
      return fallback;
    }
  }

  const findBranch = (id: string): BranchMeta => {
    const meta = get().branches.find((branch) => branch.id === id);
    if (!meta) throw new Error("That branch does not exist.");
    return meta;
  };

  async function switchTo(id: string): Promise<boolean> {
    return attempt(async () => {
      const s = need();
      if (id === get().activeId) return true;
      findBranch(id);
      await s.saveScene(get().activeId, currentBoardText());
      const loaded = await s.loadScene(id);
      if (loaded.status === "broken") {
        throw new Error(`The board of that branch could not be read (${loaded.error}).`);
      }
      if (loaded.status === "unavailable") throw new Error(loaded.message);
      const elements = loaded.status === "ok" ? refit(loaded.elements) : [];
      // from here until the board is shown nothing is waited for, so autosave never sees a mix of the two
      set({ activeId: id });
      showBoard(elements, loaded.status === "ok" ? loaded.appState : null);
      await s.setActive(id);
      return true;
    }, false);
  }

  return {
    ...initialBranchState,

    init: async (next, options = {}) => {
      service = next;
      refit = options.refit ?? ((elements) => elements);
      const index = await next.readIndex();
      set({ ready: true, branches: index.branches, activeId: index.active, error: null });
      return index.active;
    },

    saveOpen: async () => {
      await need().saveScene(get().activeId, currentBoardText());
    },

    fork: (name) =>
      attempt(async () => {
        const s = need();
        const parentId = get().activeId;
        await s.saveScene(parentId, currentBoardText()); // the parent keeps what was drawn
        const meta = await s.fork(
          parentId,
          name,
          useSceneStore.getState().elements,
          currentAppState(),
        );
        set({ branches: [...get().branches, meta], activeId: meta.id });
        showBoard(useSceneStore.getState().elements, null); // the same board, with nothing to undo in the new branch
        return meta;
      }, null),

    switchTo,

    rename: (id, name) =>
      attempt(async () => {
        const s = need();
        await s.rename(id, name);
        set({ branches: (await s.readIndex()).branches });
        return true;
      }, false),

    remove: (id) =>
      attempt(async () => {
        const s = need();
        await s.checkRemovable(id);
        if (id === get().activeId) {
          const parent = findBranch(id).parentId ?? MAIN_ID;
          if (!(await switchTo(parent))) return false;
        }
        await s.remove(id);
        set({ branches: (await s.readIndex()).branches });
        return true;
      }, false),

    compare: (aId, bId) =>
      attempt(async () => {
        findBranch(aId);
        findBranch(bId);
        return { a: await sceneOf(aId), b: await sceneOf(bId) };
      }, null),

    mergeInfo: (branchId) =>
      attempt(async () => {
        const s = need();
        const branch = findBranch(branchId);
        if (branch.parentId === null)
          throw new Error("The main board has no parent to merge into.");
        const parent = findBranch(branch.parentId);
        const base = await s.loadBase(branchId);
        if (!base) throw new Error("This branch has no fork point to merge from.");
        return {
          branch,
          parent,
          base,
          mine: await sceneOf(parent.id),
          theirs: await sceneOf(branchId),
        };
      }, null),

    applyMerge: (branchId, merged) =>
      attempt(async () => {
        const s = need();
        const info = await get().mergeInfo(branchId);
        if (!info) return false;
        const { branch, parent } = info;
        // the parent as it is now is kept, so a merge can always be taken back
        await s.saveSnapshot(parent.id, `Before merging ${branch.name}`, info.mine);
        const before = await s.loadScene(parent.id);
        await s.saveScene(
          parent.id,
          serializeScene(merged, {
            appState: before.status === "ok" ? (before.appState ?? undefined) : undefined,
          }),
        );
        // The parent now holds everything the branch had; later merges start from the branch as it is now,
        // so only what the branch changes from here on is brought in (and what the parent kept is not undone).
        await s.setBase(branchId, info.theirs);
        if (get().activeId === branchId) return switchTo(parent.id);
        if (get().activeId === parent.id) openBoard(merged, null); // as one step that can be undone
        return true;
      }, false),

    snapshots: async () => {
      try {
        return await need().listSnapshots(get().activeId);
      } catch (error) {
        set({ error: messageOf(error) });
        return [];
      }
    },

    saveSnapshot: (name) =>
      attempt(async () => {
        await need().saveSnapshot(get().activeId, name, useSceneStore.getState().elements);
        return true;
      }, false),

    restoreSnapshot: (snapshot) => openBoard(snapshot.elements, null),

    deleteSnapshot: async (id) => {
      try {
        await need().deleteSnapshot(get().activeId, id);
      } catch (error) {
        set({ error: messageOf(error) });
      }
    },

    clearError: () => set({ error: null }),
  };
});
