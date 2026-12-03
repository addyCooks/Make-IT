"use client";

import { smallPrimaryPill } from "@/components/landing/styles";
import { AppBar } from "./AppBar";

/** The top bar of "My boards": the shared bar, with the main button that makes a new board. */
export function DashboardBar({
  name,
  creating,
  onCreate,
  onSignOut,
}: {
  name: string;
  creating: boolean;
  onCreate: () => void;
  onSignOut: () => void;
}) {
  return (
    <AppBar
      name={name}
      onSignOut={onSignOut}
      action={
        <button
          type="button"
          data-testid="new-board"
          disabled={creating}
          onClick={onCreate}
          className={`${smallPrimaryPill} disabled:opacity-60`}
        >
          {creating ? "Creating…" : "New board"}
        </button>
      }
    />
  );
}
