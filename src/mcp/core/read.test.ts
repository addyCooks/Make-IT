import { describe, expect, it } from "vitest";
import { ToolError } from "../errors";
import type { EdgeSpec, NodeSpec } from "../graph/types";
import { boardFromNodes } from "./edit";
import { codeFrom, compareElements, describeElements, svgFrom } from "./read";

const node = (id: string, label = id, kind: NodeSpec["kind"] = "box"): NodeSpec => ({
  id,
  label,
  kind,
});
const edge = (from: string, to: string, label?: string): EdgeSpec => ({ from, to, label });
const shop = () =>
  boardFromNodes([node("web", "Web app"), node("api", "API")], [edge("web", "api", "HTTPS")]);
const refusal = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ToolError);
    return (error as ToolError).message;
  }
  throw new Error("it did not refuse");
};

describe("describeElements", () => {
  it("gives the interviewer's text and then every node and edge with its id", () => {
    const text = describeElements(shop());
    expect(text).toContain("Board summary: 2 components, 1 connection");
    expect(text).toContain("- web (box): Web app");
    expect(text).toContain('- web -> api: "HTTPS"');
  });

  it("says when the board is empty", () => {
    expect(describeElements([])).toBe("The board is empty.");
  });
});

describe("svgFrom", () => {
  it("draws the board as an SVG", () => {
    const svg = svgFrom(shop(), { theme: "light", background: true, scale: 1 }, "Shop");
    expect(svg.startsWith("<?xml")).toBe(true);
    expect(svg).toContain("Web app");
  });

  it("says there is nothing to draw, naming the board", () => {
    expect(
      refusal(() => svgFrom([], { theme: "light", background: true, scale: 1 }, "Shop")),
    ).toMatch(/nothing to draw: Shop is empty/i);
  });
});

describe("codeFrom", () => {
  const er = () =>
    boardFromNodes(
      [
        node("users", "users\nid: uuid pk\nemail: text unique"),
        node("orders", "orders\nid: uuid pk"),
      ],
      [edge("orders", "users")],
    );

  it("writes SQL for an ER board, or Prisma, or both", () => {
    expect(codeFrom(er(), { mode: "er", format: "sql" }, "Shop")).toContain("CREATE TABLE users");
    expect(codeFrom(er(), { mode: "er", format: "prisma" }, "Shop")).toMatch(/model User \{/);
    const both = codeFrom(er(), { mode: "er" }, "Shop");
    expect(both).toContain("CREATE TABLE users");
    expect(both).toMatch(/model User \{/);
  });

  it("writes the files of a component tree", () => {
    const tree = boardFromNodes(
      [node("app", "App"), node("header", "Header")],
      [edge("app", "header")],
    );
    expect(codeFrom(tree, { mode: "components" }, "UI")).toContain(
      "components/App/Header/Header.tsx",
    );
  });

  it("fails with the reasons when the board can not be converted, naming it", () => {
    const bad = boardFromNodes([node("a", "A"), node("b", "B?", "diamond")], [edge("a", "b")]);
    expect(refusal(() => codeFrom(bad, { mode: "components" }, "Bad"))).toMatch(
      /Could not convert Bad to code/,
    );
    expect(refusal(() => codeFrom([], { mode: "er" }, "Empty"))).toMatch(/nothing to convert/i);
  });
});

describe("compareElements", () => {
  it("says two identical boards are identical", () => {
    expect(compareElements(shop(), shop(), "A", "B")).toMatch(
      /Comparing A \(before\) with B \(after\)\. The boards are identical/,
    );
  });

  it("lists what was added and removed", () => {
    const more = boardFromNodes(
      [node("web", "Web app"), node("api", "API"), node("db", "DB")],
      [edge("web", "api", "HTTPS")],
    );
    const text = compareElements(shop(), more, "A", "B");
    expect(text).toContain("node 'db' added");
    expect(compareElements(more, shop(), "B", "A")).toContain("node 'db' removed");
  });
});
