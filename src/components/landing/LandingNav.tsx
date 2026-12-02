import Link from "next/link";
import { NAV_LINKS } from "./content";
import { Logo } from "./Logo";
import { barPill } from "./styles";

/** The floating top bar: the logo, a jump to each feature, and the buttons that open the board. */
export function LandingNav() {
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
        <ul className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                className="rounded-full px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <Link
            href="/boards"
            className="hidden rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 sm:inline-flex dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            My boards
          </Link>
          <Link href="/board" data-testid="open-board" className={barPill}>
            Open the board
          </Link>
        </div>
      </nav>
    </header>
  );
}
