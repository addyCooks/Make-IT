"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { safeNextPath } from "@/lib/auth/redirect";
import { useAuthStore } from "@/store/authStore";
import { useAuthBoot } from "./useAuth";

/** How long to wait for the login to finish before saying it did not. */
const WAIT_SECONDS = 10;

/**
 * Where GitHub and Google send people back to. Supabase finishes the login from the address (the
 * `code` in it), and then the person goes on to where they were heading (`next`, a place on this website).
 */
export function AuthCallback() {
  useAuthBoot();
  const router = useRouter();
  const status = useAuthStore((state) => state.status);
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    if (status !== "signedIn") return;
    router.replace(safeNextPath(new URLSearchParams(window.location.search).get("next")));
  }, [status, router]);

  useEffect(() => {
    const timer = setTimeout(() => setGaveUp(true), WAIT_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
      {gaveUp && status !== "signedIn" ? (
        <div
          role="alert"
          data-testid="sign-in-failed"
          className="max-w-md text-sm text-zinc-700 dark:text-zinc-200"
        >
          <h1 className="mb-2 text-lg font-semibold">Signing in did not finish</h1>
          <p className="mb-3">
            {status === "unavailable"
              ? "This copy of the app is not connected to Supabase."
              : "Something went wrong between the sign-in page and this one. Please try again."}
          </p>
          <Link
            href="/boards"
            className="font-medium text-indigo-700 underline dark:text-indigo-300"
          >
            Back to the boards
          </Link>
        </div>
      ) : (
        <p role="status" className="text-sm text-zinc-600 dark:text-zinc-300">
          Signing you in…
        </p>
      )}
    </main>
  );
}
