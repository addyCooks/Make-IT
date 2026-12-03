"use client";

import Link from "next/link";
import { Logo } from "@/components/landing/Logo";
import { smallOutlinePill, smallPrimaryPill } from "@/components/landing/styles";

/**
 * The floating top bar of "My boards", built like the landing page's: a pill with the logo on the left and,
 * on the right, who is signed in, Sign out, and the main button that makes a new board.
 */
export function DashboardBar({
  name,
  creating,
  onCreate,
  onSignOut,
}: {
  name: string;
  creating: boolean;
  onCreate: () => void;
  onSignOut: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6 sm:pt-4">
      <nav
        aria-label="Main"
        className="motion-slide-down mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-full border border-zinc-200 bg-white/85 py-2 pr-2 pl-5 shadow-sm backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/85"
      >
        <Link
          href="/"
          className="flex items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-500"
        >
          <Logo className="h-8" />
        </Link>
        <div className="flex items-center gap-2">
          <span
            data-testid="signed-in-as"
            className="hidden max-w-48 truncate px-2 text-sm font-medium text-zinc-600 sm:inline dark:text-zinc-300"
          >
            {name}
          </span>
          <button
            type="button"
            data-testid="sign-out"
            onClick={onSignOut}
            className={smallOutlinePill}
          >
            Sign out
          </button>
          <button
            type="button"
            data-testid="new-board"
            disabled={creating}
            onClick={onCreate}
            className={`${smallPrimaryPill} disabled:opacity-60`}
          >
            {creating ? "Creating…" : "New board"}
          </button>
        </div>
      </nav>
    </header>
  );
}
