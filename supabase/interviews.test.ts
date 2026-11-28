import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Runs the real migrations in an embedded Postgres (with a small stand-in for Supabase's auth parts, like
 * rls.test.ts) and checks the rules for saved practice interviews: only their owner can see, add or delete them,
 * nobody can edit one, and the numbers and sizes are kept within limits.
 */

const BOOTSTRAP = `
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb not null default '{}'::jsonb
  );
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  grant usage on schema auth to anon, authenticated, service_role;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  alter default privileges in schema public grant all on tables to service_role;
`;

let db: PGlite;
const read = (name: string) =>
  readFileSync(new URL(`./migrations/${name}`, import.meta.url), "utf8");

beforeAll(async () => {
  db = new PGlite();
  await db.exec(BOOTSTRAP);
  await db.exec(read("0001_boards.sql"));
  await db.exec(read("0002_interviews.sql"));
  await db.exec("grant all on all tables in schema public to service_role;");
}, 60_000);

afterAll(async () => {
  await db.close();
});

async function newUser(name: string): Promise<string> {
  const result = await db.query<{ id: string }>(
    "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
    [`${name}-${Math.random()}@example.test`, JSON.stringify({ full_name: name })],
  );
  return result.rows[0].id;
}

async function as<T>(userId: string | null, run: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${userId ? "authenticated" : "anon"}`);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? ""]);
  try {
    return await run();
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}

async function refused(
  userId: string | null,
  sql: string,
  params: unknown[] = [],
): Promise<string> {
  try {
    await as(userId, () => db.query(sql, params));
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error(`Expected this to be refused: ${sql}`);
}

const rows = async <T = Record<string, unknown>>(
  userId: string | null,
  sql: string,
  params: unknown[] = [],
) => (await as(userId, () => db.query<T>(sql, params))).rows;

const RESULT = {
  scores: { scalability: 6, reliability: 5, dataDesign: 7, communication: 8 },
  strengths: ["a", "b", "c"],
  improvements: ["x", "y", "z"],
  summary: "Fine.",
};

const INSERT = `insert into interviews (user_id, topic, minutes, started_at, ended_at, overall, result, chat, board_text, scene)
  values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`;

function values(owner: string, over: Partial<Record<string, unknown>> = {}) {
  const row = {
    user_id: owner,
    topic: "Design WhatsApp",
    minutes: 45,
    started_at: "2026-11-28T10:00:00Z",
    ended_at: "2026-11-28T10:40:00Z",
    overall: 6.5,
    result: RESULT,
    chat: [{ role: "interviewer", text: "Why?" }],
    board_text: "Board summary: 1 component.",
    scene: '{"type":"rea"}',
    ...over,
  };
  return [
    row.user_id,
    row.topic,
    row.minutes,
    row.started_at,
    row.ended_at,
    row.overall,
    JSON.stringify(row.result),
    JSON.stringify(row.chat),
    row.board_text,
    row.scene,
  ];
}

async function save(owner: string, over: Partial<Record<string, unknown>> = {}): Promise<string> {
  const [row] = await rows<{ id: string }>(owner, INSERT, values(owner, over));
  return row.id;
}

describe("saved interviews: who can do what", () => {
  it("a signed-in person saves an interview and reads all of it back", async () => {
    const me = await newUser("me");
    const id = await save(me);
    const [row] = await rows<Record<string, unknown>>(
      me,
      "select * from interviews where id = $1",
      [id],
    );
    expect(row).toMatchObject({
      user_id: me,
      topic: "Design WhatsApp",
      minutes: 45,
      overall: "6.5",
      board_text: "Board summary: 1 component.",
      scene: '{"type":"rea"}',
    });
    expect(row.result).toEqual(RESULT);
    expect(row.chat).toEqual([{ role: "interviewer", text: "Why?" }]);
    expect(row.created_at).toBeTruthy();
  });

  it("fills in who it belongs to when that is left out", async () => {
    const me = await newUser("me");
    const [row] = await rows<{ user_id: string }>(
      me,
      `insert into interviews (topic, minutes, started_at, ended_at, overall, result)
       values ('Design Uber', 30, now(), now(), 5, '{}') returning user_id`,
    );
    expect(row.user_id).toBe(me);
  });

  it("nobody can save an interview for somebody else", async () => {
    const me = await newUser("me");
    const other = await newUser("other");
    expect(await refused(me, INSERT, values(other))).toMatch(/row-level security/i);
  });

  it("other people can not see it, and a person not signed in can not either", async () => {
    const me = await newUser("me");
    const other = await newUser("other");
    const id = await save(me);
    expect(await rows(other, "select id from interviews where id = $1", [id])).toEqual([]);
    expect(await rows(other, "select id from interviews")).toEqual([]);
    expect(await refused(null, "select id from interviews")).toMatch(/permission denied/i);
    expect(await refused(null, INSERT, values(me))).toMatch(/permission denied/i);
  });

  it("only the owner can delete it, and a delete by someone else changes nothing", async () => {
    const me = await newUser("me");
    const other = await newUser("other");
    const id = await save(me);
    expect(await rows(other, "delete from interviews where id = $1 returning id", [id])).toEqual(
      [],
    );
    expect(await rows(me, "select id from interviews where id = $1", [id])).toHaveLength(1);
    expect(await rows(me, "delete from interviews where id = $1 returning id", [id])).toHaveLength(
      1,
    );
    expect(await rows(me, "select id from interviews where id = $1", [id])).toEqual([]);
  });

  it("nobody can edit a saved interview, not even their own", async () => {
    const me = await newUser("me");
    const id = await save(me);
    expect(
      await refused(me, "update interviews set topic = 'Changed' where id = $1", [id]),
    ).toMatch(/permission denied/i);
    expect(await refused(me, "update interviews set overall = 10 where id = $1", [id])).toMatch(
      /permission denied/i,
    );
  });

  it("lists a person's own interviews, newest first", async () => {
    const me = await newUser("me");
    await save(me, { topic: "Design first" });
    await new Promise((resolve) => setTimeout(resolve, 5));
    await save(me, { topic: "Design second" });
    const list = await rows<{ topic: string }>(
      me,
      "select topic from interviews order by created_at desc",
    );
    expect(list.map((r) => r.topic)).toEqual(["Design second", "Design first"]);
  });

  it("goes away with the account", async () => {
    const gone = await newUser("gone");
    await save(gone);
    await db.query("delete from auth.users where id = $1", [gone]);
    const left = await db.query("select id from interviews where user_id = $1", [gone]);
    expect(left.rows).toEqual([]);
  });
});

describe("saved interviews: what is kept within limits", () => {
  it.each([
    ["a topic that is too short", { topic: "ab" }],
    ["a topic that is too long", { topic: "x".repeat(121) }],
    ["no minutes at all", { minutes: 0 }],
    ["more than three hours", { minutes: 181 }],
    ["an overall score below 0", { overall: -1 }],
    ["an overall score above 10", { overall: 10.5 }],
    ["an end before the start", { ended_at: "2026-11-28T09:00:00Z" }],
    ["a result that is not an object", { result: [1, 2] }],
    ["a chat that is not a list", { chat: { a: 1 } }],
    ["a board description over 20,000 characters", { board_text: "x".repeat(20_001) }],
    ["a board over 1,000,000 characters", { scene: "x".repeat(1_000_001) }],
  ])("refuses %s", async (_name, over) => {
    const me = await newUser("me");
    expect(await refused(me, INSERT, values(me, over))).toMatch(
      /check constraint|violates|out of range/i,
    );
  });

  it("takes an interview with no copy of the board", async () => {
    const me = await newUser("me");
    const id = await save(me, { scene: null });
    const [row] = await rows<{ scene: string | null }>(
      me,
      "select scene from interviews where id = $1",
      [id],
    );
    expect(row.scene).toBeNull();
  });
});
