import { describe, expect, it } from "vitest";
import type { SceneElement } from "@/lib/elements/types";
import { arrow, box, type Box } from "./fixtures";
import { generateCode } from "./generate";

const scene = (...parts: (SceneElement | Box)[]): SceneElement[] =>
  parts.flatMap((part) => ("elements" in part ? part.elements : [part]));

const users = () => box(0, 0, ["users", "id: uuid pk", "email: text unique"]);
const orders = () => box(400, 0, ["orders", "id: uuid pk"]);

describe("generateCode: ER diagram", () => {
  it("gives the SQL and the Prisma schema", () => {
    const u = users();
    const o = orders();
    const result = generateCode(scene(u, o, arrow(o.rect, u.rect)), "er");
    if (result.mode !== "er") throw new Error("wrong mode");
    expect(result.ok).toBe(true);
    expect(result.empty).toBe(false);
    expect(result.sql).toContain("CREATE TABLE users");
    expect(result.sql).toContain("user_id uuid NOT NULL REFERENCES users (id)");
    expect(result.prisma).toContain("model User {");
    expect(result.problems).toEqual([]);
  });

  it("gives no code, only the problems, when something stops it", () => {
    const u = users();
    const o = orders();
    const result = generateCode(scene(u, o, arrow(o.rect, u.rect, { unbound: "end" })), "er");
    if (result.mode !== "er") throw new Error("wrong mode");
    expect(result.ok).toBe(false);
    expect(result.sql).toBe("");
    expect(result.prisma).toBe("");
    expect(result.problems).toHaveLength(1);
  });

  it("keeps the code and the warnings when there are only warnings", () => {
    const u = users();
    const stray = box(900, 900, [], {}); // a rectangle with no text
    const result = generateCode(scene(u, stray), "er");
    if (result.mode !== "er") throw new Error("wrong mode");
    expect(result.ok).toBe(true);
    expect(result.sql).toContain("CREATE TABLE users");
    expect(result.problems.map((p) => p.level)).toEqual(["warning"]);
  });

  it("is empty, and fine, for an empty board", () => {
    const result = generateCode([], "er");
    expect(result).toMatchObject({
      mode: "er",
      ok: true,
      empty: true,
      sql: "",
      prisma: "",
      problems: [],
    });
  });
});

describe("generateCode: component tree", () => {
  it("gives the files and the folder tree", () => {
    const app = box(300, 0, ["App"]);
    const header = box(0, 200, ["Header"]);
    const result = generateCode(scene(app, header, arrow(app.rect, header.rect)), "components");
    if (result.mode !== "components") throw new Error("wrong mode");
    expect(result.ok).toBe(true);
    expect(result.files.map((f) => f.path)).toEqual([
      "components/App/App.tsx",
      "components/App/Header/Header.tsx",
    ]);
    expect(result.folders).toContain("└── App/");
  });

  it("gives no files, only the problems, when something stops it", () => {
    const a = box(0, 0, ["A"]);
    const result = generateCode(scene(a, arrow(a.rect, a.rect)), "components");
    if (result.mode !== "components") throw new Error("wrong mode");
    expect(result.ok).toBe(false);
    expect(result.files).toEqual([]);
    expect(result.folders).toBe("");
  });

  it("is empty, and fine, for an empty board", () => {
    expect(generateCode([], "components")).toMatchObject({
      mode: "components",
      ok: true,
      empty: true,
      files: [],
    });
  });

  it("reads the same drawing differently in the two modes", () => {
    const u = users();
    const o = orders();
    const elements = scene(u, o, arrow(o.rect, u.rect));
    expect(generateCode(elements, "er").mode).toBe("er");
    const components = generateCode(elements, "components");
    if (components.mode !== "components") throw new Error("wrong mode");
    expect(components.files.map((f) => f.path)).toEqual([
      "components/Orders/Orders.tsx",
      "components/Orders/Users/Users.tsx",
    ]);
  });
});
