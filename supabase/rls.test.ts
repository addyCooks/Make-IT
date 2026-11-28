import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * These tests run the real migration (supabase/migrations) in an embedded Postgres, with a small
 * stand-in for the parts of Supabase it relies on (the auth schema, the roles and auth.uid()).
 * They check the row level security rules: who can see, change and delete what.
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
  -- Supabase reads the signed-in person from the request's token claims
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  alter default privileges in schema public grant all on tables to service_role;
`;

let db: PGlite;
const migration = readFileSync(new URL("./migrations/0001_boards.sql", import.meta.url), "utf8");

beforeAll(async () => {
  db = new PGlite();
  await db.exec(BOOTSTRAP);
  await db.exec(migration);
  await db.exec("grant all on all tables in schema public to service_role;");
}, 60_000);

afterAll(async () => {
  await db.close();
});

/** Makes a person (like signing up) and gives back their id. */
async function newUser(name: string): Promise<string> {
  const result = await db.query<{ id: string }>(
    "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
    [`${name}-${Math.random()}@example.test`, JSON.stringify({ full_name: name })],
  );
  return result.rows[0].id;
}

/** Runs something as a signed-in person (their row level security applies), or as nobody. */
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

/** Runs something that should be refused; gives back the message. */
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

async function newBoard(owner: string, name = "My board"): Promise<string> {
  const [board] = await rows<{ id: string }>(
    owner,
    "insert into boards (owner_id, name) values ($1, $2) returning id",
    [owner, name],
  );
  return board.id;
}

/** Puts somebody on a board with a role, the way the server-side invite code does. */
async function addMember(board: string, user: string, role: "editor" | "viewer") {
  await db.query("insert into board_members (board_id, user_id, role) values ($1, $2, $3)", [
    board,
    user,
    role,
  ]);
}

async function newInvite(
  owner: string,
  board: string,
  role: "editor" | "viewer",
  token: string,
  extra: { max_uses?: number; expires?: string } = {},
) {
  await as(owner, () =>
    db.query(
      `insert into board_invites (board_id, role, token_hash, max_uses, expires_at)
       values ($1, $2, encode(sha256(convert_to($3, 'utf8')), 'hex'), $4, coalesce($5::timestamptz, now() + interval '7 days'))`,
      [board, role, token, extra.max_uses ?? null, extra.expires ?? null],
    ),
  );
}

const roleOf = async (board: string, user: string) =>
  (
    await db.query<{ role: string }>(
      "select role from board_members where board_id = $1 and user_id = $2",
      [board, user],
    )
  ).rows[0]?.role;

describe("signing up", () => {
  it("makes a profile from the name the login provider gave", async () => {
    const id = await newUser("Ada Lovelace");
    const [profile] = await rows<{ display_name: string }>(
      id,
      "select display_name from profiles where id = $1",
      [id],
    );
    expect(profile.display_name).toBe("Ada Lovelace");
  });
});

describe("boards", () => {
  it("makes the creator the owner and lets only members see the board", async () => {
    const ada = await newUser("Ada");
    const grace = await newUser("Grace");
    const board = await newBoard(ada);
    expect(await roleOf(board, ada)).toBe("owner");
    expect(await rows(ada, "select id from boards where id = $1", [board])).toHaveLength(1);
    expect(await rows(grace, "select id from boards where id = $1", [board])).toHaveLength(0);
    await refused(null, "select id from boards"); // not even an empty list
  });

  it("refuses to make a board that belongs to somebody else", async () => {
    const ada = await newUser("Ada");
    const grace = await newUser("Grace");
    await refused(ada, "insert into boards (owner_id) values ($1)", [grace]);
  });

  it("starts with a name, and a name must not be empty or enormous", async () => {
    const ada = await newUser("Ada");
    const [board] = await rows<{ name: string }>(
      ada,
      "insert into boards (owner_id) values ($1) returning name",
      [ada],
    );
    expect(board.name).toBe("Untitled board");
    await refused(ada, "insert into boards (owner_id, name) values ($1, '')", [ada]);
    await refused(ada, "insert into boards (owner_id, name) values ($1, $2)", [
      ada,
      "x".repeat(101),
    ]);
  });

  it("keeps the saved drawing away from browsers: only the server can read or write it", async () => {
    const ada = await newUser("Ada");
    const board = await newBoard(ada);
    await refused(ada, "select state from boards where id = $1", [board]);
    await refused(ada, "update boards set state = 'x' where id = $1", [board]);
    await refused(ada, "insert into boards (owner_id, state) values ($1, 'x')", [ada]);
    await refused(ada, "update boards set updated_at = now() where id = $1", [board]);
    // the list and the dashboard use these
    const [seen] = await rows(
      ada,
      "select id, owner_id, name, thumbnail, created_at, updated_at from boards where id = $1",
      [board],
    );
    expect(seen).toBeTruthy();
    // the sync server (service role) can
    await db.query("update boards set state = 'AAAA', updated_at = now() where id = $1", [board]);
    const server = await db.query<{ state: string }>("select state from boards where id = $1", [
      board,
    ]);
    expect(server.rows[0].state).toBe("AAAA");
  });

  describe("renaming and deleting", () => {
    it("lets only the owner rename", async () => {
      const [ada, grace, alan] = [
        await newUser("Ada"),
        await newUser("Grace"),
        await newUser("Alan"),
      ];
      const board = await newBoard(ada);
      await addMember(board, grace, "editor");
      await addMember(board, alan, "viewer");
      const rename = (user: string) =>
        rows(user, "update boards set name = 'New name' where id = $1 returning id", [board]);
      expect(await rename(grace)).toHaveLength(0);
      expect(await rename(alan)).toHaveLength(0);
      expect(await rename(ada)).toHaveLength(1);
    });

    it("never lets anybody change who the owner is", async () => {
      const [ada, grace] = [await newUser("Ada"), await newUser("Grace")];
      const board = await newBoard(ada);
      await addMember(board, grace, "editor");
      await refused(ada, "update boards set owner_id = $2 where id = $1", [board, grace]);
    });

    it("lets only the owner delete, and takes members and invites with it", async () => {
      const [ada, grace, alan] = [
        await newUser("Ada"),
        await newUser("Grace"),
        await newUser("Alan"),
      ];
      const board = await newBoard(ada);
      await addMember(board, grace, "editor");
      await newInvite(ada, board, "viewer", "token-for-delete-test");
      expect(
        await rows(grace, "delete from boards where id = $1 returning id", [board]),
      ).toHaveLength(0);
      expect(
        await rows(alan, "delete from boards where id = $1 returning id", [board]),
      ).toHaveLength(0);
      expect(
        await rows(ada, "delete from boards where id = $1 returning id", [board]),
      ).toHaveLength(1);
      expect(
        (await db.query("select 1 from board_members where board_id = $1", [board])).rows,
      ).toHaveLength(0);
      expect(
        (await db.query("select 1 from board_invites where board_id = $1", [board])).rows,
      ).toHaveLength(0);
    });
  });

  describe("thumbnails", () => {
    it("can be set by an owner or an editor, not by a viewer or a stranger", async () => {
      const [ada, grace, alan, eve] = [
        await newUser("A"),
        await newUser("G"),
        await newUser("Al"),
        await newUser("E"),
      ];
      const board = await newBoard(ada);
      await addMember(board, grace, "editor");
      await addMember(board, alan, "viewer");
      await rows(ada, "select set_board_thumbnail($1, 'data:image/png;base64,AAA')", [board]);
      await rows(grace, "select set_board_thumbnail($1, 'data:image/png;base64,BBB')", [board]);
      await refused(alan, "select set_board_thumbnail($1, 'data:image/png;base64,CCC')", [board]);
      await refused(eve, "select set_board_thumbnail($1, 'data:image/png;base64,DDD')", [board]);
      await refused(null, "select set_board_thumbnail($1, 'data:image/png;base64,EEE')", [board]);
      const [seen] = await rows<{ thumbnail: string }>(
        alan,
        "select thumbnail from boards where id = $1",
        [board],
      );
      expect(seen.thumbnail).toBe("data:image/png;base64,BBB");
    });

    it("can not be a huge file", async () => {
      const ada = await newUser("A");
      const board = await newBoard(ada);
      await refused(ada, "select set_board_thumbnail($1, $2)", [board, "x".repeat(200_001)]);
    });

    it("can not be changed directly with an update", async () => {
      const ada = await newUser("A");
      const board = await newBoard(ada);
      await refused(ada, "update boards set thumbnail = 'x' where id = $1", [board]);
    });
  });
});

describe("members", () => {
  async function team() {
    const [ada, grace, alan, eve] = [
      await newUser("Ada"),
      await newUser("Grace"),
      await newUser("Alan"),
      await newUser("Eve"),
    ];
    const board = await newBoard(ada);
    await addMember(board, grace, "editor");
    await addMember(board, alan, "viewer");
    return { ada, grace, alan, eve, board };
  }

  it("shows the members to each other and to nobody else", async () => {
    const { ada, grace, alan, eve, board } = await team();
    for (const member of [ada, grace, alan]) {
      expect(
        await rows(member, "select user_id from board_members where board_id = $1", [board]),
      ).toHaveLength(3);
    }
    expect(
      await rows(eve, "select user_id from board_members where board_id = $1", [board]),
    ).toHaveLength(0);
    await refused(null, "select user_id from board_members");
  });

  it("can not be added directly: only an invite adds somebody", async () => {
    const { ada, eve, board } = await team();
    await refused(
      ada,
      "insert into board_members (board_id, user_id, role) values ($1, $2, 'editor')",
      [board, eve],
    );
    await refused(
      eve,
      "insert into board_members (board_id, user_id, role) values ($1, $2, 'owner')",
      [board, eve],
    );
  });

  it("lets the owner switch somebody between editor and viewer", async () => {
    const { ada, grace, board } = await team();
    await rows(
      ada,
      "update board_members set role = 'viewer' where board_id = $1 and user_id = $2",
      [board, grace],
    );
    expect(await roleOf(board, grace)).toBe("viewer");
    await rows(
      ada,
      "update board_members set role = 'editor' where board_id = $1 and user_id = $2",
      [board, grace],
    );
    expect(await roleOf(board, grace)).toBe("editor");
  });

  it("never lets anybody be made an owner, or the owner be changed", async () => {
    const { ada, grace, board } = await team();
    await refused(
      ada,
      "update board_members set role = 'owner' where board_id = $1 and user_id = $2",
      [board, grace],
    );
    expect(
      await rows(
        ada,
        "update board_members set role = 'viewer' where board_id = $1 and user_id = $2 returning user_id",
        [board, ada],
      ),
    ).toHaveLength(0);
    expect(await roleOf(board, ada)).toBe("owner");
  });

  it("does not let editors, viewers or strangers change roles", async () => {
    const { grace, alan, eve, board } = await team();
    for (const user of [grace, alan, eve]) {
      expect(
        await rows(
          user,
          "update board_members set role = 'editor' where board_id = $1 and user_id = $2 returning user_id",
          [board, alan],
        ),
      ).toHaveLength(0);
    }
    expect(await roleOf(board, alan)).toBe("viewer");
  });

  it("lets the owner remove people, and lets people leave, but the owner can not leave", async () => {
    const { ada, grace, alan, eve, board } = await team();
    expect(
      await rows(
        eve,
        "delete from board_members where board_id = $1 and user_id = $2 returning user_id",
        [board, alan],
      ),
    ).toHaveLength(0);
    expect(
      await rows(
        grace,
        "delete from board_members where board_id = $1 and user_id = $2 returning user_id",
        [board, alan],
      ),
    ).toHaveLength(0);
    expect(
      await rows(
        ada,
        "delete from board_members where board_id = $1 and user_id = $2 returning user_id",
        [board, alan],
      ),
    ).toHaveLength(1);
    expect(
      await rows(
        grace,
        "delete from board_members where board_id = $1 and user_id = $2 returning user_id",
        [board, grace],
      ),
    ).toHaveLength(1);
    expect(
      await rows(
        ada,
        "delete from board_members where board_id = $1 and user_id = $2 returning user_id",
        [board, ada],
      ),
    ).toHaveLength(0);
    expect(await roleOf(board, ada)).toBe("owner");
  });

  it("does not let a person see a board after they were removed", async () => {
    const { ada, alan, board } = await team();
    await rows(ada, "delete from board_members where board_id = $1 and user_id = $2", [
      board,
      alan,
    ]);
    expect(await rows(alan, "select id from boards where id = $1", [board])).toHaveLength(0);
  });
});

describe("profiles", () => {
  it("are visible to yourself and the people you share a board with, not to strangers", async () => {
    const [ada, grace, eve] = [await newUser("Ada"), await newUser("Grace"), await newUser("Eve")];
    const board = await newBoard(ada);
    await addMember(board, grace, "editor");
    const names = async (viewer: string) =>
      (await rows<{ display_name: string }>(viewer, "select display_name from profiles")).map(
        (p) => p.display_name,
      );
    expect(await names(grace)).toEqual(expect.arrayContaining(["Ada", "Grace"]));
    expect(await names(grace)).not.toContain("Eve");
    expect(await names(eve)).toEqual(["Eve"]);
  });

  it("can be changed only by their owner", async () => {
    const [ada, grace] = [await newUser("Ada"), await newUser("Grace")];
    expect(
      await rows(grace, "update profiles set display_name = 'Hacked' where id = $1 returning id", [
        ada,
      ]),
    ).toHaveLength(0);
    expect(
      await rows(ada, "update profiles set display_name = 'Ada L' where id = $1 returning id", [
        ada,
      ]),
    ).toHaveLength(1);
  });
});

describe("invites", () => {
  it("can be made and seen by the owner only", async () => {
    const [ada, grace, alan, eve] = [
      await newUser("A"),
      await newUser("G"),
      await newUser("Al"),
      await newUser("E"),
    ];
    const board = await newBoard(ada);
    await addMember(board, grace, "editor");
    await addMember(board, alan, "viewer");
    await newInvite(ada, board, "editor", "visible-to-owner-only");
    for (const user of [grace, alan, eve]) {
      await refused(
        user,
        "insert into board_invites (board_id, role, token_hash) values ($1, 'editor', 'abc')",
        [board],
      );
      expect(await rows(user, "select id from board_invites")).toHaveLength(0);
    }
    expect(
      await rows(ada, "select id from board_invites where board_id = $1", [board]),
    ).toHaveLength(1);
  });

  it("can not give the owner role", async () => {
    const ada = await newUser("A");
    const board = await newBoard(ada);
    await refused(
      ada,
      "insert into board_invites (board_id, role, token_hash) values ($1, 'owner', 'abc')",
      [board],
    );
  });

  it("only store a fingerprint of the secret, never the secret", async () => {
    const ada = await newUser("A");
    const board = await newBoard(ada);
    await newInvite(ada, board, "viewer", "the-secret-token-value");
    const [invite] = await rows<{ token_hash: string }>(
      ada,
      "select token_hash from board_invites where board_id = $1",
      [board],
    );
    expect(invite.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(invite.token_hash).not.toContain("secret");
  });

  it("can be switched off by the owner (revoked)", async () => {
    const ada = await newUser("A");
    const board = await newBoard(ada);
    await newInvite(ada, board, "viewer", "revoke-me-please");
    await rows(ada, "update board_invites set revoked = true where board_id = $1", [board]);
    const guest = await newUser("Guest");
    await refused(guest, "select * from accept_invite('revoke-me-please')");
  });

  it("can not be edited in other ways (the role, the uses)", async () => {
    const ada = await newUser("A");
    const board = await newBoard(ada);
    await newInvite(ada, board, "viewer", "no-edits-allowed");
    await refused(ada, "update board_invites set role = 'editor' where board_id = $1", [board]);
    await refused(ada, "update board_invites set uses = 0 where board_id = $1", [board]);
  });
});

describe("accept_invite", () => {
  it("makes the person a member with the role of the invite", async () => {
    const ada = await newUser("A");
    const guest = await newUser("Guest");
    const board = await newBoard(ada);
    await newInvite(ada, board, "viewer", "viewer-token-123");
    const [joined] = await rows<{ board_id: string; role: string }>(
      guest,
      "select * from accept_invite('viewer-token-123')",
    );
    expect(joined).toEqual({ board_id: board, role: "viewer" });
    expect(await roleOf(board, guest)).toBe("viewer");
    expect(await rows(guest, "select id from boards where id = $1", [board])).toHaveLength(1);
  });

  it("needs somebody who is signed in", async () => {
    const ada = await newUser("A");
    const board = await newBoard(ada);
    await newInvite(ada, board, "editor", "needs-login-token");
    await refused(null, "select * from accept_invite('needs-login-token')");
  });

  it("refuses a token that does not exist, is empty, or has the wrong letters", async () => {
    const guest = await newUser("Guest");
    for (const token of ["nope-nope-nope", "", "NEEDS-LOGIN-TOKEN"]) {
      await refused(guest, "select * from accept_invite($1)", [token]);
    }
  });

  it("refuses an invite that has expired", async () => {
    const ada = await newUser("A");
    const guest = await newUser("Guest");
    const board = await newBoard(ada);
    await newInvite(ada, board, "editor", "expired-token-1", { expires: "2000-01-01T00:00:00Z" });
    await refused(guest, "select * from accept_invite('expired-token-1')");
  });

  it("stops when the invite has been used as often as allowed", async () => {
    const ada = await newUser("A");
    const board = await newBoard(ada);
    await newInvite(ada, board, "viewer", "one-use-token", { max_uses: 1 });
    const [first, second] = [await newUser("First"), await newUser("Second")];
    await rows(first, "select * from accept_invite('one-use-token')");
    await refused(second, "select * from accept_invite('one-use-token')");
    expect(await roleOf(board, second)).toBeUndefined();
  });

  it("does not use up the invite again when somebody who is already in opens it", async () => {
    const ada = await newUser("A");
    const board = await newBoard(ada);
    await newInvite(ada, board, "viewer", "reopened-token", { max_uses: 1 });
    const guest = await newUser("Guest");
    await rows(guest, "select * from accept_invite('reopened-token')");
    await rows(guest, "select * from accept_invite('reopened-token')");
    const [invite] = await rows<{ uses: number }>(
      ada,
      "select uses from board_invites where board_id = $1",
      [board],
    );
    expect(invite.uses).toBe(1);
  });

  it("raises a viewer to editor but never lowers anybody, and never touches the owner", async () => {
    const ada = await newUser("A");
    const board = await newBoard(ada);
    await newInvite(ada, board, "editor", "editor-link-token");
    await newInvite(ada, board, "viewer", "viewer-link-token");
    const guest = await newUser("Guest");
    await rows(guest, "select * from accept_invite('viewer-link-token')");
    expect(await roleOf(board, guest)).toBe("viewer");
    await rows(guest, "select * from accept_invite('editor-link-token')");
    expect(await roleOf(board, guest)).toBe("editor");
    await rows(guest, "select * from accept_invite('viewer-link-token')");
    expect(await roleOf(board, guest)).toBe("editor"); // not lowered
    const [own] = await rows<{ role: string }>(
      ada,
      "select * from accept_invite('viewer-link-token')",
    );
    expect(own.role).toBe("owner");
    expect(await roleOf(board, ada)).toBe("owner");
  });

  it("can be used by several people", async () => {
    const ada = await newUser("A");
    const board = await newBoard(ada);
    await newInvite(ada, board, "viewer", "team-link-token");
    for (const name of ["One", "Two", "Three"]) {
      const user = await newUser(name);
      await rows(user, "select * from accept_invite('team-link-token')");
      expect(await roleOf(board, user)).toBe("viewer");
    }
    const [invite] = await rows<{ uses: number }>(
      ada,
      "select uses from board_invites where board_id = $1",
      [board],
    );
    expect(invite.uses).toBe(3);
  });
});

describe("somebody who is not signed in", () => {
  it("can do nothing at all", async () => {
    const ada = await newUser("A");
    const board = await newBoard(ada);
    for (const sql of [
      "select id from boards",
      "select user_id from board_members",
      "select id from board_invites",
      "select id from profiles",
    ]) {
      await refused(null, sql);
    }
    await refused(null, "insert into boards (owner_id) values ($1)", [ada]);
    await refused(null, "delete from boards where id = $1", [board]);
  });
});
