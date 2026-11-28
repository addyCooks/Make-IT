import { create } from "zustand";
import { callbackUrl } from "@/lib/auth/redirect";

export type AuthProvider = "github" | "google";
export type AuthStatus = "loading" | "signedOut" | "signedIn" | "unavailable";

export interface AuthUser {
  id: string;
  email: string | null;
  /** The name to show: what GitHub or Google gave, or the start of the email. */
  name: string;
  avatarUrl: string | null;
}

/** The small part of the Supabase client that signing in needs (so tests can pass a pretend one). */
export interface AuthClient {
  auth: {
    getSession(): Promise<{ data: { session: RawSession | null } }>;
    onAuthStateChange(callback: (event: string, session: RawSession | null) => void): {
      data: { subscription: { unsubscribe(): void } };
    };
    signInWithOAuth(args: {
      provider: AuthProvider;
      options: { redirectTo: string };
    }): Promise<{ error: { message: string } | null }>;
    signOut(): Promise<{ error: { message: string } | null }>;
  };
}

interface RawSession {
  access_token: string;
  user: {
    id: string;
    email?: string | null;
    user_metadata?: Record<string, unknown> | null;
  };
}

interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  /** The login token the sync server and the database check. It changes when Supabase refreshes it. */
  accessToken: string | null;
  /** The last problem with signing in, in words. */
  error: string | null;
}

interface AuthActions {
  /** Starts following the login of this Supabase client (null: there is no project, so no accounts). */
  connect: (client: AuthClient | null) => Promise<void>;
  disconnect: () => void;
  /** Sends the person to GitHub or Google; they come back to `next` (a place on this website). */
  signIn: (provider: AuthProvider, next?: string, origin?: string) => Promise<void>;
  signOut: () => Promise<void>;
}

export const initialAuthState: AuthState = {
  status: "loading",
  user: null,
  accessToken: null,
  error: null,
};

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

function toUser(session: RawSession): AuthUser {
  const meta = session.user.user_metadata ?? {};
  const email = session.user.email ?? null;
  return {
    id: session.user.id,
    email,
    name:
      text(meta.full_name) ??
      text(meta.name) ??
      text(meta.user_name) ??
      text(email?.split("@")[0]) ??
      text(session.user.id) ??
      "Someone",
    avatarUrl: text(meta.avatar_url),
  };
}

const signedIn = (session: RawSession): Partial<AuthState> => ({
  status: "signedIn",
  user: toUser(session),
  accessToken: session.access_token,
  error: null,
});
const signedOut: Partial<AuthState> = { status: "signedOut", user: null, accessToken: null };

let client: AuthClient | null = null;
let stopListening: (() => void) | null = null;

/** Who is signed in: follows the Supabase login (GitHub or Google). */
export const useAuthStore = create<AuthState & AuthActions>((set, get) => ({
  ...initialAuthState,

  connect: async (next) => {
    if (next !== null && next === client) return; // already following this one (two screens may both ask)
    get().disconnect();
    client = next;
    if (!next) {
      set({ ...initialAuthState, status: "unavailable" });
      return;
    }
    set({ ...initialAuthState, status: "loading" });
    const { data } = next.auth.onAuthStateChange((_event, session) => {
      set(session ? signedIn(session) : signedOut);
    });
    stopListening = () => data.subscription.unsubscribe();
    try {
      const { data: current } = await next.auth.getSession();
      if (client === next) set(current.session ? signedIn(current.session) : signedOut);
    } catch {
      if (client === next) set(signedOut); // the session could not be read (blocked storage): treat as signed out
    }
  },

  disconnect: () => {
    stopListening?.();
    stopListening = null;
    client = null;
  },

  signIn: async (provider, next, origin) => {
    if (!client) return;
    const { error } = await client.auth.signInWithOAuth({
      provider,
      options: { redirectTo: callbackUrl(origin ?? window.location.origin, next) },
    });
    if (error) set({ error: error.message });
  },

  signOut: async () => {
    await client?.auth.signOut();
    set({ ...signedOut, error: null });
  },
}));
