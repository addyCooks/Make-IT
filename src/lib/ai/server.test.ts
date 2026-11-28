import { describe, expect, it } from "vitest";
import { limitFromEnv, visitorKey } from "./server";

describe("limitFromEnv", () => {
  it("reads a whole number of 1 or more", () => {
    expect(limitFromEnv("25", 40)).toBe(25);
    expect(limitFromEnv(" 7 ", 40)).toBe(7);
  });

  it("uses the default for anything else", () => {
    for (const value of [undefined, "", "abc", "0", "-3", "2.5", "NaN"]) {
      expect(limitFromEnv(value, 40)).toBe(40);
    }
  });
});

describe("visitorKey", () => {
  const request = (headers: Record<string, string>) =>
    new Request("http://localhost/x", { headers });

  it("takes the first address of x-forwarded-for, which is the visitor's", () => {
    expect(visitorKey(request({ "x-forwarded-for": "203.0.113.5, 10.0.0.1, 10.0.0.2" }))).toBe(
      "203.0.113.5",
    );
  });

  it("falls back to x-real-ip, and then to one shared name for local use", () => {
    expect(visitorKey(request({ "x-real-ip": "198.51.100.7" }))).toBe("198.51.100.7");
    expect(visitorKey(request({}))).toBe("local");
  });

  it("keeps a strange header short", () => {
    expect(visitorKey(request({ "x-forwarded-for": "x".repeat(500) })).length).toBeLessThanOrEqual(
      64,
    );
  });
});
