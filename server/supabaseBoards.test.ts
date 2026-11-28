import { describe, expect, it } from "vitest";
import { createSupabaseBoards } from "./supabaseBoards.js";

const URL_BASE = "https://project.supabase.test";
const KEY = "service-role-key";
const BOARD = "3f2b8c1e-5a4d-4c3b-9e2f-1a2b3c4d5e6f";
const USER = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
}

/** A pretend network: answers by address and remembers what was asked. */
function fakeFetch(answers: Record<string, { status?: number; body?: unknown } | (() => never)>) {
  const calls: Call[] = [];
  const fetch = async (input: string | URL, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({
      url,
      method: init.method ?? "GET",
      headers: Object.fromEntries(new Headers(init.headers).entries()),
      body: init.body as string | undefined,
      signal: init.signal ?? undefined,
    });
    const key = Object.keys(answers).find((pattern) => url.includes(pattern));
    if (!key) throw new Error(`no answer for ${url}`);
    const answer = answers[key];
    if (typeof answer === "function") return answer();
    const status = answer.status ?? 200;
    // a "no content" answer has no body at all
    return new Response(status === 204 ? null : JSON.stringify(answer.body ?? null), { status });
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}

const make = (answers: Parameters<typeof fakeFetch>[0]) => {
  const net = fakeFetch(answers);
  return {
    boards: createSupabaseBoards({ url: URL_BASE, serviceKey: KEY, fetch: net.fetch }),
    calls: net.calls,
  };
};

describe("authorize", () => {
  it("asks Supabase who the login belongs to, then what role they have on the board", async () => {
    const { boards, calls } = make({
      "/auth/v1/user": { body: { id: USER } },
      "/rest/v1/board_members": { body: [{ role: "editor" }] },
    });
    expect(await boards.authorize(BOARD, "the-login-token")).toEqual({
      userId: USER,
      role: "editor",
    });
    expect(calls[0].url).toBe(`${URL_BASE}/auth/v1/user`);
    expect(calls[0].headers.authorization).toBe("Bearer the-login-token");
    expect(calls[0].headers.apikey).toBe(KEY);
    expect(calls[1].url).toBe(
      `${URL_BASE}/rest/v1/board_members?board_id=eq.${BOARD}&user_id=eq.${USER}&select=role`,
    );
    expect(calls[1].headers.authorization).toBe(`Bearer ${KEY}`);
  });

  it("gives null when the login is not valid (Supabase says no)", async () => {
    const { boards, calls } = make({ "/auth/v1/user": { status: 401, body: { msg: "bad jwt" } } });
    expect(await boards.authorize(BOARD, "expired")).toBeNull();
    expect(calls).toHaveLength(1); // no need to look at the board
  });

  it("gives a person with no role when they are not on the board", async () => {
    const { boards } = make({
      "/auth/v1/user": { body: { id: USER } },
      "/rest/v1/board_members": { body: [] },
    });
    expect(await boards.authorize(BOARD, "token")).toEqual({ userId: USER, role: null });
  });

  it("does not trust a role it does not know", async () => {
    const { boards } = make({
      "/auth/v1/user": { body: { id: USER } },
      "/rest/v1/board_members": { body: [{ role: "superadmin" }] },
    });
    expect(await boards.authorize(BOARD, "token")).toEqual({ userId: USER, role: null });
  });

  it("fails (rather than lets somebody in) when Supabase can not be reached or answers with an error", async () => {
    const down = make({
      "/auth/v1/user": () => {
        throw new Error("offline");
      },
    });
    await expect(down.boards.authorize(BOARD, "token")).rejects.toThrow();
    const broken = make({ "/auth/v1/user": { status: 500, body: {} } });
    await expect(broken.boards.authorize(BOARD, "token")).rejects.toThrow();
    const rows = make({
      "/auth/v1/user": { body: { id: USER } },
      "/rest/v1/board_members": { status: 500, body: {} },
    });
    await expect(rows.boards.authorize(BOARD, "token")).rejects.toThrow();
  });

  it("refuses ids that are not ids, so nothing odd goes into an address", async () => {
    const { boards, calls } = make({});
    await expect(boards.authorize("../boards?id=neq.x", "token")).rejects.toThrow();
    expect(calls).toHaveLength(0);
    const odd = make({ "/auth/v1/user": { body: { id: "x&role=eq.owner" } } });
    await expect(odd.boards.authorize(BOARD, "token")).rejects.toThrow();
  });

  it("gives every request a time limit", async () => {
    const { boards, calls } = make({
      "/auth/v1/user": { body: { id: USER } },
      "/rest/v1/board_members": { body: [{ role: "viewer" }] },
    });
    await boards.authorize(BOARD, "token");
    expect(calls.every((call) => call.signal !== undefined)).toBe(true);
  });
});

describe("roleOf", () => {
  it("reads the role of somebody from the members table", async () => {
    const { boards, calls } = make({ "/rest/v1/board_members": { body: [{ role: "viewer" }] } });
    expect(await boards.roleOf(BOARD, USER)).toBe("viewer");
    expect(calls[0].url).toContain(`board_id=eq.${BOARD}&user_id=eq.${USER}`);
  });

  it("is null for somebody who is not on the board, and throws when the answer is an error", async () => {
    expect(
      await make({ "/rest/v1/board_members": { body: [] } }).boards.roleOf(BOARD, USER),
    ).toBeNull();
    await expect(
      make({ "/rest/v1/board_members": { status: 503, body: {} } }).boards.roleOf(BOARD, USER),
    ).rejects.toThrow();
  });
});

describe("load", () => {
  it("turns the saved text back into the Yjs update", async () => {
    const bytes = new Uint8Array([1, 2, 3, 250, 251, 0, 7]);
    const { boards, calls } = make({
      "/rest/v1/boards": { body: [{ state: Buffer.from(bytes).toString("base64") }] },
    });
    expect([...(await boards.load(BOARD))!]).toEqual([...bytes]);
    expect(calls[0].url).toBe(`${URL_BASE}/rest/v1/boards?id=eq.${BOARD}&select=state`);
    expect(calls[0].headers.authorization).toBe(`Bearer ${KEY}`);
  });

  it("is null when nothing was saved yet", async () => {
    expect(
      await make({ "/rest/v1/boards": { body: [{ state: null }] } }).boards.load(BOARD),
    ).toBeNull();
    expect(await make({ "/rest/v1/boards": { body: [] } }).boards.load(BOARD)).toBeNull();
  });

  it("throws on an error, so a failed read is never mistaken for an empty board", async () => {
    await expect(
      make({ "/rest/v1/boards": { status: 500, body: {} } }).boards.load(BOARD),
    ).rejects.toThrow();
  });
});

describe("save", () => {
  it("writes the drawing as text with the time of the change", async () => {
    const { boards, calls } = make({ "/rest/v1/boards": { status: 204, body: null } });
    const bytes = new Uint8Array([9, 8, 7, 255]);
    await boards.save(BOARD, bytes);
    const [call] = calls;
    expect(call.method).toBe("PATCH");
    expect(call.url).toBe(`${URL_BASE}/rest/v1/boards?id=eq.${BOARD}`);
    expect(call.headers["content-type"]).toBe("application/json");
    expect(call.headers.prefer).toBe("return=minimal");
    const body = JSON.parse(call.body!) as { state: string; updated_at: string };
    expect([...Buffer.from(body.state, "base64")]).toEqual([...bytes]);
    expect(Date.parse(body.updated_at)).toBeGreaterThan(Date.now() - 10_000);
  });

  it("throws when the save did not work, so the server tries again", async () => {
    await expect(
      make({ "/rest/v1/boards": { status: 500, body: {} } }).boards.save(
        BOARD,
        new Uint8Array([1]),
      ),
    ).rejects.toThrow();
  });

  it("refuses a board id that is not an id", async () => {
    const { boards, calls } = make({});
    await expect(boards.save("x", new Uint8Array([1]))).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });
});

describe("createSupabaseBoards", () => {
  it("needs the address and the key", () => {
    expect(() => createSupabaseBoards({ url: "", serviceKey: KEY })).toThrow();
    expect(() => createSupabaseBoards({ url: URL_BASE, serviceKey: "" })).toThrow();
  });

  it("copes with a trailing slash in the address", async () => {
    const net = fakeFetch({ "/rest/v1/board_members": { body: [] } });
    const boards = createSupabaseBoards({ url: `${URL_BASE}/`, serviceKey: KEY, fetch: net.fetch });
    await boards.roleOf(BOARD, USER);
    expect(net.calls[0].url.startsWith(`${URL_BASE}/rest/v1/`)).toBe(true);
  });
});
