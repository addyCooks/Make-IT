import { describe, expect, it } from "vitest";
import { CAN_DO, CANNOT_DO } from "./permissions";

// The Allow page promises what an app can and can not do. The connector (docs/connector.md) and the database enforce the same
// list, so these tests keep the words on the page from drifting away from that promise.

describe("what the Allow page promises", () => {
  it("lists what the app can do", () => {
    expect(CAN_DO).toEqual([
      "see the list of your boards",
      "read the boards you ask it about",
      "create new boards",
      "change boards where you are an owner or an editor",
    ]);
  });

  it("says plainly what it can not do: delete boards, invite people, change who can see a board", () => {
    expect(CANNOT_DO.join(" | ")).toMatch(/delete boards/);
    expect(CANNOT_DO.join(" | ")).toMatch(/invite people/);
    expect(CANNOT_DO.join(" | ")).toMatch(/change who can see a board/);
    expect(CANNOT_DO).toHaveLength(3);
  });

  it("has no empty or repeated line", () => {
    const all = [...CAN_DO, ...CANNOT_DO];
    expect(all.every((line) => line.trim().length > 5)).toBe(true);
    expect(new Set(all).size).toBe(all.length);
  });
});
