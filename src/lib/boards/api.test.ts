import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { BoardsError, cleanBoardName, createBoardsApi, friendlyMessage } from "./api";
import { hashInviteToken } from "./invites";

interface Query {
  table?: string;
  rpc?: string;
  args?: Record<string, unknown>;
  op: "select" | "insert" | "update" | "delete" | "rpc";
  columns?: string;
  values?: Record<string, unknown>;
  filters: Array<{ column: string; value: unknown }>;
  order?: { column: string; ascending: boolean };
}
type Answer = { data?: unknown; error?: { message: string; code?: string } | null };

/** A pretend Supabase: it records what was asked, and answers with what the test says. */
function fakeSupabase(answer: (query: Query) => Answer) {
  const queries: Query[] = [];
  const run = (query: Query) => {
    queries.push(query);
    const result = answer(query);
    return Promise.resolve({ data: result.data ?? null, error: result.error ?? null });
  };
  const builder = (table: string) => {
    const query: Query = { table, op: "select", filters: [] };
    const chain = {
      select(columns?: string) {
        if (query.op === "select" || columns) query.columns = columns ?? query.columns;
        return chain;
      },
      insert(values: Record<string, unknown>) {
        query.op = "insert";
        query.values = values;
        return chain;
      },
      update(values: Record<string, unknown>) {
        query.op = "update";
        query.values = values;
        return chain;
      },
      delete() {
        query.op = "delete";
        return chain;
      },
      eq(column: string, value: unknown) {
        query.filters.push({ column, value });
        return chain;
      },
      order(column: string, options?: { ascending?: boolean }) {
        query.order = { column, ascending: options?.ascending ?? true };
        return chain;
      },
      single: () => run(query),
      maybeSingle: () => run(query),
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
        run(query).then(resolve, reject),
    };
    return chain;
  };
  const client = {
    from: builder,
    rpc: (name: string, args: Record<string, unknown>) =>
      run({ op: "rpc", rpc: name, args, filters: [] }),
  };
  return { client: client as unknown as SupabaseClient, queries };
}

const ME = "me-0000";
const api = (answer: (query: Query) => Answer, user: string | null = ME) => {
  const fake = fakeSupabase(answer);
  return { api: createBoardsApi(fake.client, () => user), queries: fake.queries };
};

const boardRow = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  owner_id: ME,
  name: `Board ${id}`,
  thumbnail: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-02T00:00:00Z",
  ...extra,
});

describe("cleanBoardName", () => {
  it("trims and squeezes spaces", () => {
    expect(cleanBoardName("  My   board ")).toBe("My board");
  });
  it("is null for nothing, or for more than 100 letters", () => {
    expect(cleanBoardName("   ")).toBeNull();
    expect(cleanBoardName("x".repeat(101))).toBeNull();
    expect(cleanBoardName("x".repeat(100))).toBe("x".repeat(100));
    expect(cleanBoardName(42 as unknown as string)).toBeNull();
  });
});

describe("listBoards", () => {
  it("lists the boards, newest change first, each with my role", async () => {
    const { api: boards, queries } = api((query) => {
      if (query.table === "boards")
        return { data: [boardRow("a"), boardRow("b", { owner_id: "other" })] };
      return {
        data: [
          { board_id: "a", role: "owner" },
          { board_id: "b", role: "viewer" },
        ],
      };
    });
    const list = await boards.listBoards();
    expect(list.map((b) => [b.id, b.role])).toEqual([
      ["a", "owner"],
      ["b", "viewer"],
    ]);
    expect(list[0]).toMatchObject({
      name: "Board a",
      updatedAt: "2026-01-02T00:00:00Z",
      thumbnail: null,
    });
    const boardQuery = queries.find((q) => q.table === "boards")!;
    expect(boardQuery.order).toEqual({ column: "updated_at", ascending: false });
    expect(boardQuery.columns).not.toContain("state"); // the saved drawing is not for browsers
    const memberQuery = queries.find((q) => q.table === "board_members")!;
    expect(memberQuery.filters).toEqual([{ column: "user_id", value: ME }]);
  });

  it("leaves out a board that has no role I understand", async () => {
    const { api: boards } = api((query) =>
      query.table === "boards"
        ? { data: [boardRow("a"), boardRow("b")] }
        : {
            data: [
              { board_id: "a", role: "owner" },
              { board_id: "b", role: "wizard" },
            ],
          },
    );
    expect((await boards.listBoards()).map((b) => b.id)).toEqual(["a"]);
  });

  it("is empty when there are no boards", async () => {
    const { api: boards } = api(() => ({ data: [] }));
    expect(await boards.listBoards()).toEqual([]);
  });

  it("needs somebody who is signed in", async () => {
    const { api: boards, queries } = api(() => ({ data: [] }), null);
    await expect(boards.listBoards()).rejects.toMatchObject({ code: "not_signed_in" });
    expect(queries).toHaveLength(0);
  });
});

