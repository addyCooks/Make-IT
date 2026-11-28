import { describe, expect, it } from "vitest";
import { limitFromEnv, requiresSignIn, visitorKey, whoIsAsking } from "./server";

describe("limitFromEnv", () => {
  it("reads a whole number of 1 or more", () => {
    expect(limitFromEnv("25", 40)).toBe(25);
    expect(limitFromEnv(" 7 ", 40)).toBe(7);
  });

  it("uses the default for anything else", () => {
    for (const value of [undefined, "", "abc", "0", "-3", "2.5", "NaN"]) {
      expect(limitFromEnv(value, 40)).toBe(40);
    }
  });
});

describe("visitorKey", () => {
  const request = (headers: Record<string, string>) =>
    new Request("http://localhost/x", { headers });

  it("takes the first address of x-forwarded-for, which is the visitor's", () => {
    expect(visitorKey(request({ "x-forwarded-for": "203.0.113.5, 10.0.0.1, 10.0.0.2" }))).toBe(
      "203.0.113.5",
    );
  });

  it("falls back to x-real-ip, and then to one shared name for local use", () => {
    expect(visitorKey(request({ "x-real-ip": "198.51.100.7" }))).toBe("198.51.100.7");
    expect(visitorKey(request({}))).toBe("local");
  });

  it("keeps a strange header short", () => {
    expect(visitorKey(request({ "x-forwarded-for": "x".repeat(500) })).length).toBeLessThanOrEqual(
      64,
    );
  });
});

describe("requiresSignIn", () => {
  it("follows the setting when it is true or false, in any capitals", () => {
    expect(requiresSignIn({ INTERVIEW_REQUIRE_SIGN_IN: "true", NODE_ENV: "development" })).toBe(
      true,
    );
    expect(requiresSignIn({ INTERVIEW_REQUIRE_SIGN_IN: "TRUE", NODE_ENV: "development" })).toBe(
      true,
    );
    expect(requiresSignIn({ INTERVIEW_REQUIRE_SIGN_IN: "false", NODE_ENV: "production" })).toBe(
      false,
    );
    expect(requiresSignIn({ INTERVIEW_REQUIRE_SIGN_IN: " False ", NODE_ENV: "production" })).toBe(
      false,
    );
  });

  it("is on in a production build and off while developing, when nothing is set", () => {
    expect(requiresSignIn({ NODE_ENV: "production" })).toBe(true);
    expect(requiresSignIn({ NODE_ENV: "development" })).toBe(false);
    expect(requiresSignIn({ NODE_ENV: "test" })).toBe(false);
    expect(requiresSignIn({})).toBe(false);
    expect(requiresSignIn({ INTERVIEW_REQUIRE_SIGN_IN: "", NODE_ENV: "production" })).toBe(true);
    expect(requiresSignIn({ INTERVIEW_REQUIRE_SIGN_IN: "maybe", NODE_ENV: "production" })).toBe(
      true,
    );
  });
});

describe("whoIsAsking", () => {
  const ENV = {
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
  };

  /** A pretend Supabase that knows one login token. */
  function fakeSupabase(token: string, userId: string) {
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      calls.push({ url, headers });
      if (headers.Authorization === `Bearer ${token}`) {
        return new Response(JSON.stringify({ id: userId, email: "a@b.c" }), { status: 200 });
      }
      return new Response(JSON.stringify({ message: "invalid JWT" }), { status: 401 });
    }) as unknown as typeof fetch;
    return { fetchImpl, calls };
  }

  const request = (headers: Record<string, string> = {}) =>
    new Request("http://localhost/x", {
      headers: { "x-forwarded-for": "203.0.113.5", ...headers },
    });

  it("knows a person by the login token the browser sends, and asks Supabase who it is", async () => {
    const { fetchImpl, calls } = fakeSupabase("good-token", "user-123");
    const who = await whoIsAsking(request({ authorization: "Bearer good-token" }), ENV, fetchImpl);
    expect(who).toEqual({ key: "user:user-123", signedIn: true });
    expect(calls[0].url).toBe("http://supabase.test/auth/v1/user");
    expect(calls[0].headers).toMatchObject({
      apikey: "anon-key",
      Authorization: "Bearer good-token",
    });
  });

  it("treats a token Supabase does not accept as nobody, counted by address", async () => {
    const { fetchImpl } = fakeSupabase("good-token", "user-123");
    expect(await whoIsAsking(request({ authorization: "Bearer forged" }), ENV, fetchImpl)).toEqual({
      key: "203.0.113.5",
      signedIn: false,
    });
  });

  it("does not ask Supabase when there is no token, or it is not a bearer token", async () => {
    const { fetchImpl, calls } = fakeSupabase("good-token", "user-123");
    expect(await whoIsAsking(request(), ENV, fetchImpl)).toEqual({
      key: "203.0.113.5",
      signedIn: false,
    });
    expect(
      await whoIsAsking(request({ authorization: "Basic abc" }), ENV, fetchImpl),
    ).toMatchObject({ signedIn: false });
    expect(await whoIsAsking(request({ authorization: "Bearer " }), ENV, fetchImpl)).toMatchObject({
      signedIn: false,
    });
    expect(calls).toHaveLength(0);
  });

  it("has nobody to ask when there is no Supabase project", async () => {
    const { fetchImpl, calls } = fakeSupabase("good-token", "user-123");
    const who = await whoIsAsking(request({ authorization: "Bearer good-token" }), {}, fetchImpl);
    expect(who.signedIn).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("treats a Supabase that can not be reached as nobody (it never lets anybody in by mistake)", async () => {
    const fetchImpl = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(
      await whoIsAsking(request({ authorization: "Bearer good-token" }), ENV, fetchImpl),
    ).toEqual({
      key: "203.0.113.5",
      signedIn: false,
    });
  });

  it("does not take an answer that has no id in it", async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ email: "a@b.c" }), { status: 200 })) as unknown as typeof fetch;
    expect(
      (await whoIsAsking(request({ authorization: "Bearer t" }), ENV, fetchImpl)).signedIn,
    ).toBe(false);
  });
});
