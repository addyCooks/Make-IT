import { beforeEach, describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { consumeSeedRequest, requestSeed } from "./seedRequest";

const drawing = (id: string) => [
  createElement("rectangle", { id, x: 0, y: 0, width: 10, height: 10 }),
];

beforeEach(() => {
  consumeSeedRequest("a");
  consumeSeedRequest("b");
});

describe("seed requests", () => {
  it("are not there until somebody asks", () => {
    expect(consumeSeedRequest("a")).toBeNull();
  });

  it("keep the drawing for the board they were made for and are used up by the first look", () => {
    const shapes = drawing("shape");
    requestSeed("a", shapes);
    expect(consumeSeedRequest("b")).toBeNull();
    expect(consumeSeedRequest("a")).toBe(shapes);
    expect(consumeSeedRequest("a")).toBeNull();
  });

  it("can be asked for several boards", () => {
    requestSeed("a", drawing("one"));
    requestSeed("b", drawing("two"));
    expect(consumeSeedRequest("b")?.[0].id).toBe("two");
    expect(consumeSeedRequest("a")?.[0].id).toBe("one");
  });

  it("can be an empty drawing (a new board starts empty, which is not the same as no request)", () => {
    requestSeed("a", []);
    expect(consumeSeedRequest("a")).toEqual([]);
  });
});
