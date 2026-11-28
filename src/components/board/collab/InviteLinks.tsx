"use client";

import { useState } from "react";
import { friendlyMessage, type Invite, type BoardsApi } from "@/lib/boards/api";
import { inviteLink } from "@/lib/boards/invites";
import { roleLabel, type InviteRole } from "@/lib/boards/permissions";
import { formatExpiry } from "@/lib/boards/time";

const field =
  "rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus-visible:outline-2 " +
  "focus-visible:outline-indigo-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-50";
const button =
  "rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 " +
  "focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:text-zinc-100 dark:hover:bg-zinc-800";

/** The owner's invite links: make one with a role, copy it, and switch old ones off. */
export function InviteLinks({
  boardId,
  api,
  invites,
  onChanged,
}: {
  boardId: string;
  api: BoardsApi;
  invites: Invite[];
  onChanged: () => void;
}) {
  const [role, setRole] = useState<InviteRole>("viewer");
  const [made, setMade] = useState<{ link: string; role: InviteRole } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setProblem(null);
    setCopied(false);
    try {
      const { token } = await api.createInvite(boardId, role);
      setMade({ link: inviteLink(window.location.origin, token), role });
      onChanged();
    } catch (error) {
      setProblem(friendlyMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!made) return;
    try {
      await navigator.clipboard.writeText(made.link);
      setCopied(true);
    } catch {
      setCopied(false); // the link is in the box: it can be copied by hand
    }
  };

  const revoke = async (invite: Invite) => {
    try {
      await api.revokeInvite(invite.id);
      onChanged();
    } catch (error) {
      setProblem(friendlyMessage(error));
    }
  };

  const active = invites.filter(
    (invite) => !invite.revoked && formatExpiry(invite.expiresAt) !== "expired",
  );

  return (
    <section aria-labelledby="invite-heading" className="flex flex-col gap-3">
      <h3 id="invite-heading" className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
        Invite people with a link
      </h3>
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-sm text-zinc-700 dark:text-zinc-200" htmlFor="invite-role">
          They can
        </label>
        <select
          id="invite-role"
          data-testid="invite-role"
          value={role}
          onChange={(event) => setRole(event.target.value as InviteRole)}
          className={field}
        >
          <option value="viewer">view only</option>
          <option value="editor">edit</option>
        </select>
        <button
          type="button"
          data-testid="create-invite"
          disabled={busy}
          onClick={() => void create()}
          className={button}
        >
          Create link
        </button>
      </div>

      {made && (
        <div className="flex flex-col gap-2 rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800">
          <p className="text-xs text-zinc-600 dark:text-zinc-300">
            Anybody with this link who signs in can {made.role === "editor" ? "edit" : "view"} the
            board. It works for 7 days. It is shown only now: copy it before you close this.
          </p>
          <div className="flex gap-2">
            <input
              readOnly
              data-testid="invite-link"
              aria-label="Invite link"
              value={made.link}
              onFocus={(event) => event.currentTarget.select()}
              className={`${field} min-w-0 flex-1`}
            />
            <button
              type="button"
              data-testid="copy-invite"
              onClick={() => void copy()}
              className={button}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}

      {problem && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {problem}
        </p>
      )}

      {active.length > 0 && (
        <ul
          data-testid="invite-list"
          className="flex flex-col gap-1 text-sm text-zinc-700 dark:text-zinc-200"
        >
          {active.map((invite) => (
            <li
              key={invite.id}
              data-testid="invite-row"
              className="flex items-center justify-between gap-2"
            >
              <span>
                {roleLabel(invite.role)} · {formatExpiry(invite.expiresAt)} · used {invite.uses}
                {invite.maxUses ? ` of ${invite.maxUses}` : ""}{" "}
                {invite.uses === 1 ? "time" : "times"}
              </span>
              <button
                type="button"
                data-testid="revoke-invite"
                onClick={() => void revoke(invite)}
                className="rounded-md px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-500 dark:text-red-300 dark:hover:bg-red-950"
              >
                Switch off
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