describe("createBoard", () => {
  it("makes a board for me with a cleaned name and says I own it", async () => {
    const { api: boards, queries } = api(() => ({ data: boardRow("new", { name: "Plan" }) }));
    const created = await boards.createBoard("  Plan ");
    expect(created).toMatchObject({ id: "new", name: "Plan", role: "owner" });
    expect(queries[0]).toMatchObject({
      table: "boards",
      op: "insert",
      values: { owner_id: ME, name: "Plan" },
    });
  });

  it("starts with the usual name when none is given", async () => {
    const { api: boards, queries } = api(() => ({ data: boardRow("new") }));
    await boards.createBoard();
    expect(queries[0].values?.name).toBe("Untitled board");
  });

  it("refuses a name that is empty or too long, without asking the database", async () => {
    const { api: boards, queries } = api(() => ({ data: boardRow("x") }));
    await expect(boards.createBoard("   ")).rejects.toMatchObject({ code: "invalid_name" });
    await expect(boards.createBoard("x".repeat(101))).rejects.toMatchObject({
      code: "invalid_name",
    });
    expect(queries).toHaveLength(0);
  });
});

describe("renameBoard", () => {
  it("renames a board by its id", async () => {
    const { api: boards, queries } = api(() => ({ data: [{ id: "a" }] }));
    await boards.renameBoard("a", " New name ");
    expect(queries[0]).toMatchObject({
      table: "boards",
      op: "update",
      values: { name: "New name" },
      filters: [{ column: "id", value: "a" }],
    });
  });

  it("says it is not allowed when nothing was changed (the database rules said no)", async () => {
    const { api: boards } = api(() => ({ data: [] }));
    await expect(boards.renameBoard("a", "Mine")).rejects.toMatchObject({ code: "not_allowed" });
  });

  it("refuses a bad name without asking", async () => {
    const { api: boards, queries } = api(() => ({ data: [{ id: "a" }] }));
    await expect(boards.renameBoard("a", "")).rejects.toMatchObject({ code: "invalid_name" });
    expect(queries).toHaveLength(0);
  });
});

describe("deleteBoard", () => {
  it("deletes by id", async () => {
    const { api: boards, queries } = api(() => ({ data: [{ id: "a" }] }));
    await boards.deleteBoard("a");
    expect(queries[0]).toMatchObject({
      table: "boards",
      op: "delete",
      filters: [{ column: "id", value: "a" }],
    });
  });

  it("is not allowed when nothing was deleted", async () => {
    const { api: boards } = api(() => ({ data: [] }));
    await expect(boards.deleteBoard("a")).rejects.toMatchObject({ code: "not_allowed" });
  });
});

describe("getBoard", () => {
  it("gives the board and my role on it", async () => {
    const { api: boards } = api((q) =>
      q.table === "boards" ? { data: boardRow("a") } : { data: { role: "editor" } },
    );
    expect(await boards.getBoard("a")).toMatchObject({ board: { id: "a" }, role: "editor" });
  });

  it("is null when there is no such board for me (it does not exist, or I am not on it)", async () => {
    const { api: boards } = api(() => ({ data: null }));
    expect(await boards.getBoard("a")).toBeNull();
  });
});

