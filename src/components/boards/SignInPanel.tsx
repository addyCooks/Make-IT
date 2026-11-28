"use client";

import { useAuthStore, type AuthProvider } from "@/store/authStore";

const buttonClass =
  "flex w-full items-center justify-center gap-3 rounded-xl border border-zinc-300 bg-white px-4 py-3 " +
  "text-sm font-medium text-zinc-800 shadow-sm hover:bg-zinc-100 focus-visible:outline-2 " +
  "focus-visible:outline-indigo-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700";

const PROVIDERS: Array<{ id: AuthProvider; label: string; icon: string }> = [
  {
    id: "github",
    label: "Continue with GitHub",
    icon: "M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.15-1.11-1.46-1.11-1.46-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.64-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.93.36.31.68.92.68 1.86v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z",
  },
  {
    id: "google",
    label: "Continue with Google",
    icon: "M21.35 11.1H12v2.98h5.35c-.23 1.4-1.6 4.1-5.35 4.1a5.9 5.9 0 1 1 0-11.8c1.9 0 3.17.8 3.9 1.5l2.65-2.55A9.4 9.4 0 0 0 12 3a9 9 0 1 0 0 18c5.2 0 8.65-3.65 8.65-8.8 0-.6-.07-1.05-.15-1.5Z",
  },
];

/** The two ways to sign in. After signing in, the person comes back to `next` (a place on this website). */
export function SignInPanel({ next, title }: { next: string; title?: string }) {
  const error = useAuthStore((state) => state.error);
  const signIn = useAuthStore((state) => state.signIn);

  return (
    <div
      data-testid="sign-in-panel"
      className="mx-auto flex w-full max-w-sm flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-700 dark:bg-zinc-900"
    >
      <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
        {title ?? "Sign in to continue"}
      </h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-300">
        Your boards are saved to your account and you can share them with other people.
      </p>
      {PROVIDERS.map((provider) => (
        <button
          key={provider.id}
          type="button"
          data-testid={`sign-in-${provider.id}`}
          className={buttonClass}
          onClick={() => void signIn(provider.id, next)}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
            <path d={provider.icon} />
          </svg>
          {provider.label}
        </button>
      ))}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <a
        href="/board"
        className="text-center text-sm text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white"
      >
        Or keep drawing without an account
      </a>
    </div>
  );
}
