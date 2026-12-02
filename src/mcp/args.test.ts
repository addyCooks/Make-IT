import { describe, expect, it } from "vitest";
import { USAGE, parseArguments } from "./args";

describe("parseArguments", () => {
  it("takes the folder", () => {
    expect(parseArguments(["boards"])).toEqual({ kind: "run", folder: "boards" });
    expect(parseArguments(["C:\Users\me\My Boards"])).toEqual({
      kind: "run",
      folder: "C:\Users\me\My Boards",
    });
  });

  it("needs a folder, and says how to give one", () => {
    const parsed = parseArguments([]);
    expect(parsed.kind).toBe("error");
    expect(parsed.kind === "error" && parsed.message).toMatch(/folder/);
  });

  it("only takes one folder", () => {
    const parsed = parseArguments(["a", "b"]);
    expect(parsed.kind === "error" && parsed.message).toMatch(/one folder/);
  });

  it("refuses an option it does not know, rather than taking it for a folder", () => {
    const parsed = parseArguments(["--allow-everything"]);
    expect(parsed.kind === "error" && parsed.message).toMatch(/--allow-everything/);
  });

  it("refuses an empty folder name", () => {
    expect(parseArguments([""]).kind).toBe("error");
    expect(parseArguments(["   "]).kind).toBe("error");
  });

  it("shows the help for --help and -h, even next to a folder", () => {
    expect(parseArguments(["--help"])).toEqual({ kind: "help" });
    expect(parseArguments(["-h"])).toEqual({ kind: "help" });
    expect(parseArguments(["boards", "--help"])).toEqual({ kind: "help" });
  });

  it("has help that says what the server does and how to start it", () => {
    expect(USAGE).toMatch(/Model Context Protocol/);
    expect(USAGE).toMatch(/folder/);
    expect(USAGE).toMatch(/\.makeit/);
  });
});
