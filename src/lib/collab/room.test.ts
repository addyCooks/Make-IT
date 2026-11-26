import { describe, expect, it } from "vitest";
import { createRoomId, isValidRoomId, roomIdFromSearch, roomLink } from "./room";

describe("createRoomId", () => {
  it("makes a long name from letters, digits, - and _", () => {
    expect(createRoomId()).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });

  it("makes a different name each time", () => {
    const names = new Set(Array.from({ length: 200 }, () => createRoomId()));
    expect(names.size).toBe(200);
  });

  it("is made from the random bytes it is given (16 of them, so 128 bits)", () => {
    const bytes = (n: number) => new Uint8Array(n).fill(0);
    expect(createRoomId(bytes)).toBe("AAAAAAAAAAAAAAAAAAAAAA");
    const ones = (n: number) => new Uint8Array(n).fill(255);
    expect(createRoomId(ones)).toBe("_____________________w");
  });
});

describe("isValidRoomId", () => {
  it("accepts what the server accepts: 8 to 64 letters, digits, - and _", () => {
    expect(isValidRoomId("abcDEF12")).toBe(true);
    expect(isValidRoomId("a-b_c-d_e-f_g-h_i-j_k-")).toBe(true);
    expect(isValidRoomId("x".repeat(64))).toBe(true);
  });

  it("refuses everything else", () => {
    for (const bad of [
      "",
      "short",
      "x".repeat(65),
      "has space1",
      "slash/inside",
      "dots.dots.dots",
      "ünïcödé123",
    ]) {
      expect(isValidRoomId(bad)).toBe(false);
    }
  });
});

describe("roomIdFromSearch", () => {
  it("reads the room from the address", () => {
    expect(roomIdFromSearch("?room=abcDEF12")).toBe("abcDEF12");
    expect(roomIdFromSearch("?x=1&room=abcDEF12&y=2")).toBe("abcDEF12");
  });

  it("is null when there is no room, or the name cannot be one", () => {
    expect(roomIdFromSearch("")).toBeNull();
    expect(roomIdFromSearch("?devtools=off")).toBeNull();
    expect(roomIdFromSearch("?room=")).toBeNull();
    expect(roomIdFromSearch("?room=short")).toBeNull();
    expect(roomIdFromSearch("?room=../../etc/passwd")).toBeNull();
  });
});

describe("roomLink", () => {
  it("is the address of the board with the room in it", () => {
    expect(roomLink("https://rea.example", "abcDEF12")).toBe(
      "https://rea.example/board?room=abcDEF12",
    );
    expect(roomLink("http://localhost:3100/", "abcDEF12")).toBe(
      "http://localhost:3100/board?room=abcDEF12",
    );
  });
});
