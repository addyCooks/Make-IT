import * as Y from "yjs";
import { beforeEach, describe, expect, it } from "vitest";
import { MAIN_ID, createBranchService, type BranchService } from "@/lib/branching/branches";
import { mergeScenes } from "@/lib/branching/merge";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { serializeScene } from "@/lib/export/file";
import { CURRENT_KEY, createMemoryStorage, type BoardStorage } from "@/lib/storage/board";
import { initialBranchState, useBranchStore } from "./branchStore";
import { initialHistoryState, useHistoryStore } from "./historyStore";
import { initialSceneState, sceneBinding, useSceneStore } from "./sceneStore";
import { initialUiState, useUiStore } from "./uiStore";
import { initialViewportState, useViewportStore } from "./viewportStore";

const rect = (id: string, x = 0) =>
  createElement("rectangle", { id, x, y: 0, width: 50, height: 40 });
const ids = (list: readonly SceneElement[]) => list.map((e) => e.id);
const scene = () => useSceneStore.getState();
const branches = () => useBranchStore.getState();

let storage: BoardStorage;
let service: BranchService;

/** What is saved for a branch, as elements. */
async function saved(id: string) {
  const loaded = await service.loadScene(id);
  return loaded.status === "ok" ? loaded : null;
}

beforeEach(async () => {
  sceneBinding.attach(new Y.Doc());
  useSceneStore.setState(initialSceneState);
  useHistoryStore.setState(initialHistoryState);
  useUiStore.setState(initialUiState);
  useViewportStore.setState(initialViewportState);
  storage = createMemoryStorage();
  service = createBranchService(storage);
  useBranchStore.setState(initialBranchState);
  await branches().init(service, { refit: (elements) => elements });
});

describe("init", () => {
  it("knows the branches and which one is open", () => {
    expect(branches().ready).toBe(true);
    expect(branches().activeId).toBe(MAIN_ID);
    expect(branches().branches.map((b) => b.name)).toEqual(["main"]);
  });

  it("finds the branch that was open before", async () => {
    scene().addElement(rect("a"));
    await branches().fork("idea");
    useBranchStore.setState(initialBranchState);
    await branches().init(service, { refit: (e) => e });
    expect(branches().activeId).toBe(branches().branches[1].id);
  });
});

describe("fork", () => {
  beforeEach(() => {
    scene().addElements([rect("a"), rect("b", 100)]);
  });

  it("makes a branch from the board as it is, and opens it", async () => {
    const meta = await branches().fork("try a layout");
    expect(meta).toMatchObject({ name: "try a layout", parentId: MAIN_ID });
    expect(branches().activeId).toBe(meta!.id);
    expect(branches().branches.map((b) => b.name)).toEqual(["main", "try a layout"]);
    expect(ids(scene().elements)).toEqual(["a", "b"]);
  });

  it("saves the board it was made from first, so the parent keeps what was drawn", async () => {
    await branches().fork("idea");
    const main = await saved(MAIN_ID);
    expect(main && ids(main.elements)).toEqual(["a", "b"]);
  });

  it("remembers where the branch started from (the fork point)", async () => {
    const meta = await branches().fork("idea");
    expect(ids((await service.loadBase(meta!.id))!)).toEqual(["a", "b"]);
  });

  it("starts the new branch with nothing to undo", async () => {
    scene().addElement(rect("c"));
    useHistoryStore.getState().batch(() => scene().addElement(rect("d")));
    expect(useHistoryStore.getState().canUndo).toBe(true);
    await branches().fork("idea");
    expect(useHistoryStore.getState().canUndo).toBe(false);
  });

  it("keeps the view of the board in the new branch", async () => {
    useViewportStore.getState().setViewport({ x: 120, y: 80, zoom: 1.5 });
    const meta = await branches().fork("idea");
    const loaded = await saved(meta!.id);
    expect(loaded?.appState?.viewport).toEqual({ x: 120, y: 80, zoom: 1.5 });
  });

  it("says why it could not, and changes nothing", async () => {
    await branches().fork("idea");
    const again = await branches().fork("IDEA");
    expect(again).toBeNull();
    expect(branches().error).toMatch(/already a branch/);
    expect(branches().branches).toHaveLength(2);
  });
});

