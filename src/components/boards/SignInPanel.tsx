"use client";

import Link from "next/link";
import { secondaryPill } from "@/components/landing/styles";
import { Loader } from "@/components/loader/Loader";
import { PRIVACY_PATH } from "@/components/privacy/privacyContent";
import { friendlySignInError, type SignInProvider } from "@/lib/auth/providers";
import { useAuthStore } from "@/store/authStore";
import { useShownProviders } from "./useShownProviders";

const ICONS: Record<SignInProvider, { label: string; icon: string }> = {
  github: {
    label: "Continue with GitHub",
    icon: "M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.15-1.11-1.46-1.11-1.46-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.64-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.93.36.31.68.92.68 1.86v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z",
  },
  google: {
    label: "Continue with Google",
    icon: "M21.35 11.1H12v2.98h5.35c-.23 1.4-1.6 4.1-5.35 4.1a5.9 5.9 0 1 1 0-11.8c1.9 0 3.17.8 3.9 1.5l2.65-2.55A9.4 9.4 0 0 0 12 3a9 9 0 1 0 0 18c5.2 0 8.65-3.65 8.65-8.8 0-.6-.07-1.05-.15-1.5Z",
  },
};

/** The sign-in card: the providers that are switched on as pill buttons, and a way to carry on without an account. */
export function SignInPanel({ next }: { next: string }) {
  const error = useAuthStore((state) => state.error);
  const signIn = useAuthStore((state) => state.signIn);
  const providers = useShownProviders();

  return (
    <div
      data-testid="sign-in-panel"
      className="motion-pop mx-auto flex w-full max-w-md flex-col gap-3 rounded-3xl border border-zinc-200 bg-white p-7 shadow-xl sm:p-8 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h2 className="text-2xl leading-tight font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
        Choose how to sign in
      </h2>
      <p className="mb-1 text-sm text-zinc-600 dark:text-zinc-300">
        Pick the account you want to use. You can sign out any time.
      </p>

      {providers === null ? (
        <div className="flex justify-center py-3">
          <Loader label="Checking the sign-in options…" size="sm" />
        </div>
      ) : providers.length === 0 ? (
        <p
          data-testid="sign-in-none"
          className="rounded-2xl bg-zinc-100 px-4 py-3 text-sm text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
        >
          Signing in is not switched on for this site yet. You can still draw without an account.
        </p>
      ) : (
        providers.map((name) => (
          <button
            key={name}
            type="button"
            data-testid={`sign-in-${name}`}
            className={`${secondaryPill} w-full gap-3 py-3.5 text-base`}
            onClick={() => void signIn(name, next)}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
              <path d={ICONS[name].icon} />
            </svg>
            {ICONS[name].label}
          </button>
        ))
      )}

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {friendlySignInError(error)}
        </p>
      )}

      <div className="my-1 flex items-center gap-3 text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
        or
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
      </div>
      <a
        href="/board"
        data-testid="sign-in-without-account"
        className={`${secondaryPill} w-full border-dashed py-3`}
      >
        Keep drawing without an account
      </a>
      <p className="mt-1 text-center text-xs text-zinc-500 dark:text-zinc-400">
        What Make IT keeps about you is on the{" "}
        <Link
          href={PRIVACY_PATH}
          data-testid="sign-in-privacy"
          className="font-medium underline underline-offset-2 hover:text-zinc-800 dark:hover:text-zinc-200"
        >
          privacy page
        </Link>
        .
      </p>
    </div>
  );
}
