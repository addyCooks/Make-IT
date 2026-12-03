import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Runs the real migrations in an embedded Postgres (with a small stand-in for Supabase's auth parts, like rls.test.ts)
 * and checks the rules for a person who signed in through the connector. Their login is an ordinary Supabase login with
 * one extra claim, `client_id` (the app they allowed). The database must not let that app do more than the consent
 * page promised: it may see and make boards, but not delete them, invite people, change who is on a board, or touch the
 * person's profile or saved interviews. The website's own login (no client_id) must keep working exactly as before.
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
  -- Supabase's auth.jwt(): all the claims of the login, as json
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
  $$;
  alter default privileges in schema public grant all on tables to service_role;
`;

const read = (name: string) =>
  readFileSync(new URL(`./migrations/${name}`, import.meta.url), "utf8");
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(BOOTSTRAP);
  await db.exec(read("0001_boards.sql"));
  await db.exec(read("0002_interviews.sql"));
  await db.exec(read("0003_connector_limits.sql"));
  await db.exec("grant all on all tables in schema public to service_role;");
}, 60_000);
afterAll(async () => {
  await db.close();
});

const APP = "claude-connector";

async function newUser(name: string): Promise<string> {
  const result = await db.query<{ id: string }>(
    "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
    [`${name}-${Math.random()}@example.test`, JSON.stringify({ full_name: name })],
  );
  return result.rows[0].id;
}

/** Runs something as a signed-in person; `app` makes it a login that was given to an app (the connector). */
async function as<T>(userId: string | null, run: () => Promise<T>, app?: string): Promise<T> {
  await db.exec(`set role ${userId ? "authenticated" : "anon"}`);
  const claims = userId
    ? { sub: userId, role: "authenticated", ...(app ? { client_id: app } : {}) }
    : {};
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? ""]);
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify(claims)]);
  try {
    return await run();
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
    await db.query("select set_config('request.jwt.claims', '', false)");
  }
}

const rows = async <T = Record<string, unknown>>(
  userId: string,
  sql: string,
  params: unknown[] = [],
  app?: string,
) => (await as(userId, () => db.query<T>(sql, params), app)).rows;

/** The same, for the app (the connector's login). */
const asApp = <T = Record<string, unknown>>(userId: string, sql: string, params: unknown[] = []) =>
  rows<T>(userId, sql, params, APP);

async function refused(
  userId: string,
  sql: string,
  params: unknown[] = [],
  app?: string,
): Promise<string> {
  try {
    await as(userId, () => db.query(sql, params), app);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error(`Expected this to be refused: ${sql}`);
}

async function newBoard(owner: string, name = "Shop"): Promise<string> {
  const [board] = await rows<{ id: string }>(
    owner,
    "insert into boards (owner_id, name) values ($1, $2) returning id",
    [owner, name],
  );
  return board.id;
}

const INTERVIEW = `insert into interviews (topic, minutes, started_at, ended_at, overall, result)
  values ('Design Uber', 30, now(), now(), 5, '{}') returning id`;

describe("what the connector's login can do", () => {
  it("sees the person's boards, who is on them, and the other people's names", async () => {
    const ann = await newUser("Ann");
    const id = await newBoard(ann);
    expect((await asApp<{ id: string }>(ann, "select id from boards")).map((b) => b.id)).toEqual([
      id,
    ]);
    expect(await asApp(ann, "select role from board_members where board_id = $1", [id])).toEqual([
      { role: "owner" },
    ]);
    expect((await asApp(ann, "select id from profiles")).length).toBeGreaterThan(0);
  });

  it("makes a board of its own for the person", async () => {
    const ann = await newUser("Ann");
    const [made] = await asApp<{ id: string; owner_id: string }>(
      ann,
      "insert into boards (owner_id, name) values ($1, 'Plan') returning id, owner_id",
      [ann],
    );
    expect(made.owner_id).toBe(ann);
    expect(
      await asApp(ann, "select role from board_members where board_id = $1", [made.id]),
    ).toEqual([{ role: "owner" }]);
  });

  it("still only sees what the person may see: other people's boards stay hidden", async () => {
    const ann = await newUser("Ann");
    const bob = await newUser("Bob");
    await newBoard(bob, "Bob's secret");
    expect(await asApp(ann, "select id from boards")).toEqual([]);
  });

  it("can not delete a board, or rename one", async () => {
    const ann = await newUser("Ann");
    const id = await newBoard(ann, "Keep me");
    expect(await asApp(ann, "delete from boards where id = $1 returning id", [id])).toEqual([]);
    expect(
      await asApp(ann, "update boards set name = 'Gone' where id = $1 returning id", [id]),
    ).toEqual([]);
    expect(await rows(ann, "select name from boards where id = $1", [id])).toEqual([
      { name: "Keep me" },
    ]);
  });

  it("can not change who is on a board, or remove somebody", async () => {
    const ann = await newUser("Ann");
    const bob = await newUser("Bob");
    const id = await newBoard(ann);
    await db.query(
      "insert into board_members (board_id, user_id, role) values ($1, $2, 'editor')",
      [id, bob],
    );
    expect(
      await asApp(
        ann,
        "update board_members set role = 'viewer' where board_id = $1 and user_id = $2 returning user_id",
        [id, bob],
      ),
    ).toEqual([]);
    expect(
      await asApp(
        ann,
        "delete from board_members where board_id = $1 and user_id = $2 returning user_id",
        [id, bob],
      ),
    ).toEqual([]);
    expect(await rows(ann, "select role from board_members where user_id = $1", [bob])).toEqual([
      { role: "editor" },
    ]);
  });

  it("can not see, make or switch off invite links", async () => {
    const ann = await newUser("Ann");
    const id = await newBoard(ann);
    await rows(
      ann,
      "insert into board_invites (board_id, role, token_hash, expires_at) values ($1, 'viewer', 'hash-1', now() + interval '7 days')",
      [id],
    );
    expect(await asApp(ann, "select id from board_invites")).toEqual([]);
    expect(
      await refused(
        ann,
        "insert into board_invites (board_id, role, token_hash, expires_at) values ($1, 'editor', 'hash-2', now() + interval '7 days')",
        [id],
        APP,
      ),
    ).toMatch(/row-level security/i);
    expect(await asApp(ann, "update board_invites set revoked = true returning id")).toEqual([]);
    expect(await rows(ann, "select revoked from board_invites")).toEqual([{ revoked: false }]);
  });

  it("can not change the person's profile", async () => {
    const ann = await newUser("Ann");
    expect(
      await asApp(ann, "update profiles set display_name = 'Hacked' where id = $1 returning id", [
        ann,
      ]),
    ).toEqual([]);
    expect(await rows(ann, "select display_name from profiles where id = $1", [ann])).toEqual([
      { display_name: "Ann" },
    ]);
  });

  it("can not read, save or delete the person's practice interviews", async () => {
    const ann = await newUser("Ann");
    const [saved] = await rows<{ id: string }>(ann, INTERVIEW);
    expect(await asApp(ann, "select id from interviews")).toEqual([]);
    expect(await refused(ann, INTERVIEW, [], APP)).toMatch(/row-level security/i);
    expect(
      await asApp(ann, "delete from interviews where id = $1 returning id", [saved.id]),
    ).toEqual([]);
    expect((await rows(ann, "select id from interviews")).length).toBe(1);
  });
});

describe("what the website's own login can still do", () => {
  it("manages boards, people, invites, the profile and interviews exactly as before", async () => {
    const ann = await newUser("Ann");
    const bob = await newUser("Bob");
    const id = await newBoard(ann, "Mine");
    await rows(ann, "update boards set name = 'Renamed' where id = $1", [id]);
    await db.query(
      "insert into board_members (board_id, user_id, role) values ($1, $2, 'editor')",
      [id, bob],
    );
    expect(
      await rows(
        ann,
        "update board_members set role = 'viewer' where board_id = $1 and user_id = $2 returning role",
        [id, bob],
      ),
    ).toEqual([{ role: "viewer" }]);
    await rows(
      ann,
      "insert into board_invites (board_id, role, token_hash, expires_at) values ($1, 'viewer', 'hash-9', now() + interval '7 days')",
      [id],
    );
    expect((await rows(ann, "select id from board_invites")).length).toBe(1);
    await rows(ann, "update profiles set display_name = 'Ann B' where id = $1", [ann]);
    const [interview] = await rows<{ id: string }>(ann, INTERVIEW);
    expect((await rows(ann, "select id from interviews")).length).toBe(1);
    await rows(ann, "delete from interviews where id = $1", [interview.id]);
    expect(
      await rows(
        ann,
        "delete from board_members where board_id = $1 and user_id = $2 returning user_id",
        [id, bob],
      ),
    ).toHaveLength(1);
    expect(await rows(ann, "delete from boards where id = $1 returning id", [id])).toHaveLength(1);
  });

  it("is told apart by the claim, not by who the person is: the same person is restricted only as the app", async () => {
    const ann = await newUser("Ann");
    const id = await newBoard(ann);
    expect(await asApp(ann, "delete from boards where id = $1 returning id", [id])).toEqual([]);
    expect(await rows(ann, "delete from boards where id = $1 returning id", [id])).toHaveLength(1);
  });

  it("is not slowed or changed for the server's own access (the service role)", async () => {
    const ann = await newUser("Ann");
    const id = await newBoard(ann);
    expect(
      (await db.query("delete from boards where id = $1 returning id", [id])).rows,
    ).toHaveLength(1);
  });
});
