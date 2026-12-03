"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/landing/Logo";
import { smallOutlinePill } from "@/components/landing/styles";

/**
 * The floating top bar of the signed-in pages ("My boards", "My practice interviews"), built like the landing page's:
 * a pill with the logo on the left and, on the right, who is signed in, the page's own links, Sign out, and
 * (when the page has one) its main button.
 */
export function AppBar({
  name,
  onSignOut,
  links,
  action,
}: {
  name: string;
  onSignOut: () => void;
  /** Quiet links of this page, shown before Sign out. */
  links?: ReactNode;
  /** The page's main button, shown last. */
  action?: ReactNode;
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
          {links}
          <button
            type="button"
            data-testid="sign-out"
            onClick={onSignOut}
            className={smallOutlinePill}
          >
            Sign out
          </button>
          {action}
        </div>
      </nav>
    </header>
  );
}
