"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AuthGate } from "@/components/boards/AuthGate";
import {
  consentPath,
  decide,
  loadConsent,
  type ConsentClient,
  type ConsentState,
} from "@/lib/oauth/consent";
import { getSupabase } from "@/lib/supabase/client";

const pageClass =
  "flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-10 dark:bg-zinc-950";
const cardClass =
  "w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-700 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200";

/** Supabase's OAuth server, as far as this page uses it (null when the app has no Supabase project). */
const oauthClient = (): ConsentClient | null =>
  (getSupabase()?.auth.oauth as ConsentClient | undefined) ?? null;

function Problem({ message }: { message: string }) {
  return (
    <main className={pageClass}>
      <div role="alert" data-testid="consent-problem" className={cardClass}>
        <h1 className="mb-2 text-lg font-semibold">This request did not work</h1>
        <p className="mb-4">{message}</p>
        <Link href="/boards" className="font-medium text-indigo-700 underline dark:text-indigo-300">
          Go to my boards
        </Link>
      </div>
    </main>
  );
}

function Ask({ state }: { state: Extract<ConsentState, { kind: "ask" }> }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function choose(choice: "approve" | "deny") {
    const client = oauthClient();
    if (!client || busy) return;
    setBusy(true);
    const result = await decide(client, state.authorizationId, choice);
    if ("url" in result) {
      window.location.assign(result.url);
      return;
    }
    setFailure(result.problem);
    setBusy(false);
  }

  return (
    <main className={pageClass}>
      <div className={cardClass} data-testid="consent">
        <h1 className="mb-1 text-lg font-semibold">
          Let {state.clientName} use your Make IT boards?
        </h1>
        <p className="mb-4 text-zinc-600 dark:text-zinc-400">Signed in as {state.email}</p>
        <p className="mb-1 font-medium">It will be able to:</p>
        <ul className="mb-3 list-disc pl-5">
          <li>see the list of your boards</li>
          <li>read the boards you ask it about</li>
          <li>create new boards</li>
          <li>change boards where you are an owner or an editor</li>
        </ul>
        <p className="mb-4">
          It will <strong>not</strong> be able to delete boards, invite people or change who can see
          a board.
        </p>
        <p className="mb-4 text-xs text-zinc-600 dark:text-zinc-400">
          After you choose, you are sent back to{" "}
          <span className="font-medium">{state.returnsTo}</span>
          {state.clientSite ? ` (${state.clientSite})` : ""}. Only allow apps you trust. You can
          stop it any time by removing the app from your account.
        </p>
        {failure ? (
          <p
            role="alert"
            data-testid="consent-failure"
            className="mb-3 text-red-700 dark:text-red-300"
          >
            {failure}
          </p>
        ) : null}
        <div className="flex gap-3">
          <button
            type="button"
            data-testid="consent-allow"
            disabled={busy}
            onClick={() => choose("approve")}
            className="rounded-lg bg-indigo-700 px-4 py-2 font-medium text-white hover:bg-indigo-800 disabled:opacity-60"
          >
            Allow
          </button>
          <button
            type="button"
            data-testid="consent-deny"
            disabled={busy}
            onClick={() => choose("deny")}
            className="rounded-lg border border-zinc-300 px-4 py-2 font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-600 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            Deny
          </button>
        </div>
      </div>
    </main>
  );
}

function Decision({ authorizationId }: { authorizationId: string }) {
  const [state, setState] = useState<ConsentState | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // once is enough, even when the page renders twice
    started.current = true;
    const client = oauthClient();
    const answer: Promise<ConsentState> = client
      ? loadConsent(client, authorizationId)
      : Promise.resolve({ kind: "problem", message: "Accounts are not set up on this website." });
    answer.then((next) => {
      setState(next);
      if (next.kind === "go") window.location.replace(next.url);
    });
  }, [authorizationId]);

  if (state === null || state.kind === "go") {
    return (
      <main className={pageClass}>
        <p role="status" className="text-sm text-zinc-600 dark:text-zinc-300">
          Checking the request…
        </p>
      </main>
    );
  }
  return state.kind === "problem" ? <Problem message={state.message} /> : <Ask state={state} />;
}

/**
 * The page where a person allows (or denies) an app that wants to use their boards, such as Claude connecting to the
 * Make IT connector. Supabase sends people here with `authorization_id`; they sign in first when they have to.
 */
export function ConsentScreen({ authorizationId }: { authorizationId: string | null }) {
  if (authorizationId === null) {
    return (
      <Problem message="This sign-in link is not valid. Go back to the app and start again." />
    );
  }
  return (
    <AuthGate next={consentPath(authorizationId)} title="Sign in to continue">
      {() => <Decision authorizationId={authorizationId} />}
    </AuthGate>
  );
}
