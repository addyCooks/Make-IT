import { describe, expect, it } from "vitest";
import { getSupabaseConfig } from "./config";

describe("getSupabaseConfig", () => {
  it("is the address and the public key when both are set", () => {
    expect(
      getSupabaseConfig({
        NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "public-anon-key",
      }),
    ).toEqual({ url: "https://abc.supabase.co", anonKey: "public-anon-key" });
  });

  it("is null when either is missing or empty: the app then works without accounts", () => {
    expect(getSupabaseConfig({})).toBeNull();
    expect(getSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co" })).toBeNull();
    expect(getSupabaseConfig({ NEXT_PUBLIC_SUPABASE_ANON_KEY: "key" })).toBeNull();
    expect(
      getSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "  ", NEXT_PUBLIC_SUPABASE_ANON_KEY: "key" }),
    ).toBeNull();
  });

  it("is null when the address is not a web address", () => {
    expect(
      getSupabaseConfig({
        NEXT_PUBLIC_SUPABASE_URL: "not a url",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "key",
      }),
    ).toBeNull();
    expect(
      getSupabaseConfig({
        NEXT_PUBLIC_SUPABASE_URL: "ftp://abc.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "key",
      }),
    ).toBeNull();
  });

  it("allows a local address for development", () => {
    expect(
      getSupabaseConfig({
        NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "key",
      }),
    ).toEqual({ url: "http://localhost:54321", anonKey: "key" });
  });

  it("trims what was pasted and drops a trailing slash", () => {
    expect(
      getSupabaseConfig({
        NEXT_PUBLIC_SUPABASE_URL: " https://abc.supabase.co/ ",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: " key\n",
      }),
    ).toEqual({ url: "https://abc.supabase.co", anonKey: "key" });
  });
});
