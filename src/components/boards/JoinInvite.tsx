"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { friendlyMessage, type BoardsApi } from "@/lib/boards/api";
import { isInviteToken } from "@/lib/boards/invites";
import { AuthGate } from "./AuthGate";

function Joining({ token, api }: { token: string; api: BoardsApi }) {
  const router = useRouter();
  const [problem, setProblem] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // once is enough, even when the page renders twice
    started.current = true;
    api
      .acceptInvite(token)
      .then(({ boardId }) => router.replace(`/boards/${boardId}`))
      .catch((error) => setProblem(friendlyMessage(error)));
  }, [api, token, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
      {problem ? (
        <div
          role="alert"
          data-testid="join-failed"
          className="max-w-md text-sm text-zinc-700 dark:text-zinc-200"
        >
          <h1 className="mb-2 text-lg font-semibold">This invite did not work</h1>
          <p className="mb-3">{problem}</p>
          <p className="mb-3">Ask the person who sent it for a new link.</p>
          <Link
            href="/boards"
            className="font-medium text-indigo-700 underline dark:text-indigo-300"
          >
            Go to my boards
          </Link>
        </div>
      ) : (
        <p role="status" className="text-sm text-zinc-600 dark:text-zinc-300">
          Joining the board…
        </p>
      )}
    </main>
  );
}

/** Opening an invite link: sign in if needed, join the board with the role in the link, then open it. */
export function JoinInvite({ token }: { token: string }) {
  if (!isInviteToken(token)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
        <div
          role="alert"
          data-testid="join-failed"
          className="max-w-md text-sm text-zinc-700 dark:text-zinc-200"
        >
          <h1 className="mb-2 text-lg font-semibold">This is not an invite link</h1>
          <p>The link is incomplete or was changed. Ask for a new one.</p>
        </div>
      </main>
    );
  }
  return (
    <AuthGate next={`/join/${token}`} title="Sign in to join this board">
      {({ api }) => <Joining token={token} api={api} />}
    </AuthGate>
  );
}
