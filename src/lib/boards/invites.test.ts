import { describe, expect, it } from "vitest";
import {
  createInviteToken,
  hashInviteToken,
  inviteLink,
  isInviteToken,
  tokenFromPath,
} from "./invites";

describe("createInviteToken", () => {
  it("is a long secret of letters, digits, - and _ (256 random bits)", () => {
    const token = createInviteToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(isInviteToken(token)).toBe(true);
  });

  it("is different every time", () => {
    expect(new Set(Array.from({ length: 100 }, () => createInviteToken())).size).toBe(100);
  });

  it("is made from the random bytes it is given (32 of them)", () => {
    expect(createInviteToken((n) => new Uint8Array(n).fill(0))).toBe("A".repeat(43));
    let asked = 0;
    createInviteToken((n) => {
      asked = n;
      return new Uint8Array(n);
    });
    expect(asked).toBe(32);
  });
});

describe("hashInviteToken", () => {
  it("is the SHA-256 fingerprint as lower-case hex, the same one the database works out", async () => {
    expect(await hashInviteToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("is different for different secrets and the same for the same one", async () => {
    expect(await hashInviteToken("one")).not.toBe(await hashInviteToken("two"));
    expect(await hashInviteToken("one")).toBe(await hashInviteToken("one"));
  });

  it("is not the secret", async () => {
    const secret = createInviteToken();
    expect(await hashInviteToken(secret)).not.toContain(secret);
  });
});

describe("inviteLink and tokenFromPath", () => {
  it("makes a link to the join page and reads the secret back from it", () => {
    const token = createInviteToken();
    const link = inviteLink("https://rea.example/", token);
    expect(link).toBe(`https://rea.example/join/${token}`);
    expect(tokenFromPath(new URL(link).pathname)).toBe(token);
  });

  it("finds nothing in a path that is not an invite", () => {
    expect(tokenFromPath("/boards")).toBeNull();
    expect(tokenFromPath("/join/")).toBeNull();
    expect(tokenFromPath("/join/short")).toBeNull();
    expect(tokenFromPath("/join/has space in it")).toBeNull();
    expect(tokenFromPath("/join/" + "x".repeat(65))).toBeNull();
  });
});

describe("isInviteToken", () => {
  it("accepts a secret shaped like ours and nothing else", () => {
    expect(isInviteToken("A".repeat(43))).toBe(true);
    for (const bad of [
      "",
      "short",
      "a b".repeat(20),
      "x".repeat(65),
      "../../etc/passwd",
      42,
      null,
    ]) {
      expect(isInviteToken(bad as string)).toBe(false);
    }
  });
});
