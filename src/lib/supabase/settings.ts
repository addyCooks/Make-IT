import { getSupabaseConfig } from "./config";

let settings: Promise<unknown> | null = null;

/**
 * Supabase's public settings (which sign-in providers are switched on, and so on), read once per page load. null when there
 * is no Supabase project or the settings could not be read; the callers then fall back to showing everything. Call it from
 * the browser only.
 */
export function fetchAuthSettings(): Promise<unknown> {
  settings ??= (async () => {
    // these must be written out in full so that Next puts their values into the page
    const config = getSupabaseConfig({
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    });
    if (!config) return null;
    try {
      const response = await fetch(`${config.url}/auth/v1/settings`, {
        headers: { apikey: config.anonKey },
        signal: AbortSignal.timeout(6000),
      });
      return response.ok ? ((await response.json()) as unknown) : null;
    } catch {
      return null;
    }
  })();
  return settings;
}
