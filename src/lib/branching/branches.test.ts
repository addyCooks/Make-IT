import { beforeEach, describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { serializeScene } from "@/lib/export/file";
import { CURRENT_KEY, createMemoryStorage, type BoardStorage } from "@/lib/storage/board";
import {
  BranchError,
  MAIN_ID,
  cleanBranchName,
  createBranchService,
  type BranchService,
} from "./branches";

const rect = (id: string, x = 0) =>
  createElement("rectangle", { id, x, y: 0, width: 50, height: 40 });
const ids = (list: readonly SceneElement[]) => list.map((e) => e.id);

let storage: BoardStorage;
let service: BranchService;
let counter: number;

beforeEach(() => {
  storage = createMemoryStorage();
  counter = 0;
  service = createBranchService(storage, {
    now: () => new Date(Date.UTC(2026, 0, 1, 12, 0, counter++)),
    newId: () => `id${counter++}`,
  });
});

describe("cleanBranchName", () => {
  it("trims and squeezes spaces", () => {
    expect(cleanBranchName("  try   a layout ")).toBe("try a layout");
  });
  it("is null for nothing, or for more than 40 letters", () => {
    expect(cleanBranchName("   ")).toBeNull();
    expect(cleanBranchName("x".repeat(41))).toBeNull();
    expect(cleanBranchName("x".repeat(40))).toBe("x".repeat(40));
    expect(cleanBranchName(5 as unknown as string)).toBeNull();
  });
});

describe("the list of branches", () => {
  it("starts with just the main board, which is the open one", async () => {
    const index = await service.readIndex();
    expect(index.active).toBe(MAIN_ID);
    expect(index.branches).toEqual([
      { id: MAIN_ID, name: "main", parentId: null, createdAt: expect.any(String) },
    ]);
  });

  it("starts again with only the main board when what was saved is damaged", async () => {
    await storage.write("branches", "not json at all");
    const index = await service.readIndex();
    expect(index.branches.map((b) => b.id)).toEqual([MAIN_ID]);
    await storage.write("branches", JSON.stringify({ version: 1, active: 7, branches: "no" }));
    expect((await service.readIndex()).active).toBe(MAIN_ID);
  });

  it("goes back to the main board when the open branch is missing from the list", async () => {
    await service.fork(MAIN_ID, "idea", [rect("a")]);
    const index = JSON.parse((await storage.read("branches"))!);
    index.active = "gone";
    await storage.write("branches", JSON.stringify(index));
    expect((await service.readIndex()).active).toBe(MAIN_ID);
  });
});

describe("fork", () => {
  it("makes a branch that remembers its parent, with a copy of the board and the point it was made at", async () => {
    const start = [rect("a"), rect("b", 100)];
    const branch = await service.fork(MAIN_ID, "try a layout", start);
    expect(branch).toMatchObject({ name: "try a layout", parentId: MAIN_ID });
    const index = await service.readIndex();
    expect(index.branches.map((b) => b.name)).toEqual(["main", "try a layout"]);

    const scene = await service.loadScene(branch.id);
    expect(scene.status).toBe("ok");
    expect(scene.status === "ok" && ids(scene.elements)).toEqual(["a", "b"]);
    expect(ids((await service.loadBase(branch.id))!)).toEqual(["a", "b"]);
  });

  it("makes the new branch the open one", async () => {
    const branch = await service.fork(MAIN_ID, "idea", [rect("a")]);
    expect((await service.readIndex()).active).toBe(branch.id);
  });

  it("can fork a branch, so there are branches of branches", async () => {
    const one = await service.fork(MAIN_ID, "one", [rect("a")]);
    const two = await service.fork(one.id, "two", [rect("a"), rect("b")]);
    expect(two.parentId).toBe(one.id);
    expect((await service.readIndex()).branches.map((b) => b.parentId)).toEqual([
      null,
      MAIN_ID,
      one.id,
    ]);
  });

  it("leaves the parent's own copy alone", async () => {
    await service.saveScene(MAIN_ID, serializeScene([rect("a")]));
    await service.fork(MAIN_ID, "idea", [rect("a"), rect("extra")]);
    const main = await service.loadScene(MAIN_ID);
    expect(main.status === "ok" && ids(main.elements)).toEqual(["a"]);
  });

  it("refuses an empty, too long or already used name, and an unknown parent", async () => {
    await expect(service.fork(MAIN_ID, "  ", [])).rejects.toMatchObject({ code: "invalid_name" });
    await expect(service.fork(MAIN_ID, "x".repeat(41), [])).rejects.toMatchObject({
      code: "invalid_name",
    });
    await service.fork(MAIN_ID, "Idea", []);
    await expect(service.fork(MAIN_ID, "idea", [])).rejects.toMatchObject({ code: "name_taken" });
    await expect(service.fork(MAIN_ID, "MAIN", [])).rejects.toMatchObject({ code: "name_taken" });
    await expect(service.fork("nope", "fine", [])).rejects.toMatchObject({ code: "not_found" });
  });

  it("does not keep deleted elements in the copy or the fork point", async () => {
    const gone = { ...rect("gone"), isDeleted: true };
    const branch = await service.fork(MAIN_ID, "idea", [rect("a"), gone]);
    const scene = await service.loadScene(branch.id);
    expect(scene.status === "ok" && ids(scene.elements)).toEqual(["a"]);
    expect(ids((await service.loadBase(branch.id))!)).toEqual(["a"]);
  });
});

describe("keeping each branch's board", () => {
  it("saves the main board where it has always been (so boards from before branches are still found)", async () => {
    await service.saveScene(MAIN_ID, serializeScene([rect("a")]));
    expect(await storage.read(CURRENT_KEY)).toContain('"id":"a"');
  });

  it("keeps each branch apart", async () => {
    const branch = await service.fork(MAIN_ID, "idea", [rect("a")]);
    await service.saveScene(branch.id, serializeScene([rect("a"), rect("only-in-idea")]));
    await service.saveScene(MAIN_ID, serializeScene([rect("a"), rect("only-in-main")]));
    const idea = await service.loadScene(branch.id);
    const main = await service.loadScene(MAIN_ID);
    expect(idea.status === "ok" && ids(idea.elements)).toEqual(["a", "only-in-idea"]);
    expect(main.status === "ok" && ids(main.elements)).toEqual(["a", "only-in-main"]);
  });

  it("says empty for a board that was never saved, and broken for one that can not be read", async () => {
    expect((await service.loadScene(MAIN_ID)).status).toBe("empty");
    await storage.write(CURRENT_KEY, "damaged");
    expect((await service.loadScene(MAIN_ID)).status).toBe("broken");
  });

  it("changes which branch is open", async () => {
    const branch = await service.fork(MAIN_ID, "idea", []);
    await service.setActive(MAIN_ID);
    expect((await service.readIndex()).active).toBe(MAIN_ID);
    await service.setActive(branch.id);
    expect((await service.readIndex()).active).toBe(branch.id);
    await expect(service.setActive("nope")).rejects.toMatchObject({ code: "not_found" });
  });

  it("moves the fork point after a merge", async () => {
    const branch = await service.fork(MAIN_ID, "idea", [rect("a")]);
    await service.setBase(branch.id, [rect("a"), rect("b")]);
    expect(ids((await service.loadBase(branch.id))!)).toEqual(["a", "b"]);
    await expect(service.setBase("nope", [])).rejects.toMatchObject({ code: "not_found" });
  });

  it("has no fork point for the main board", async () => {
    expect(await service.loadBase(MAIN_ID)).toBeNull();
  });
});

describe("renaming and deleting branches", () => {
  it("renames, and checks the name like a new one", async () => {
    const a = await service.fork(MAIN_ID, "one", []);
    await service.setActive(MAIN_ID);
    await service.fork(MAIN_ID, "two", []);
    await service.rename(a.id, "uno");
    expect((await service.readIndex()).branches.map((b) => b.name)).toEqual(["main", "uno", "two"]);
    await expect(service.rename(a.id, "TWO")).rejects.toMatchObject({ code: "name_taken" });
    await expect(service.rename(a.id, " ")).rejects.toMatchObject({ code: "invalid_name" });
    await service.rename(a.id, "UNO"); // the same name with other letters is still itself
    await expect(service.rename("nope", "x")).rejects.toMatchObject({ code: "not_found" });
  });

  it("deletes a branch with its board, its fork point and its snapshots", async () => {
    const branch = await service.fork(MAIN_ID, "idea", [rect("a")]);
    await service.saveSnapshot(branch.id, "v1", [rect("a")]);
    await service.setActive(MAIN_ID);
    await service.remove(branch.id);
    expect((await service.readIndex()).branches.map((b) => b.id)).toEqual([MAIN_ID]);
    expect(await storage.read(`branch:${branch.id}`)).toBeNull();
    expect(await storage.read(`base:${branch.id}`)).toBeNull();
    expect(await storage.read(`snapshots:${branch.id}`)).toBeNull();
  });

  it("goes back to the parent when the open branch is deleted", async () => {
    const branch = await service.fork(MAIN_ID, "idea", []);
    await service.remove(branch.id);
    expect((await service.readIndex()).active).toBe(MAIN_ID);
  });

  it("will not delete the main board, a branch that has branches, or something that is not there", async () => {
    await expect(service.remove(MAIN_ID)).rejects.toMatchObject({ code: "cannot_delete_main" });
    const one = await service.fork(MAIN_ID, "one", []);
    await service.fork(one.id, "two", []);
    await expect(service.remove(one.id)).rejects.toMatchObject({ code: "has_children" });
    await expect(service.remove("nope")).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("snapshots", () => {
  it("are saved with a name and the board as it is now, newest last", async () => {
    await service.saveSnapshot(MAIN_ID, "v1 - first idea", [rect("a")]);
    await service.saveSnapshot(MAIN_ID, "v2", [rect("a"), rect("b")]);
    const list = await service.listSnapshots(MAIN_ID);
    expect(list.map((s) => s.name)).toEqual(["v1 - first idea", "v2"]);
    expect(ids(list[0].elements)).toEqual(["a"]);
    expect(ids(list[1].elements)).toEqual(["a", "b"]);
    expect(list[0].createdAt).toMatch(/^2026-01-01T12:00:/);
  });

  it("belong to one branch each", async () => {
    const branch = await service.fork(MAIN_ID, "idea", []);
    await service.saveSnapshot(MAIN_ID, "on main", [rect("a")]);
    await service.saveSnapshot(branch.id, "on idea", [rect("b")]);
    expect((await service.listSnapshots(MAIN_ID)).map((s) => s.name)).toEqual(["on main"]);
    expect((await service.listSnapshots(branch.id)).map((s) => s.name)).toEqual(["on idea"]);
  });

  it("keep their own copy: changing the board afterwards does not change them", async () => {
    const elements = [rect("a")];
    await service.saveSnapshot(MAIN_ID, "v1", elements);
    elements.push(rect("later"));
    expect(ids((await service.listSnapshots(MAIN_ID))[0].elements)).toEqual(["a"]);
  });

  it("can be deleted, and a name is needed", async () => {
    const snapshot = await service.saveSnapshot(MAIN_ID, "v1", [rect("a")]);
    await expect(service.saveSnapshot(MAIN_ID, "  ", [])).rejects.toMatchObject({
      code: "invalid_name",
    });
    await service.deleteSnapshot(MAIN_ID, snapshot.id);
    expect(await service.listSnapshots(MAIN_ID)).toEqual([]);
  });

  it("do not include deleted elements", async () => {
    await service.saveSnapshot(MAIN_ID, "v1", [rect("a"), { ...rect("x"), isDeleted: true }]);
    expect(ids((await service.listSnapshots(MAIN_ID))[0].elements)).toEqual(["a"]);
  });

  it("are empty for a branch that has none, and a damaged list is treated as empty", async () => {
    expect(await service.listSnapshots(MAIN_ID)).toEqual([]);
    await storage.write(`snapshots:${MAIN_ID}`, "{{{");
    expect(await service.listSnapshots(MAIN_ID)).toEqual([]);
  });

  it("skip a snapshot whose board can not be read, and keep the others", async () => {
    await service.saveSnapshot(MAIN_ID, "good", [rect("a")]);
    const list = JSON.parse((await storage.read(`snapshots:${MAIN_ID}`))!);
    list.snapshots.push({
      id: "bad",
      name: "bad",
      createdAt: "2026-01-01T00:00:00Z",
      scene: "garbage",
    });
    await storage.write(`snapshots:${MAIN_ID}`, JSON.stringify(list));
    expect((await service.listSnapshots(MAIN_ID)).map((s) => s.name)).toEqual(["good"]);
  });
});

describe("errors", () => {
  it("are BranchErrors with a code, so the screens can say what went wrong", async () => {
    const error = await service.rename("nope", "x").catch((e) => e);
    expect(error).toBeInstanceOf(BranchError);
    expect(error.code).toBe("not_found");
  });

  it("let a problem with the storage through", async () => {
    const broken: BoardStorage = {
      read: async () => null,
      write: async () => {
        throw new Error("the disk is full");
      },
      remove: async () => {},
    };
    const failing = createBranchService(broken);
    await expect(failing.fork(MAIN_ID, "idea", [])).rejects.toThrow("the disk is full");
  });
});
