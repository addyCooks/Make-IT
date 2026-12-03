import { describe, expect, it } from "vitest";
import { createSupabaseVerifier, tokenLooksValid } from "./auth";

const USER = "5d2f6a1c-1111-4222-8333-444455556666";
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
/** A login the way Supabase makes them: three parts, the middle one says who it is for. */
const login = (claims: Record<string, unknown> = {}) =>
  `${b64({ alg: "ES256", typ: "JWT" })}.${b64({ sub: USER, role: "authenticated", ...claims })}.signature`;

interface Asked {
  url: URL;
  headers: Headers;
}

function pretendSupabase(answer: (asked: Asked) => Response | Promise<Response>) {
  const asked: Asked[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const request = new Request(input as RequestInfo, init);
    const item = { url: new URL(request.url), headers: request.headers };
    asked.push(item);
    return answer(item);
  };
  return { asked, fetchImpl };
}
const knows = (id = USER) =>
  new Response(JSON.stringify({ id, email: "ann@example.com" }), { status: 200 });
const config = { supabaseUrl: "https://project.supabase.co", anonKey: "the-anon-key" };

describe("tokenLooksValid", () => {
  it("accepts three dotted parts of a sensible size, and nothing else", () => {
    expect(tokenLooksValid(login())).toBe(true);
    for (const bad of [
      "",
      "abc",
      "a.b",
      "a.b.c.d",
      "a b.c.d",
      " ".repeat(20),
      `${"x".repeat(9000)}.b.c`,
      "a..c",
    ]) {
      expect(tokenLooksValid(bad), bad.slice(0, 20)).toBe(false);
    }
  });
});

describe("createSupabaseVerifier", () => {
  it("knows who a login belongs to by asking Supabase, which checks it", async () => {
    const { asked, fetchImpl } = pretendSupabase(() => knows());
    const token = login({ client_id: "claude-client" });
    const caller = await createSupabaseVerifier(config, { fetch: fetchImpl })(token);
    expect(caller).toEqual({ userId: USER, token, clientId: "claude-client" });
    expect(asked[0].url.pathname).toBe("/auth/v1/user");
    expect(asked[0].headers.get("authorization")).toBe(`Bearer ${token}`);
    expect(asked[0].headers.get("apikey")).toBe("the-anon-key");
  });

  it("has no client id for an ordinary website login", async () => {
    const { fetchImpl } = pretendSupabase(() => knows());
    const caller = await createSupabaseVerifier(config, { fetch: fetchImpl })(login());
    expect(caller?.clientId).toBeNull();
  });

  it("says no for a login Supabase does not accept", async () => {
    for (const status of [401, 403]) {
      const { fetchImpl } = pretendSupabase(() => new Response("{}", { status }));
      expect(await createSupabaseVerifier(config, { fetch: fetchImpl })(login())).toBeNull();
    }
  });

  it("says no when Supabase answers for somebody other than the login says", async () => {
    const { fetchImpl } = pretendSupabase(() => knows("00000000-0000-4000-8000-000000000000"));
    expect(await createSupabaseVerifier(config, { fetch: fetchImpl })(login())).toBeNull();
  });

  it("does not even ask Supabase about something that is not a login", async () => {
    const { asked, fetchImpl } = pretendSupabase(() => knows());
    expect(await createSupabaseVerifier(config, { fetch: fetchImpl })("not-a-token")).toBeNull();
    expect(asked).toEqual([]);
  });

  it("fails loudly (not with a no) when Supabase itself is down, so a good login is not refused", async () => {
    const down = pretendSupabase(() => new Response("oops", { status: 500 }));
    await expect(
      createSupabaseVerifier(config, { fetch: down.fetchImpl })(login()),
    ).rejects.toThrow(/sign-in service/i);
    const gone: typeof fetch = async () => {
      throw new Error("network down");
    };
    await expect(createSupabaseVerifier(config, { fetch: gone })(login())).rejects.toThrow(
      /sign-in service/i,
    );
  });

  it("remembers a good login for a short while, so every message of a conversation is not a question to Supabase", async () => {
    let now = 1_000_000;
    const { asked, fetchImpl } = pretendSupabase(() => knows());
    const verify = createSupabaseVerifier(config, {
      fetch: fetchImpl,
      now: () => now,
      rememberMs: 60_000,
    });
    const token = login();
    await verify(token);
    await verify(token);
    now += 30_000;
    await verify(token);
    expect(asked).toHaveLength(1);
    now += 40_000; // 70 s since the first answer
    await verify(token);
    expect(asked).toHaveLength(2);
  });

  it("does not remember a login past the time it says it expires", async () => {
    let now = 2_000_000_000_000;
    const { asked, fetchImpl } = pretendSupabase(() => knows());
    const verify = createSupabaseVerifier(config, {
      fetch: fetchImpl,
      now: () => now,
      rememberMs: 60_000,
    });
    const token = login({ exp: Math.floor(now / 1000) + 10 });
    await verify(token);
    now += 20_000; // past its own expiry, though inside the 60 s
    await verify(token);
    expect(asked).toHaveLength(2);
  });

  it("does not remember a refusal", async () => {
    let status = 401;
    const { asked, fetchImpl } = pretendSupabase(() =>
      status === 200 ? knows() : new Response("{}", { status }),
    );
    const verify = createSupabaseVerifier(config, { fetch: fetchImpl });
    const token = login();
    expect(await verify(token)).toBeNull();
    status = 200;
    expect(await verify(token)).not.toBeNull();
    expect(asked).toHaveLength(2);
  });

  it("keeps what it remembers small", async () => {
    const { asked, fetchImpl } = pretendSupabase(() => knows());
    const verify = createSupabaseVerifier(config, { fetch: fetchImpl, maxRemembered: 3 });
    const tokens = Array.from({ length: 5 }, (_, i) => login({ n: i }));
    for (const token of tokens) await verify(token);
    asked.length = 0;
    await verify(tokens[0]); // the oldest was forgotten
    expect(asked).toHaveLength(1);
    await verify(tokens[4]); // the newest is still there
    expect(asked).toHaveLength(1);
  });

  it("refuses to be made without an address or a key", () => {
    expect(() => createSupabaseVerifier({ supabaseUrl: "", anonKey: "k" })).toThrow(/address/i);
    expect(() =>
      createSupabaseVerifier({ supabaseUrl: "https://p.supabase.co", anonKey: "" }),
    ).toThrow(/key/i);
  });
});
