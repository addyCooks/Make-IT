import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SceneElement } from "@/lib/elements/types";
import { readEr } from "./er";
import { arrow, box, type Box } from "./fixtures";
import { generateSql } from "./sql";

/**
 * The generated SQL is run in a real PostgreSQL (the embedded one), so "valid SQL" is not just our own
 * opinion: every example below must be accepted, and the keys must really work.
 */

const scene = (...parts: (SceneElement | Box)[]): SceneElement[] =>
  parts.flatMap((part) => ("elements" in part ? part.elements : [part]));

function sqlOf(elements: SceneElement[]): string {
  const { schema, problems } = readEr(elements);
  if (!schema) throw new Error(problems.map((p) => p.message).join(" | "));
  return generateSql(schema);
}

let db: PGlite;
// The embedded PostgreSQL takes a few seconds to start; on a busy computer (the whole suite runs in parallel) it
// once needed more than the default 10 s, so it gets a minute.
beforeAll(async () => {
  db = new PGlite();
  await db.waitReady;
}, 60_000);
afterAll(async () => {
  await db.close();
});

/** Runs a script on an empty database and returns the names of the tables that exist afterwards. */
async function run(sql: string): Promise<string[]> {
  await db.exec("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await db.exec(sql);
  const result = await db.query<{ table_name: string }>(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name",
  );
  return result.rows.map((row) => row.table_name);
}

describe("generated SQL, run in PostgreSQL", () => {
  it("creates the tables of the example, with a working foreign key", async () => {
    const users = box(0, 0, [
      "users",
      "id: uuid pk default gen_random_uuid()",
      "email: text unique",
    ]);
    const orders = box(400, 0, ["orders", "id: serial pk", "total: numeric(10,2) default 0"]);
    const sql = sqlOf(scene(orders, users, arrow(orders.rect, users.rect)));
    expect(await run(sql)).toEqual(["orders", "users"]);

    const user = await db.query<{ id: string }>(
      "INSERT INTO users (email) VALUES ('a@example.com') RETURNING id",
    );
    await db.exec(`INSERT INTO orders (user_id) VALUES ('${user.rows[0].id}')`);
    await expect(
      db.exec("INSERT INTO orders (user_id) VALUES ('00000000-0000-0000-0000-000000000000')"),
    ).rejects.toThrow(/foreign key/i);
    await expect(db.exec("INSERT INTO users (email) VALUES ('a@example.com')")).rejects.toThrow(
      /unique/i,
    );
  });

  it("creates tables that point at each other", async () => {
    const a = box(0, 0, ["authors", "id: int pk"]);
    const b = box(400, 0, ["books", "id: int pk"]);
    const sql = sqlOf(scene(a, b, arrow(a.rect, b.rect), arrow(b.rect, a.rect)));
    expect(await run(sql)).toEqual(["authors", "books"]);
  });

  it("creates a table that points at itself, which can hold a row with no parent", async () => {
    const c = box(0, 0, ["categories", "id: int pk", "name: text"]);
    await run(sqlOf(scene(c, arrow(c.rect, c.rect))));
    await db.exec("INSERT INTO categories (id, name) VALUES (1, 'root')");
    await db.exec("INSERT INTO categories (id, name, parent_id) VALUES (2, 'child', 1)");
  });

  it("creates a table with a primary key of two columns", async () => {
    const users = box(0, 0, ["users", "id: uuid pk"]);
    const roles = box(0, 200, ["roles", "id: uuid pk"]);
    const link = box(400, 0, [
      "user_roles",
      "user_id: uuid pk fk users",
      "role_id: uuid pk fk roles",
    ]);
    const sql = sqlOf(
      scene(users, roles, link, arrow(link.rect, users.rect), arrow(link.rect, roles.rect)),
    );
    expect(await run(sql)).toEqual(["roles", "user_roles", "users"]);
  });

  it("creates a one to one table and keeps its defaults", async () => {
    const users = box(0, 0, ["users", "id: int pk"]);
    const profiles = box(400, 0, [
      "profiles",
      "user_id: int pk fk users",
      "bio: text null",
      "created_at: timestamptz default now()",
      "tags: text[] default '{}'",
      "status: varchar(20) default 'new'",
    ]);
    await run(sqlOf(scene(users, profiles, arrow(profiles.rect, users.rect))));
    await db.exec("INSERT INTO users (id) VALUES (1)");
    await db.exec("INSERT INTO profiles (user_id) VALUES (1)");
    const row = await db.query<{ status: string }>("SELECT status FROM profiles");
    expect(row.rows[0].status).toBe("new");
  });

  it("creates tables and columns whose names need quotes", async () => {
    const user = box(0, 0, ["user", "id: int pk", "Email: text", "select: text"]);
    const orders = box(400, 0, ["Order", "id: int pk"]);
    expect(await run(sqlOf(scene(user, orders, arrow(orders.rect, user.rect))))).toEqual([
      "Order",
      "user",
    ]);
  });

  it("accepts every type", async () => {
    const t = box(0, 0, [
      "everything",
      "a: uuid pk",
      "b: text",
      "c: varchar(10)",
      "d: char(2)",
      "e: int",
      "f: bigint",
      "g: smallint",
      "h: boolean",
      "i: timestamp",
      "j: timestamptz",
      "k: date",
      "l: time",
      "m: real",
      "n: float",
      "o: numeric(8,2)",
      "p: json",
      "q: jsonb",
      "r: bytea",
      "s: int[]",
    ]);
    expect(await run(sqlOf(scene(t)))).toEqual(["everything"]);
  });
});
