import type { ReactNode } from "react";
import { AuthBar } from "./AuthBar";

/**
 * The page behind a single card (the "accounts are not set up" card, the connector's Allow page and its problem page): the
 * landing page's dots, the floating bar with the logo, and the card in the middle.
 */
export function AuthScreen({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-screen flex-col overflow-x-clip text-zinc-900 dark:text-zinc-50">
      <div
        data-testid="auth-dots"
        aria-hidden="true"
        className="bg-dots pointer-events-none absolute inset-x-0 top-0 h-[30rem]"
      />
      <div className="relative flex flex-1 flex-col">
        <AuthBar />
        <div className="motion-rise flex flex-1 items-center justify-center px-4 py-10 sm:py-14">
          {children}
        </div>
      </div>
    </main>
  );
}
