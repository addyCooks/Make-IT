"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AuthGate } from "@/components/boards/AuthGate";
import { AuthScreen } from "@/components/boards/AuthScreen";
import { primaryPill } from "@/components/landing/styles";
import { LoadingScreen } from "@/components/loader/LoadingScreen";
import {
  consentPath,
  loadConsent,
  type ConsentClient,
  type ConsentState,
} from "@/lib/oauth/consent";
import { NOTE_INK, PASTEL_COLORS } from "@/lib/style/palette";
import { getSupabase } from "@/lib/supabase/client";
import { ConsentCard } from "./ConsentCard";

/** Supabase's OAuth server, as far as this page uses it (null when the app has no Supabase project). */
const oauthClient = (): ConsentClient | null =>
  (getSupabase()?.auth.oauth as ConsentClient | undefined) ?? null;

function Problem({ message }: { message: string }) {
  return (
    <AuthScreen>
      <div
        role="alert"
        data-testid="consent-problem"
        className="motion-pop w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-8 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
      >
        <span
          aria-hidden="true"
          className="mb-4 flex size-12 items-center justify-center rounded-2xl text-2xl font-bold"
          style={{ backgroundColor: PASTEL_COLORS.pink, color: NOTE_INK }}
        >
          !
        </span>
        <h1 className="mb-2 text-3xl font-bold tracking-tight">This request did not work</h1>
        <p className="mb-6 text-zinc-600 dark:text-zinc-300">{message}</p>
        <Link href="/boards" className={primaryPill}>
          Go to my boards
        </Link>
      </div>
    </AuthScreen>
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

  if (state === null || state.kind === "go") return <LoadingScreen label="Checking the request…" />;
  if (state.kind === "problem") return <Problem message={state.message} />;
  return (
    <AuthScreen>
      <ConsentCard state={state} client={oauthClient()} />
    </AuthScreen>
  );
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
