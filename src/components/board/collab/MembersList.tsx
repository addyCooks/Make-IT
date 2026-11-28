"use client";

import { useState } from "react";
import { friendlyMessage, type Member, type BoardsApi } from "@/lib/boards/api";
import {
  canChangeRole,
  canRemoveMember,
  roleLabel,
  type InviteRole,
  type Role,
} from "@/lib/boards/permissions";
import { initialsOf } from "@/lib/collab/presence";

/** Everybody on the board with their role. The owner can switch people between editor and viewer, or remove them. */
export function MembersList({
  boardId,
  api,
  myRole,
  myId,
  members,
  onChanged,
}: {
  boardId: string;
  api: BoardsApi;
  myRole: Role;
  myId: string | null;
  members: Member[];
  onChanged: () => void;
}) {
  const [problem, setProblem] = useState<string | null>(null);

  const attempt = async (action: () => Promise<void>) => {
    try {
      setProblem(null);
      await action();
      onChanged();
    } catch (error) {
      setProblem(friendlyMessage(error));
    }
  };

  return (
    <section aria-labelledby="members-heading" className="flex flex-col gap-2">
      <h3 id="members-heading" className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
        People on this board
      </h3>
      <ul data-testid="member-list" className="flex flex-col gap-2">
        {members.map((member) => {
          const isMe = member.userId === myId;
          const changeable = canChangeRole(myRole, member.role, "editor") && !isMe;
          const removable =
            canRemoveMember(myRole, myId ?? "", member.userId, member.role) && !isMe;
          return (
            <li
              key={member.userId}
              data-testid="member-row"
              data-member-name={member.name}
              data-member-role={member.role}
              className="flex items-center gap-3 text-sm text-zinc-800 dark:text-zinc-100"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-zinc-200 text-xs font-semibold text-zinc-700 dark:bg-zinc-700 dark:text-zinc-100">
                {initialsOf(member.name)}
              </span>
              <span className="min-w-0 flex-1 truncate">
                {member.name}
                {isMe && <span className="text-zinc-500 dark:text-zinc-400"> (you)</span>}
              </span>
              {changeable ? (
                <select
                  data-testid="member-role"
                  aria-label={`Role of ${member.name}`}
                  value={member.role}
                  onChange={(event) =>
                    void attempt(() =>
                      api.setMemberRole(boardId, member.userId, event.target.value as InviteRole),
                    )
                  }
                  className="rounded-lg border border-zinc-300 bg-white px-2 py-1 text-sm dark:border-zinc-600 dark:bg-zinc-800"
                >
                  <option value="editor">{roleLabel("editor")}</option>
                  <option value="viewer">{roleLabel("viewer")}</option>
                </select>
              ) : (
                <span data-testid="member-role-label" className="text-zinc-600 dark:text-zinc-300">
                  {roleLabel(member.role)}
                </span>
              )}
              {removable && (
                <button
                  type="button"
                  data-testid="remove-member"
                  aria-label={`Remove ${member.name}`}
                  onClick={() => void attempt(() => api.removeMember(boardId, member.userId))}
                  className="rounded-md px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-500 dark:text-red-300 dark:hover:bg-red-950"
                >
                  Remove
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {problem && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {problem}
        </p>
      )}
    </section>
  );
}
