import { describe, expect, it } from "vitest";
import { callbackUrl, safeNextPath } from "./redirect";

describe("safeNextPath", () => {
  it("keeps a path on this website", () => {
    expect(safeNextPath("/boards")).toBe("/boards");
    expect(safeNextPath("/join/abc_DEF-123")).toBe("/join/abc_DEF-123");
    expect(safeNextPath("/boards/3f2b?x=1#top")).toBe("/boards/3f2b?x=1#top");
  });

  it("falls back to the dashboard for anything that could lead to another website", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "\\\\evil.example",
      "javascript:alert(1)",
      "boards",
      "",
      "/\n/evil.example",
      "/a b\tc",
    ]) {
      expect(safeNextPath(bad)).toBe("/boards");
    }
  });

  it("falls back for something that is not text", () => {
    expect(safeNextPath(null)).toBe("/boards");
    expect(safeNextPath(undefined)).toBe("/boards");
    expect(safeNextPath(42 as unknown as string)).toBe("/boards");
  });
});

describe("callbackUrl", () => {
  it("is where the login provider sends people back to, with where they were going", () => {
    expect(callbackUrl("https://rea.example", "/join/abc")).toBe(
      "https://rea.example/auth/callback?next=%2Fjoin%2Fabc",
    );
  });

  it("checks the destination too", () => {
    expect(callbackUrl("https://rea.example", "//evil.example")).toBe(
      "https://rea.example/auth/callback?next=%2Fboards",
    );
  });
});