describe("switching branches", () => {
  it("shows the other branch's board and keeps each branch's changes apart", async () => {
    scene().addElement(rect("a"));
    const idea = await branches().fork("idea");
    scene().addElement(rect("only-in-idea"));
    await branches().switchTo(MAIN_ID);
    expect(ids(scene().elements)).toEqual(["a"]);
    scene().addElement(rect("only-in-main"));
    await branches().switchTo(idea!.id);
    expect(ids(scene().elements)).toEqual(["a", "only-in-idea"]);
    await branches().switchTo(MAIN_ID);
    expect(ids(scene().elements)).toEqual(["a", "only-in-main"]);
  });

  it("saves what was on screen into the branch that is left", async () => {
    const idea = await branches().fork("idea");
    scene().addElement(rect("unsaved-work"));
    await branches().switchTo(MAIN_ID);
    const left = await saved(idea!.id);
    expect(left && ids(left.elements)).toEqual(["unsaved-work"]);
  });

  it("remembers which branch is open, for the next visit", async () => {
    const idea = await branches().fork("idea");
    await branches().switchTo(MAIN_ID);
    expect((await service.readIndex()).active).toBe(MAIN_ID);
    await branches().switchTo(idea!.id);
    expect((await service.readIndex()).active).toBe(idea!.id);
  });

  it("brings back the view and clears the selection and the undo history", async () => {
    scene().addElement(rect("a"));
    useViewportStore.getState().setViewport({ x: 10, y: 20, zoom: 2 });
    const idea = await branches().fork("idea");
    useViewportStore.getState().setViewport({ x: 500, y: 600, zoom: 0.5 });
    scene().addElement(rect("b"));
    useUiStore.getState().setSelection(["b"]);
    useHistoryStore.getState().batch(() => scene().addElement(rect("c")));
    await branches().switchTo(MAIN_ID);
    expect(useViewportStore.getState().viewport).toEqual({ x: 10, y: 20, zoom: 2 });
    expect(useUiStore.getState().selectedIds).toEqual([]);
    expect(useHistoryStore.getState().canUndo).toBe(false);
    await branches().switchTo(idea!.id);
    expect(useViewportStore.getState().viewport).toEqual({ x: 500, y: 600, zoom: 0.5 });
  });

  it("does nothing when it is already the open branch", async () => {
    scene().addElement(rect("a"));
    const before = scene().elements;
    await branches().switchTo(MAIN_ID);
    expect(scene().elements).toBe(before);
  });

  it("stays where it is, and says so, when the other branch can not be read", async () => {
    scene().addElement(rect("a"));
    const idea = await branches().fork("idea");
    await branches().switchTo(MAIN_ID);
    await storage.write(`branch:${idea!.id}`, "damaged"); // damaged while it was not open
    await branches().switchTo(idea!.id);
    expect(branches().error).toMatch(/could not be read|damaged|not a REA/i);
    expect(branches().activeId).toBe(MAIN_ID);
  });

  it("shows an empty board for a branch that was never saved", async () => {
    const idea = await branches().fork("idea"); // a branch of an empty board
    await branches().switchTo(MAIN_ID);
    await storage.remove(`branch:${idea!.id}`); // gone while it was not open
    await branches().switchTo(idea!.id);
    expect(scene().elements).toEqual([]);
  });
});

describe("saving the open branch (autosave)", () => {
  it("writes to the branch that is open", async () => {
    scene().addElement(rect("a"));
    const idea = await branches().fork("idea");
    scene().addElement(rect("b"));
    await branches().saveOpen();
    const text = await storage.read(`branch:${idea!.id}`);
    expect(text).toContain('"id":"b"');
    expect(await storage.read(CURRENT_KEY)).not.toContain('"id":"b"');
  });

  it("writes to the main board's usual place when the main board is open", async () => {
    scene().addElement(rect("a"));
    await branches().saveOpen();
    expect(await storage.read(CURRENT_KEY)).toContain('"id":"a"');
  });
});

describe("rename and delete", () => {
  it("renames a branch", async () => {
    const idea = await branches().fork("idea");
    expect(await branches().rename(idea!.id, "better idea")).toBe(true);
    expect(branches().branches.map((b) => b.name)).toEqual(["main", "better idea"]);
    expect(await branches().rename(idea!.id, " ")).toBe(false);
    expect(branches().error).toMatch(/name/);
  });

  it("deletes a branch that is not open", async () => {
    scene().addElement(rect("a"));
    const idea = await branches().fork("idea");
    await branches().switchTo(MAIN_ID);
    expect(await branches().remove(idea!.id)).toBe(true);
    expect(branches().branches.map((b) => b.id)).toEqual([MAIN_ID]);
  });

  it("goes back to the parent first when the open branch is deleted", async () => {
    scene().addElement(rect("a"));
    const idea = await branches().fork("idea");
    scene().addElement(rect("lost"));
    expect(await branches().remove(idea!.id)).toBe(true);
    expect(branches().activeId).toBe(MAIN_ID);
    expect(ids(scene().elements)).toEqual(["a"]);
    expect(await storage.read(`branch:${idea!.id}`)).toBeNull();
  });

  it("will not delete the main board or a branch with branches", async () => {
    expect(await branches().remove(MAIN_ID)).toBe(false);
    expect(branches().error).toMatch(/main/);
    const one = await branches().fork("one");
    await branches().fork("two");
    expect(await branches().remove(one!.id)).toBe(false);
    expect(branches().error).toMatch(/branches of its own/);
  });
});

