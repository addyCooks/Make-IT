"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader } from "@/components/loader/Loader";
import { friendlyMessage, type BoardsApi, type Invite, type Member } from "@/lib/boards/api";
import { can, type Role } from "@/lib/boards/permissions";
import { useAuthStore } from "@/store/authStore";
import { InviteLinks } from "./InviteLinks";
import { MembersList } from "./MembersList";

/**
 * The sharing window of a saved board. The owner makes invite links (with a role) and manages the
 * people on the board; everybody else sees who is on it.
 */
export function SharePanel({
  boardId,
  role,
  api,
  onClose,
}: {
  boardId: string;
  role: Role;
  api: BoardsApi;
  onClose: () => void;
}) {
  const myId = useAuthStore((state) => state.user?.id ?? null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const isOwner = can(role, "invite");

  const reload = useCallback(() => setVersion((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    api
      .listMembers(boardId)
      .then((list) => {
        if (!cancelled) setMembers(list);
      })
      .catch((error) => {
        if (!cancelled) setProblem(friendlyMessage(error));
      });
    if (isOwner) {
      api
        .listInvites(boardId)
        .then((list) => {
          if (!cancelled) setInvites(list);
        })
        .catch((error) => {
          if (!cancelled) setProblem(friendlyMessage(error));
        });
    }
    return () => {
      cancelled = true;
    };
  }, [api, boardId, isOwner, version]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="motion-fade fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        data-testid="share-panel"
        className="motion-pop flex max-h-[90vh] w-full max-w-lg flex-col gap-5 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="share-title" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            Share this board
          </h2>
          <button
            type="button"
            data-testid="close-share"
            aria-label="Close"
            onClick={onClose}
            className="rounded-md px-2 text-xl leading-none text-zinc-600 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            ×
          </button>
        </div>

        {isOwner ? (
          <InviteLinks boardId={boardId} api={api} invites={invites} onChanged={reload} />
        ) : (
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Only the owner of the board can invite people or change who can do what.
          </p>
        )}

        {members ? (
          <MembersList
            boardId={boardId}
            api={api}
            myRole={role}
            myId={myId}
            members={members}
            onChanged={reload}
          />
        ) : (
          <div className="flex justify-center py-4">
            <Loader label="Loading the people on this board…" size="sm" />
          </div>
        )}

        {problem && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {problem}
          </p>
        )}
      </div>
    </div>
  );
}
