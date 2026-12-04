import Link from "next/link";
import { PRIVACY_PATH } from "@/components/privacy/privacyContent";
import { Logo } from "./Logo";

/** The closing call to action: a big indigo panel with one white button. */
export function CallToAction() {
  return (
    <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
      <div className="motion-reveal rounded-3xl bg-indigo-600 px-6 py-14 text-center text-white shadow-lg sm:px-12">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Ready to draw?</h2>
        <p className="mx-auto mt-3 max-w-xl text-indigo-100">
          No account needed to start drawing. Sign in later to keep boards, share them and save your
          interviews.
        </p>
        <Link
          href="/board"
          data-testid="open-board"
          className="motion-press mt-7 inline-flex items-center justify-center rounded-full bg-white px-6 py-3 text-sm font-semibold text-indigo-700 shadow-md hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Open the board
        </Link>
      </div>
    </section>
  );
}

/** The footer: the logo, who it was inspired by, and where the source is. */
export function LandingFooter() {
  return (
    <footer className="border-t border-zinc-200 px-4 py-8 dark:border-zinc-800">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
        <Logo className="h-6" />
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Inspired by Excalidraw. Make IT is an independent project with its own code.
        </p>
        <div className="flex items-center gap-5">
          <Link
            href={PRIVACY_PATH}
            data-testid="footer-privacy"
            className="text-sm font-medium text-zinc-800 underline-offset-4 hover:underline dark:text-zinc-200"
          >
            Privacy
          </Link>
          <a
            href="https://github.com/addyCooks/Make-IT"
            className="text-sm font-medium text-zinc-800 underline-offset-4 hover:underline dark:text-zinc-200"
          >
            Source on GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
