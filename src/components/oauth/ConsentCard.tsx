"use client";

import { useState } from "react";
import { primaryPill, secondaryPill } from "@/components/landing/styles";
import { decide, type ConsentClient, type ConsentState } from "@/lib/oauth/consent";
import { CANNOT_DO, CAN_DO } from "@/lib/oauth/permissions";
import { NOTE_INK, PASTEL_COLORS } from "@/lib/style/palette";

/** A line of one of the two lists, with a round tick or cross. */
function Item({ yes, text }: { yes: boolean; text: string }) {
  return (
    <li
      data-testid={yes ? "consent-can" : "consent-cannot"}
      className="flex items-start gap-3 text-sm"
    >
      <span
        aria-hidden="true"
        className="mt-0.5 flex size-5 flex-none items-center justify-center rounded-full text-xs font-bold"
        style={{
          backgroundColor: yes ? PASTEL_COLORS.green : PASTEL_COLORS.pink,
          color: NOTE_INK,
        }}
      >
        {yes ? "✓" : "✕"}
      </span>
      <span>{text}</span>
    </li>
  );
}

/** The question: who is asking, what they may and may not do, where the answer goes, and the two buttons. */
export function ConsentCard({
  state,
  client,
}: {
  state: Extract<ConsentState, { kind: "ask" }>;
  client: ConsentClient | null;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function choose(choice: "approve" | "deny") {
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
    <div
      data-testid="consent"
      className="motion-pop w-full max-w-2xl rounded-3xl border border-zinc-200 bg-white p-7 shadow-xl sm:p-10 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span
          data-testid="consent-who"
          className="inline-flex items-center gap-2 rounded-full py-1 pr-4 pl-1 text-sm font-semibold"
          style={{ backgroundColor: PASTEL_COLORS.orange, color: NOTE_INK }}
        >
          <span
            aria-hidden="true"
            className="flex size-7 items-center justify-center rounded-full bg-white/70 text-sm font-bold"
          >
            {state.clientName.slice(0, 1).toUpperCase()}
          </span>
          {state.clientName}
        </span>
        <span
          data-testid="consent-account"
          className="rounded-full border border-zinc-200 px-4 py-1.5 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
        >
          Signed in as {state.email}
        </span>
      </div>

      <h1 className="mt-5 text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">
        Let <span className="text-indigo-600 dark:text-indigo-400">{state.clientName}</span> use
        your Make IT boards?
      </h1>

      <div className="mt-7 grid gap-4 sm:grid-cols-2">
        <section className="rounded-2xl bg-zinc-50 p-5 dark:bg-zinc-800/60">
          <h2 className="mb-3 text-sm font-bold">It will be able to</h2>
          <ul className="flex flex-col gap-2.5">
            {CAN_DO.map((line) => (
              <Item key={line} yes text={line} />
            ))}
          </ul>
        </section>
        <section className="rounded-2xl bg-zinc-50 p-5 dark:bg-zinc-800/60">
          <h2 className="mb-3 text-sm font-bold">It will not be able to</h2>
          <ul className="flex flex-col gap-2.5">
            {CANNOT_DO.map((line) => (
              <Item key={line} yes={false} text={line} />
            ))}
          </ul>
        </section>
      </div>

      <p
        data-testid="consent-returns"
        className="mt-5 rounded-2xl px-4 py-3 text-sm"
        style={{ backgroundColor: PASTEL_COLORS.yellow, color: NOTE_INK }}
      >
        After you choose, you are sent back to <strong>{state.returnsTo}</strong>
        {state.clientSite ? ` (${state.clientSite})` : ""}. Only allow apps you trust.
      </p>

      {failure ? (
        <p
          role="alert"
          data-testid="consent-failure"
          className="mt-4 text-sm text-red-700 dark:text-red-300"
        >
          {failure}
        </p>
      ) : null}

      <div className="mt-7 flex flex-wrap gap-3">
        <button
          type="button"
          data-testid="consent-allow"
          disabled={busy}
          onClick={() => void choose("approve")}
          className={`${primaryPill} px-10 disabled:opacity-60`}
        >
          Allow
        </button>
        <button
          type="button"
          data-testid="consent-deny"
          disabled={busy}
          onClick={() => void choose("deny")}
          className={`${secondaryPill} px-8 disabled:opacity-60`}
        >
          Deny
        </button>
      </div>
    </div>
  );
}
