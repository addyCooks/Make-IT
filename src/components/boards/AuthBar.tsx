import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/landing/Logo";

/**
 * The floating pill bar at the top of the sign-in pages (the same one the signed-in pages and the landing page have): the logo,
 * and, when the page wants one, a button on the right.
 */
export function AuthBar({ action }: { action?: ReactNode }) {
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
        {action}
      </nav>
    </header>
  );
}
