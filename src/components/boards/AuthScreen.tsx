import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/landing/Logo";

/**
 * The page behind the sign-in card (and the "accounts are not set up" card): the landing page's dots, the logo on top
 * and the card in the middle.
 */
export function AuthScreen({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-screen flex-col items-center overflow-x-clip px-4 pb-12">
      <div
        data-testid="auth-dots"
        aria-hidden="true"
        className="bg-dots pointer-events-none absolute inset-x-0 top-0 h-[30rem]"
      />
      <Link
        href="/"
        className="relative mt-8 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-500"
      >
        <Logo className="h-9" />
      </Link>
      <div className="motion-rise relative flex w-full flex-1 items-center justify-center py-10">
        {children}
      </div>
    </main>
  );
}