describe("comparing", () => {
  it("gives the two boards: the open one as it is on screen, any other as it was saved", async () => {
    scene().addElement(rect("a"));
    const idea = await branches().fork("idea");
    scene().addElement(rect("new")); // not saved yet
    const pair = await branches().compare(MAIN_ID, idea!.id);
    expect(pair && ids(pair.a)).toEqual(["a"]);
    expect(pair && ids(pair.b)).toEqual(["a", "new"]);
    const reversed = await branches().compare(idea!.id, MAIN_ID);
    expect(reversed && ids(reversed.a)).toEqual(["a", "new"]);
  });

  it("is null, with a reason, when a branch is missing", async () => {
    expect(await branches().compare(MAIN_ID, "nope")).toBeNull();
    expect(branches().error).toMatch(/does not exist/);
  });
});

describe("merging a branch into its parent", () => {
  async function setup() {
    scene().addElements([rect("a"), rect("b", 100), rect("c", 200)]);
    const idea = await branches().fork("idea");
    // the branch: moves b, deletes c, draws n
    scene().updateElement("b", { x: 111 });
    scene().deleteElement("c");
    scene().addElement(rect("n", 400));
    await branches().switchTo(MAIN_ID);
    // the parent meanwhile: moves a, and moves c too
    scene().updateElement("a", { x: 5 });
    scene().updateElement("c", { x: 222 });
    await branches().switchTo(idea!.id);
    return idea!;
  }

  it("works out the three versions: the fork point, the parent now and the branch now", async () => {
    const idea = await setup();
    const info = await branches().mergeInfo(idea.id);
    expect(info?.parent.id).toBe(MAIN_ID);
    expect(ids(info!.base)).toEqual(["a", "b", "c"]);
    expect(info!.mine.find((e) => e.id === "a")?.x).toBe(5);
    expect(info!.theirs.find((e) => e.id === "b")?.x).toBe(111);
    const result = mergeScenes({ base: info!.base, mine: info!.mine, theirs: info!.theirs });
    expect(result.conflicts.map((c) => [c.id, c.kind])).toEqual([["c", "deleted-vs-changed"]]);
  });

  it("is not possible for the main board (it has no parent)", async () => {
    expect(await branches().mergeInfo(MAIN_ID)).toBeNull();
    expect(branches().error).toMatch(/main board/);
  });

  it("puts the merged board into the parent, opens the parent, and moves the fork point", async () => {
    const idea = await setup();
    const info = (await branches().mergeInfo(idea.id))!;
    const result = mergeScenes(
      { base: info.base, mine: info.mine, theirs: info.theirs },
      { c: "mine" },
    );
    expect(await branches().applyMerge(idea.id, result.merged)).toBe(true);

    expect(branches().activeId).toBe(MAIN_ID);
    expect(ids(scene().elements).sort()).toEqual(["a", "b", "c", "n"]);
    expect(scene().elements.find((e) => e.id === "b")?.x).toBe(111); // the branch's move
    expect(scene().elements.find((e) => e.id === "a")?.x).toBe(5); // the parent's move
    expect(scene().elements.find((e) => e.id === "c")?.x).toBe(222); // the conflict, kept as the parent's

    const parent = await saved(MAIN_ID);
    expect(parent && ids(parent.elements).sort()).toEqual(["a", "b", "c", "n"]);
    // the fork point is now the branch as it was merged, so only what it changes from here on comes in again
    expect(ids((await service.loadBase(idea.id))!).sort()).toEqual(["a", "b", "n"]);
  });

  it("keeps a snapshot of the parent from before, so a merge can always be taken back", async () => {
    const idea = await setup();
    const info = (await branches().mergeInfo(idea.id))!;
    const result = mergeScenes(
      { base: info.base, mine: info.mine, theirs: info.theirs },
      { c: "theirs" },
    );
    await branches().applyMerge(idea.id, result.merged);
    const snapshots = await service.listSnapshots(MAIN_ID);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].name).toBe("Before merging idea");
    expect(snapshots[0].elements.find((e) => e.id === "a")?.x).toBe(5);
    expect(snapshots[0].elements.find((e) => e.id === "c")?.x).toBe(222);
  });

  it("leaves the branch itself as it was, ready to be worked on and merged again", async () => {
    const idea = await setup();
    const info = (await branches().mergeInfo(idea.id))!;
    await branches().applyMerge(
      idea.id,
      mergeScenes({ base: info.base, mine: info.mine, theirs: info.theirs }, {}).merged,
    );
    const branch = await saved(idea.id);
    expect(branch && ids(branch.elements).sort()).toEqual(["a", "b", "n"]);
    // a second merge with nothing new has nothing to do
    const again = (await branches().mergeInfo(idea.id))!;
    const second = mergeScenes({ base: again.base, mine: again.mine, theirs: again.theirs });
    expect(second.stats).toEqual({ added: 0, removed: 0, changed: 0 });
  });
});

