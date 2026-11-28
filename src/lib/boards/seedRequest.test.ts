import { beforeEach, describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { clearSeedRequest, peekSeedRequest, requestSeed } from "./seedRequest";

const drawing = (id: string) => [
  createElement("rectangle", { id, x: 0, y: 0, width: 10, height: 10 }),
];

beforeEach(() => {
  clearSeedRequest("a");
  clearSeedRequest("b");
});

describe("seed requests", () => {
  it("are not there until somebody asks", () => {
    expect(peekSeedRequest("a")).toBeNull();
  });

  it("keep the drawing for the board they were made for", () => {
    const shapes = drawing("shape");
    requestSeed("a", shapes);
    expect(peekSeedRequest("b")).toBeNull();
    expect(peekSeedRequest("a")).toBe(shapes);
  });

  it("can be looked at again and again until they are cleared (a room that is started twice gets it both times)", () => {
    requestSeed("a", drawing("one"));
    expect(peekSeedRequest("a")).not.toBeNull();
    expect(peekSeedRequest("a")).not.toBeNull();
    clearSeedRequest("a");
    expect(peekSeedRequest("a")).toBeNull();
  });

  it("can be asked for several boards", () => {
    requestSeed("a", drawing("one"));
    requestSeed("b", drawing("two"));
    clearSeedRequest("b");
    expect(peekSeedRequest("b")).toBeNull();
    expect(peekSeedRequest("a")?.[0].id).toBe("one");
  });

  it("can be an empty drawing (a new board starts empty, which is not the same as no request)", () => {
    requestSeed("a", []);
    expect(peekSeedRequest("a")).toEqual([]);
  });

  it("clearing a board that has no request is fine", () => {
    expect(() => clearSeedRequest("never")).not.toThrow();
  });
});
