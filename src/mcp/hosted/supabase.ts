import { createClient } from "@supabase/supabase-js";
import { createBoardsApi } from "@/lib/boards/api";
import type { BoardsApiLike } from "./store";

export interface SupabaseConfig {
  /** The project address, such as https://abcd.supabase.co. */
  supabaseUrl: string;
  /** The public ("anon") key. It is safe to have: it only says which project, the login says who. */
  anonKey: string;
}

/**
 * The boards service for one signed-in person. It speaks to Supabase with that person's own login and the public key,
 * nothing more, so the database's row level security decides what they may see and make: there is no service role key
 * here, and no way to be anybody else. It never signs in, refreshes or stores anything.
 */
export function createUserBoardsApi(
  config: SupabaseConfig,
  user: { id: string; token: string },
  fetchImpl?: typeof fetch,
): BoardsApiLike {
  if (!config.supabaseUrl)
    throw new Error("the Supabase address is missing (NEXT_PUBLIC_SUPABASE_URL)");
  if (!config.anonKey)
    throw new Error("the Supabase public key is missing (NEXT_PUBLIC_SUPABASE_ANON_KEY)");
  const client = createClient(config.supabaseUrl, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      headers: { Authorization: `Bearer ${user.token}` },
      ...(fetchImpl ? { fetch: fetchImpl } : {}),
    },
  });
  return createBoardsApi(client, () => user.id);
}
