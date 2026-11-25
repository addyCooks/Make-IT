import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { applyPatches } from "./patch";

const rect = (id: string, x = 0) =>
  createElement("rectangle", { id, x, y: 0, width: 10, height: 10 });

describe("applyPatches", () => {
  it("changes only the elements that have a patch, and bumps their version", () => {
    const a = rect("a");
    const b = rect("b");
    const result = applyPatches([a, b], [{ id: "a", changes: { x: 40 } }]);
    expect(result[0]).toMatchObject({ id: "a", x: 40, version: 2 });
    expect(result[1]).toBe(b);
  });

  it("keeps the order of the elements", () => {
    const result = applyPatches(
      [rect("a"), rect("b"), rect("c")],
      [
        { id: "c", changes: { x: 1 } },
        { id: "a", changes: { x: 2 } },
      ],
    );
    expect(result.map((el) => el.id)).toEqual(["a", "b", "c"]);
  });

  it("returns the very same list when nothing changes", () => {
    const list = [rect("a")];
    expect(applyPatches(list, [])).toBe(list);
    expect(applyPatches(list, [{ id: "a", changes: { x: 0 } }])).toBe(list);
    expect(applyPatches(list, [{ id: "missing", changes: { x: 5 } }])).toBe(list);
  });

  it("applies several patches for the same element one after the other", () => {
    const result = applyPatches(
      [rect("a")],
      [
        { id: "a", changes: { x: 5 } },
        { id: "a", changes: { y: 7 } },
      ],
    );
    expect(result[0]).toMatchObject({ x: 5, y: 7 });
  });
});
