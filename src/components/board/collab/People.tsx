"use client";

import { useState } from "react";
import { initialsOf } from "@/lib/collab/presence";
import { useCollabStore } from "@/store/collabStore";

/** Most avatars shown before the rest are counted ("+2"). */
const MAX_SHOWN = 5;

function Avatar({ name, color, title }: { name: string; color: string; title: string }) {
  return (
    <span
      title={title}
      style={{ backgroundColor: color }}
      className="flex size-8 items-center justify-center rounded-full border-2 border-white text-xs font-semibold text-white dark:border-zinc-900"
    >
      {initialsOf(name)}
    </span>
  );
}

/** You (click to change your name) and the other people on the board, as coloured circles. */
export function People() {
  const identity = useCollabStore((state) => state.identity);
  const peers = useCollabStore((state) => state.peers);
  const rename = useCollabStore((state) => state.rename);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  if (!identity) return null;
  const shown = peers.slice(0, MAX_SHOWN);

  const finish = (save: boolean) => {
    if (save) rename(draft);
    setEditing(false);
  };

  return (
    <ul
      data-testid="collab-people"
      aria-label="People on this board"
      className="flex items-center -space-x-2 rounded-xl border border-zinc-300 bg-white/90 py-1 pr-3 pl-2 shadow-sm backdrop-blur dark:border-zinc-700 dark:bg-zinc-900/90"
    >
      <li data-testid="collab-person" className="flex items-center">
        {editing ? (
          <input
            autoFocus
            data-testid="collab-name-input"
            aria-label="Your name"
            value={draft}
            maxLength={24}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => finish(true)}
            onKeyDown={(event) => {
              if (event.key === "Enter") finish(true);
              if (event.key === "Escape") finish(false);
            }}
            className="mr-3 w-32 rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm text-zinc-800 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
          />
        ) : (
          <button
            type="button"
            data-testid="collab-you"
            data-name={identity.name}
            title={`${identity.name} (you). Click to change your name.`}
            aria-label={`Your name: ${identity.name}. Change it.`}
            onClick={() => {
              setDraft(identity.name);
              setEditing(true);
            }}
            className="rounded-full focus-visible:outline-2 focus-visible:outline-indigo-500"
          >
            <Avatar name={identity.name} color={identity.color} title={`${identity.name} (you)`} />
          </button>
        )}
      </li>
      {shown.map((peer) => (
        <li key={peer.clientId} data-testid="collab-person" data-name={peer.name}>
          <Avatar name={peer.name} color={peer.color} title={peer.name} />
        </li>
      ))}
      {peers.length > shown.length && (
        <li className="pl-3 text-xs text-zinc-600 dark:text-zinc-300">
          +{peers.length - shown.length}
        </li>
      )}
    </ul>
  );
}
