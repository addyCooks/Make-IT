import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AuthClient } from "@/store/authStore";
import { getSupabaseConfig } from "./config";

let client: SupabaseClient | null | undefined;

/**
 * The browser's connection to Supabase, made the first time it is needed, or null when the app has
 * no Supabase project (see config.ts). Call it from the browser only (effects, event handlers). The
 * login uses the PKCE flow, which is the safe way for a website without a back end of its own.
 */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  // these must be written out in full so that Next puts their values into the page
  const config = getSupabaseConfig({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  client = config
    ? createClient(config.url, config.anonKey, {
        auth: {
          flowType: "pkce",
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;
  return client;
}

/** The same connection, as far as the sign-in store needs it. */
export function getAuthClient(): AuthClient | null {
  return getSupabase();
}