describe("members", () => {
  it("lists the people with their names and pictures", async () => {
    const { api: boards, queries } = api(() => ({
      data: [
        {
          user_id: "u1",
          role: "owner",
          created_at: "2026-01-01T00:00:00Z",
          profiles: { display_name: "Ada", avatar_url: "https://img/a.png" },
        },
        { user_id: "u2", role: "viewer", created_at: "2026-01-02T00:00:00Z", profiles: null },
        {
          user_id: "u3",
          role: "nonsense",
          created_at: "2026-01-03T00:00:00Z",
          profiles: { display_name: "X", avatar_url: null },
        },
      ],
    }));
    const members = await boards.listMembers("a");
    expect(members).toEqual([
      {
        userId: "u1",
        role: "owner",
        name: "Ada",
        avatarUrl: "https://img/a.png",
        joinedAt: "2026-01-01T00:00:00Z",
      },
      {
        userId: "u2",
        role: "viewer",
        name: "Someone",
        avatarUrl: null,
        joinedAt: "2026-01-02T00:00:00Z",
      },
    ]);
    expect(queries[0].filters).toEqual([{ column: "board_id", value: "a" }]);
  });

  it("switches somebody to editor or viewer", async () => {
    const { api: boards, queries } = api(() => ({ data: [{ user_id: "u2" }] }));
    await boards.setMemberRole("a", "u2", "editor");
    expect(queries[0]).toMatchObject({
      table: "board_members",
      op: "update",
      values: { role: "editor" },
      filters: [
        { column: "board_id", value: "a" },
        { column: "user_id", value: "u2" },
      ],
    });
  });

  it("never sends the owner role", async () => {
    const { api: boards, queries } = api(() => ({ data: [{ user_id: "u2" }] }));
    await expect(boards.setMemberRole("a", "u2", "owner" as never)).rejects.toMatchObject({
      code: "invalid_role",
    });
    expect(queries).toHaveLength(0);
  });

  it("is not allowed when the database changed nothing", async () => {
    const { api: boards } = api(() => ({ data: [] }));
    await expect(boards.setMemberRole("a", "u2", "viewer")).rejects.toMatchObject({
      code: "not_allowed",
    });
    await expect(boards.removeMember("a", "u2")).rejects.toMatchObject({ code: "not_allowed" });
  });

  it("removes somebody, and leaving is removing yourself", async () => {
    const { api: boards, queries } = api(() => ({ data: [{ user_id: "u2" }] }));
    await boards.removeMember("a", "u2");
    await boards.leaveBoard("a");
    expect(queries[0]).toMatchObject({
      op: "delete",
      filters: [
        { column: "board_id", value: "a" },
        { column: "user_id", value: "u2" },
      ],
    });
    expect(queries[1]).toMatchObject({
      op: "delete",
      filters: [
        { column: "board_id", value: "a" },
        { column: "user_id", value: ME },
      ],
    });
  });
});