describe("merging the same branch again", () => {
  it("brings in only what the branch changed since, and does not undo what the parent changed or kept", async () => {
    scene().addElements([rect("a"), rect("b", 100)]);
    const idea = await branches().fork("idea");
    scene().updateElement("b", { x: 111 }); // the branch moves b
    await branches().switchTo(MAIN_ID);
    scene().updateElement("a", { x: 5 }); // the parent moves a, which the branch never touches
    await branches().switchTo(idea!.id);

    const first = (await branches().mergeInfo(idea!.id))!;
    await branches().applyMerge(idea!.id, mergeScenes(first).merged);
    expect(scene().elements.find((e) => e.id === "a")?.x).toBe(5);

    // keep working on the branch, then merge again
    await branches().switchTo(idea!.id);
    scene().addElement(rect("later", 700));
    const second = (await branches().mergeInfo(idea!.id))!;
    const result = mergeScenes(second);
    expect(result.conflicts).toEqual([]);
    expect(result.stats).toEqual({ added: 1, removed: 0, changed: 0 });
    await branches().applyMerge(idea!.id, result.merged);
    const merged = scene().elements.filter((e) => !e.isDeleted);
    expect(merged.find((e) => e.id === "a")?.x).toBe(5); // not undone
    expect(merged.find((e) => e.id === "b")?.x).toBe(111);
    expect(ids(merged).sort()).toEqual(["a", "b", "later"]);
  });
});

describe("snapshots", () => {
  it("saves the open board with a name, and lists them", async () => {
    scene().addElement(rect("a"));
    expect(await branches().saveSnapshot("v1 - first idea")).toBe(true);
    scene().addElement(rect("b"));
    await branches().saveSnapshot("v2");
    const list = await branches().snapshots();
    expect(list.map((s) => s.name)).toEqual(["v1 - first idea", "v2"]);
    expect(ids(list[0].elements)).toEqual(["a"]);
  });

  it("restores a snapshot as one step that can be undone", async () => {
    scene().addElement(rect("a"));
    await branches().saveSnapshot("v1");
    scene().addElements([rect("b"), rect("c")]);
    const [snapshot] = await branches().snapshots();
    branches().restoreSnapshot(snapshot);
    expect(ids(scene().elements.filter((e) => !e.isDeleted))).toEqual(["a"]);
    expect(useHistoryStore.getState().undo()).toBe(true);
    expect(ids(scene().elements.filter((e) => !e.isDeleted)).sort()).toEqual(["a", "b", "c"]);
  });

  it("belong to the branch that was open", async () => {
    scene().addElement(rect("a"));
    const idea = await branches().fork("idea");
    await branches().saveSnapshot("on idea");
    expect((await branches().snapshots()).map((s) => s.name)).toEqual(["on idea"]);
    await branches().switchTo(MAIN_ID);
    expect(await branches().snapshots()).toEqual([]);
    await branches().switchTo(idea!.id);
    expect(await branches().snapshots()).toHaveLength(1);
  });

  it("can be deleted, and need a name", async () => {
    await branches().saveSnapshot("v1");
    expect(await branches().saveSnapshot("  ")).toBe(false);
    expect(branches().error).toMatch(/name/);
    const [snapshot] = await branches().snapshots();
    await branches().deleteSnapshot(snapshot.id);
    expect(await branches().snapshots()).toEqual([]);
  });
});

describe("what was saved by an older version (no branches yet)", () => {
  it("is the main branch, as it was", async () => {
    await storage.write(CURRENT_KEY, serializeScene([rect("old-1"), rect("old-2")]));
    const fresh = createBranchService(storage);
    useBranchStore.setState(initialBranchState);
    await branches().init(fresh, { refit: (e) => e });
    const loaded = await fresh.loadScene(branches().activeId);
    expect(loaded.status === "ok" && ids(loaded.elements)).toEqual(["old-1", "old-2"]);
  });
});
