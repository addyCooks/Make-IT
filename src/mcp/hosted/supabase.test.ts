import { describe, expect, it } from "vitest";
import { createUserBoardsApi } from "./supabase";

const USER = "5d2f6a1c-1111-4222-8333-444455556666";
const BOARD = "3f2b8c1e-5a4d-4c3b-9e2f-1a2b3c4d5e6f";
const OTHER = "7a1d2c3b-4e5f-4a6b-8c9d-0e1f2a3b4c5d";

interface Seen {
  method: string;
  url: URL;
  headers: Headers;
  body: string | null;
}

/** A pretend Supabase over HTTP that remembers what it was asked. */
function pretendFetch(answers: Record<string, unknown>) {
  const seen: Seen[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const request = new Request(input as RequestInfo, init);
    const url = new URL(request.url);
    seen.push({
      method: request.method,
      url,
      headers: request.headers,
      body: request.method === "GET" ? null : await request.text(),
    });
    const key = `${request.method} ${url.pathname}`;
    const body = answers[key];
    if (body === undefined)
      return new Response(JSON.stringify({ message: `no answer for ${key}` }), { status: 404 });
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  return { seen, fetchImpl };
}

const row = (id: string, name: string) => ({
  id,
  owner_id: USER,
  name,
  thumbnail: null,
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-02T10:00:00Z",
});
const config = { supabaseUrl: "https://project.supabase.co", anonKey: "the-anon-key" };

describe("createUserBoardsApi", () => {
  it("lists the boards the person is on, with their role", async () => {
    const { seen, fetchImpl } = pretendFetch({
      "GET /rest/v1/boards": [row(BOARD, "Shop"), row(OTHER, "Someone else's board")],
      "GET /rest/v1/board_members": [{ board_id: BOARD, role: "owner" }],
    });
    const api = createUserBoardsApi(config, { id: USER, token: "the-login" }, fetchImpl);
    const boards = await api.listBoards();
    expect(boards.map((b) => [b.name, b.role])).toEqual([["Shop", "owner"]]);
    const members = seen.find((s) => s.url.pathname === "/rest/v1/board_members")!;
    expect(members.url.searchParams.get("user_id")).toBe(`eq.${USER}`);
  });

  it("speaks for the person with their own login, and nothing else", async () => {
    const { seen, fetchImpl } = pretendFetch({
      "GET /rest/v1/boards": [],
      "GET /rest/v1/board_members": [],
    });
    await createUserBoardsApi(config, { id: USER, token: "the-login" }, fetchImpl).listBoards();
    expect(seen.length).toBeGreaterThan(0);
    for (const request of seen) {
      expect(request.headers.get("authorization")).toBe("Bearer the-login");
      expect(request.headers.get("apikey")).toBe("the-anon-key");
      expect(request.url.origin).toBe("https://project.supabase.co");
      // it never signs in, refreshes or asks about the account: the login is all it has
      expect(request.url.pathname.startsWith("/auth/")).toBe(false);
    }
  });

  it("makes a board owned by the person", async () => {
    const { seen, fetchImpl } = pretendFetch({ "POST /rest/v1/boards": row(BOARD, "Plan") });
    const board = await createUserBoardsApi(
      config,
      { id: USER, token: "t" },
      fetchImpl,
    ).createBoard("Plan");
    expect(board).toMatchObject({ id: BOARD, name: "Plan", role: "owner" });
    const insert = seen.find((s) => s.method === "POST")!;
    expect(JSON.parse(insert.body ?? "{}")).toEqual({ owner_id: USER, name: "Plan" });
  });

  it("refuses an address or a key that is missing", () => {
    expect(() =>
      createUserBoardsApi({ supabaseUrl: "", anonKey: "k" }, { id: USER, token: "t" }),
    ).toThrow(/address/i);
    expect(() =>
      createUserBoardsApi(
        { supabaseUrl: "https://p.supabase.co", anonKey: "" },
        { id: USER, token: "t" },
      ),
    ).toThrow(/key/i);
  });
});