describe("invites", () => {
  it("stores only the fingerprint of the secret and gives the secret back once", async () => {
    const { api: boards, queries } = api(() => ({
      data: {
        id: "i1",
        role: "viewer",
        created_at: "2026-01-01T00:00:00Z",
        expires_at: "2026-01-08T00:00:00Z",
        max_uses: null,
        uses: 0,
        revoked: false,
      },
    }));
    const made = await boards.createInvite("a", "viewer");
    const stored = queries[0].values!;
    expect(stored.token_hash).toBe(await hashInviteToken(made.token));
    expect(JSON.stringify(stored)).not.toContain(made.token);
    expect(stored).toMatchObject({ board_id: "a", role: "viewer", max_uses: null });
    expect(made.invite).toMatchObject({ id: "i1", role: "viewer" });
  });

  it("lasts a week by default, or as long as asked, and can be limited in uses", async () => {
    const { api: boards, queries } = api(() => ({
      data: {
        id: "i",
        role: "editor",
        created_at: "",
        expires_at: "",
        max_uses: 3,
        uses: 0,
        revoked: false,
      },
    }));
    const before = Date.now();
    await boards.createInvite("a", "editor", { days: 1, maxUses: 3 });
    await boards.createInvite("a", "editor");
    const days = (index: number) =>
      (Date.parse(queries[index].values!.expires_at as string) - before) / 86_400_000;
    expect(days(0)).toBeCloseTo(1, 1);
    expect(days(1)).toBeCloseTo(7, 1);
    expect(queries[0].values?.max_uses).toBe(3);
  });

  it("is never for the owner role", async () => {
    const { api: boards, queries } = api(() => ({ data: {} }));
    await expect(boards.createInvite("a", "owner" as never)).rejects.toMatchObject({
      code: "invalid_role",
    });
    expect(queries).toHaveLength(0);
  });

  it("lists them, newest first, and can switch one off", async () => {
    const { api: boards, queries } = api((q) =>
      q.op === "select"
        ? {
            data: [
              {
                id: "i1",
                role: "viewer",
                created_at: "c",
                expires_at: "e",
                max_uses: 5,
                uses: 2,
                revoked: false,
              },
            ],
          }
        : { data: [{ id: "i1" }] },
    );
    expect(await boards.listInvites("a")).toEqual([
      {
        id: "i1",
        role: "viewer",
        createdAt: "c",
        expiresAt: "e",
        maxUses: 5,
        uses: 2,
        revoked: false,
      },
    ]);
    expect(queries[0].order).toEqual({ column: "created_at", ascending: false });
    await boards.revokeInvite("i1");
    expect(queries[1]).toMatchObject({
      op: "update",
      values: { revoked: true },
      filters: [{ column: "id", value: "i1" }],
    });
  });

  it("does not list the fingerprint", async () => {
    const { api: boards, queries } = api(() => ({ data: [] }));
    await boards.listInvites("a");
    expect(queries[0].columns).not.toContain("token_hash");
  });
});

describe("acceptInvite", () => {
  const token = "A".repeat(43);

  it("joins with the secret from the link and gives the board and role", async () => {
    const { api: boards, queries } = api(() => ({ data: [{ board_id: "a", role: "viewer" }] }));
    expect(await boards.acceptInvite(token)).toEqual({ boardId: "a", role: "viewer" });
    expect(queries[0]).toMatchObject({ op: "rpc", rpc: "accept_invite", args: { p_token: token } });
  });

  it("refuses something that can not be a secret, without asking", async () => {
    const { api: boards, queries } = api(() => ({ data: [] }));
    await expect(boards.acceptInvite("nope")).rejects.toMatchObject({ code: "invalid_invite" });
    expect(queries).toHaveLength(0);
  });

  it("passes on what the database says about a link that does not work", async () => {
    const { api: boards } = api(() => ({
      error: { code: "P0001", message: "This invite link is not valid any more" },
    }));
    await expect(boards.acceptInvite(token)).rejects.toMatchObject({
      code: "invalid_invite",
      message: "This invite link is not valid any more",
    });
  });
});

describe("setThumbnail", () => {
  it("sends the picture through the function that checks the role", async () => {
    const { api: boards, queries } = api(() => ({ data: null }));
    await boards.setThumbnail("a", "data:image/png;base64,AAAA");
    expect(queries[0]).toMatchObject({
      op: "rpc",
      rpc: "set_board_thumbnail",
      args: { p_board: "a", p_thumbnail: "data:image/png;base64,AAAA" },
    });
  });
});

describe("errors", () => {
  it("turns database errors into plain ones", async () => {
    const denied = api(() => ({
      error: { code: "42501", message: "permission denied for table boards" },
    }));
    await expect(denied.api.listBoards()).rejects.toMatchObject({ code: "not_allowed" });
    const broken = api(() => ({ error: { message: "connection refused" } }));
    await expect(broken.api.listBoards()).rejects.toMatchObject({ code: "failed" });
    await expect(broken.api.listBoards()).rejects.toBeInstanceOf(BoardsError);
  });

  it("has a sentence for every kind of error", () => {
    for (const code of [
      "not_signed_in",
      "not_found",
      "not_allowed",
      "invalid_name",
      "invalid_role",
      "invalid_invite",
      "failed",
    ] as const) {
      expect(friendlyMessage(new BoardsError(code, "x"))).toMatch(/\S/);
    }
    expect(friendlyMessage(new Error("boom"))).toMatch(/\S/);
    expect(friendlyMessage("what")).toMatch(/\S/);
  });
});
