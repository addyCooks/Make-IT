import { describe, expect, it } from "vitest";
import type { SceneElement } from "@/lib/elements/types";
import { readEr } from "./er";
import { arrow, box, type Box } from "./fixtures";
import { generateSql } from "./sql";

const scene = (...parts: (SceneElement | Box)[]): SceneElement[] =>
  parts.flatMap((part) => ("elements" in part ? part.elements : [part]));

function sqlOf(elements: SceneElement[]): string {
  const { schema, problems } = readEr(elements);
  if (!schema) throw new Error(problems.map((p) => p.message).join(" | "));
  return generateSql(schema);
}

describe("generateSql", () => {
  it("writes the example from the plan: tables, columns, primary key, unique and a foreign key", () => {
    const users = box(0, 0, ["users", "id: uuid pk", "email: text unique"]);
    const orders = box(400, 0, ["orders", "id: uuid pk", "total: numeric(10,2) default 0"]);
    expect(sqlOf(scene(users, orders, arrow(orders.rect, users.rect)))).toBe(
      [
        "-- PostgreSQL schema, generated from the diagram",
        "",
        "CREATE TABLE users (",
        "  id uuid PRIMARY KEY,",
        "  email text NOT NULL UNIQUE",
        ");",
        "",
        "CREATE TABLE orders (",
        "  id uuid PRIMARY KEY,",
        "  total numeric(10,2) NOT NULL DEFAULT 0,",
        "  user_id uuid NOT NULL REFERENCES users (id)",
        ");",
        "",
      ].join("\n"),
    );
  });

  it("is empty for a diagram with no tables", () => {
    expect(generateSql({ tables: [], relations: [] })).toBe("");
  });

  it("makes a column optional only when it says null", () => {
    const t = box(0, 0, ["notes", "id: serial pk", "body: text null", "title: text"]);
    const sql = sqlOf(scene(t));
    expect(sql).toContain("  id serial PRIMARY KEY,");
    expect(sql).toContain("  body text,");
    expect(sql).toContain("  title text NOT NULL");
  });

  it("writes defaults as they were written, and arrays and sizes in SQL's way", () => {
    const t = box(0, 0, [
      "events",
      "id: uuid pk default gen_random_uuid()",
      "created_at: timestamptz default now()",
      "status: varchar(20) default 'new'",
      "tags: text[]",
      "score: float",
    ]);
    const sql = sqlOf(scene(t));
    expect(sql).toContain("id uuid PRIMARY KEY DEFAULT gen_random_uuid(),");
    expect(sql).toContain("created_at timestamptz NOT NULL DEFAULT now(),");
    expect(sql).toContain("status varchar(20) NOT NULL DEFAULT 'new',");
    expect(sql).toContain("tags text[] NOT NULL,");
    expect(sql).toContain("score double precision NOT NULL\n");
  });

  it("writes a primary key of several columns as one clause", () => {
    const link = box(0, 0, ["user_roles", "user_id: uuid pk", "role_id: uuid pk"]);
    expect(sqlOf(scene(link))).toContain(
      [
        "CREATE TABLE user_roles (",
        "  user_id uuid NOT NULL,",
        "  role_id uuid NOT NULL,",
        "  PRIMARY KEY (user_id, role_id)",
        ");",
      ].join("\n"),
    );
  });

  it("creates the table an arrow points at first, whatever order the tables were drawn in", () => {
    const orders = box(0, 0, ["orders", "id: uuid pk"]);
    const users = box(400, 0, ["users", "id: uuid pk"]);
    const items = box(800, 0, ["items", "id: uuid pk"]);
    const sql = sqlOf(
      scene(orders, users, items, arrow(orders.rect, users.rect), arrow(items.rect, orders.rect)),
    );
    const order = [...sql.matchAll(/CREATE TABLE (\w+)/g)].map((m) => m[1]);
    expect(order).toEqual(["users", "orders", "items"]);
  });

  it("keeps the drawing order for tables that do not depend on each other", () => {
    const b = box(0, 0, ["b", "id: int pk"]);
    const a = box(400, 0, ["a", "id: int pk"]);
    expect([...sqlOf(scene(b, a)).matchAll(/CREATE TABLE (\w+)/g)].map((m) => m[1])).toEqual([
      "b",
      "a",
    ]);
  });

  it("writes an arrow from a table to itself inside the table", () => {
    const c = box(0, 0, ["categories", "id: int pk", "name: text"]);
    const sql = sqlOf(scene(c, arrow(c.rect, c.rect)));
    expect(sql).toContain("  parent_id integer REFERENCES categories (id)\n");
    expect(sql).not.toContain("ALTER TABLE");
  });

  it("adds the foreign keys of tables that point at each other afterwards", () => {
    const a = box(0, 0, ["authors", "id: int pk"]);
    const b = box(400, 0, ["books", "id: int pk"]);
    const sql = sqlOf(scene(a, b, arrow(a.rect, b.rect), arrow(b.rect, a.rect)));
    expect(sql).toBe(
      [
        "-- PostgreSQL schema, generated from the diagram",
        "",
        "CREATE TABLE authors (",
        "  id integer PRIMARY KEY,",
        "  book_id integer NOT NULL",
        ");",
        "",
        "CREATE TABLE books (",
        "  id integer PRIMARY KEY,",
        "  author_id integer NOT NULL REFERENCES authors (id)",
        ");",
        "",
        "ALTER TABLE authors ADD CONSTRAINT authors_book_id_fkey FOREIGN KEY (book_id) REFERENCES books (id);",
        "",
      ].join("\n"),
    );
  });

  it("writes a foreign key column that is also unique (one to one)", () => {
    const users = box(0, 0, ["users", "id: uuid pk"]);
    const profiles = box(400, 0, ["profiles", "user_id: uuid pk fk users", "bio: text null"]);
    const sql = sqlOf(scene(users, profiles, arrow(profiles.rect, users.rect)));
    expect(sql).toContain("  user_id uuid PRIMARY KEY REFERENCES users (id),");
  });

  it("uses the columns that were written for a foreign key", () => {
    const users = box(0, 0, ["users", "id: uuid pk"]);
    const posts = box(400, 0, [
      "posts",
      "id: uuid pk",
      "author_id: uuid null fk users",
      "slug: text unique",
    ]);
    const sql = sqlOf(scene(users, posts, arrow(posts.rect, users.rect)));
    expect(sql).toContain("  author_id uuid REFERENCES users (id),");
    expect(sql).toContain("  slug text NOT NULL UNIQUE\n");
  });

  it("puts quotes round names that SQL would not take as they are", () => {
    const user = box(0, 0, ["user", "id: int pk", "Email: text", "select: text"]);
    const sql = sqlOf(scene(user));
    expect(sql).toContain('CREATE TABLE "user" (');
    expect(sql).toContain('  "Email" text NOT NULL,');
    expect(sql).toContain('  "select" text NOT NULL\n');
  });

  it("quotes the table in a foreign key too", () => {
    const user = box(0, 0, ["user", "id: int pk"]);
    const orders = box(400, 0, ["orders", "id: int pk"]);
    expect(sqlOf(scene(user, orders, arrow(orders.rect, user.rect)))).toContain(
      '  user_id integer NOT NULL REFERENCES "user" (id)',
    );
  });
});
