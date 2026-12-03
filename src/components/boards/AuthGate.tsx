"use client";

import type { ReactNode } from "react";
import type { BoardsApi } from "@/lib/boards/api";
import { useAuthStore, type AuthUser } from "@/store/authStore";
import { LoadingScreen } from "@/components/loader/LoadingScreen";
import { AuthScreen } from "./AuthScreen";
import { SignInPanel } from "./SignInPanel";
import { useAuthBoot, useBoardsApi } from "./useAuth";

/**
 * Shows its children only to somebody who is signed in. Otherwise it says what is going on: loading,
 * accounts are not set up (no Supabase project: the personal board still works), or the sign-in buttons.
 */
export function AuthGate({
  next,
  title,
  children,
}: {
  /** Where to go after signing in. */
  next: string;
  title?: string;
  children: (session: { user: AuthUser; api: BoardsApi }) => ReactNode;
}) {
  useAuthBoot();
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const api = useBoardsApi();

  if (status === "loading") return <LoadingScreen label="Checking your sign-in…" />;
  if (status === "unavailable" || !api) {
    return (
      <AuthScreen>
        <div
          data-testid="accounts-unavailable"
          className="max-w-md rounded-3xl border border-zinc-200 bg-white p-8 text-sm text-zinc-700 shadow-xl dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
        >
          <h1 className="mb-2 text-2xl font-bold tracking-tight">Accounts are not set up here</h1>
          <p className="mb-4">
            This copy of the app is not connected to a Supabase project, so there is nothing to sign
            in to. Your personal board on this computer works as usual.
          </p>
          <a href="/board" className="font-medium text-indigo-700 underline dark:text-indigo-300">
            Go to my board
          </a>
        </div>
      </AuthScreen>
    );
  }
  if (status === "signedOut" || !user) {
    return (
      <AuthScreen>
        <SignInPanel next={next} title={title} />
      </AuthScreen>
    );
  }
  return <>{children({ user, api })}</>;
}
