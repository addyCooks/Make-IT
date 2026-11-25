import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { applyPatches } from "./patch";
import { expandToGroups, groupElements, outermostGroupId, ungroupElements } from "./groups";

const el = (id: string, groupIds: string[] = [], isDeleted = false) =>
  createElement("rectangle", { id, x: 0, y: 0, width: 10, height: 10, groupIds, isDeleted });

describe("outermostGroupId", () => {
  it("is null for an element that is in no group", () => {
    expect(outermostGroupId(el("a"))).toBeNull();
  });

  it("is the last id of groupIds (innermost group comes first)", () => {
    expect(outermostGroupId(el("a", ["inner", "outer"]))).toBe("outer");
  });
});

describe("expandToGroups", () => {
  it("adds every member of a group when one member is picked", () => {
    const elements = [el("a", ["g"]), el("b", ["g"]), el("c")];
    expect(expandToGroups(elements, ["a"])).toEqual(["a", "b"]);
  });

  it("leaves elements that are in no group alone", () => {
    const elements = [el("a"), el("b")];
    expect(expandToGroups(elements, ["b"])).toEqual(["b"]);
  });

  it("uses the outermost group, so a group inside a group comes along whole", () => {
    const elements = [el("a", ["inner", "outer"]), el("b", ["inner", "outer"]), el("c", ["outer"])];
    expect(expandToGroups(elements, ["a"])).toEqual(["a", "b", "c"]);
  });

  it("ignores deleted members and keeps the scene order without repeats", () => {
    const elements = [el("a", ["g"]), el("gone", ["g"], true), el("b", ["g"])];
    expect(expandToGroups(elements, ["b", "a", "b"])).toEqual(["a", "b"]);
  });
});

describe("groupElements", () => {
  it("puts the new group id on every picked element, as the outermost group", () => {
    const elements = [el("a"), el("b", ["old"]), el("c")];
    const next = applyPatches(elements, groupElements(elements, ["a", "b"], "new"));
    expect(next.map((e) => e.groupIds)).toEqual([["new"], ["old", "new"], []]);
  });

  it("does nothing for a single element (a group needs at least two)", () => {
    expect(groupElements([el("a"), el("b")], ["a"], "new")).toEqual([]);
  });

  it("does nothing when everything picked is already one and the same group", () => {
    const elements = [el("a", ["g"]), el("b", ["g"])];
    expect(groupElements(elements, ["a", "b"], "new")).toEqual([]);
  });

  it("ignores deleted elements", () => {
    const elements = [el("a"), el("b", [], true)];
    expect(groupElements(elements, ["a", "b"], "new")).toEqual([]);
  });
});

describe("ungroupElements", () => {
  it("removes the outermost group, so an inner group stays", () => {
    const elements = [el("a", ["inner", "outer"]), el("b", ["inner", "outer"])];
    const next = applyPatches(elements, ungroupElements(elements, ["a", "b"]));
    expect(next.map((e) => e.groupIds)).toEqual([["inner"], ["inner"]]);
  });

  it("frees the elements of a simple group", () => {
    const elements = [el("a", ["g"]), el("b", ["g"]), el("c")];
    const next = applyPatches(elements, ungroupElements(elements, ["a", "b"]));
    expect(next.map((e) => e.groupIds)).toEqual([[], [], []]);
  });

  it("ungroups several groups at once", () => {
    const elements = [el("a", ["g1"]), el("b", ["g1"]), el("c", ["g2"]), el("d", ["g2"])];
    const next = applyPatches(elements, ungroupElements(elements, ["a", "b", "c", "d"]));
    expect(next.every((e) => e.groupIds.length === 0)).toBe(true);
  });

  it("does nothing for elements that are in no group", () => {
    expect(ungroupElements([el("a")], ["a"])).toEqual([]);
  });
});
