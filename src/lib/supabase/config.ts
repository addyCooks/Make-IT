export interface SupabaseConfig {
  /** The address of the Supabase project, without a trailing slash. */
  url: string;
  /** The public ("anon") key: safe in the browser, because the database rules decide what it may do. */
  anonKey: string;
}

/**
 * The Supabase settings from the environment, or null when they are not (properly) set, in which case
 * the app works without accounts: boards stay on this computer and quick rooms still work.
 * (The service role key is never read here: it belongs to the sync server only.)
 */
export function getSupabaseConfig(env: {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
}): SupabaseConfig | null {
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "") ?? "";
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (url === "" || anonKey === "") return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  } catch {
    return null;
  }
  return { url, anonKey };
}
