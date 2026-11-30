"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MAIN_ID } from "@/lib/branching/branches";
import { useBranchStore } from "@/store/branchStore";
import { useMessageStore } from "@/store/messageStore";
import { useUiStore, type Dialog } from "@/store/uiStore";

const itemClass =
  "flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm text-zinc-800 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent dark:text-zinc-100 dark:hover:bg-zinc-800";

function Action({
  testId,
  disabled,
  title,
  onClick,
  children,
}: {
  testId: string;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      data-testid={testId}
      disabled={disabled}
      title={title}
      className={itemClass}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/**
 * The branch switcher at the top left: it shows the branch that is open, and its menu lists every
 * branch of the board and the things to do with branches (fork, rename, compare, merge, snapshots,
 * delete). Only for the board that lives in this browser.
 */
export function BranchButton() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { ready, branches, activeId } = useBranchStore();
  const dialog = useUiStore((state) => state.dialog);
  const openDialog = useUiStore((state) => state.openDialog);
  const error = useBranchStore((state) => state.error);

  const active = branches.find((branch) => branch.id === activeId) ?? branches[0];
  const parent = branches.find((branch) => branch.id === active.parentId);
  const isMain = active.id === MAIN_ID;
  const hasChildren = branches.some((branch) => branch.parentId === active.id);

  // a problem that no dialog is showing (a switch that failed) becomes a message on the board
  useEffect(() => {
    const current = useBranchStore.getState().error;
    if (current && dialog === null) {
      useMessageStore.getState().show({ kind: "error", text: current, tag: "branches" });
      useBranchStore.getState().clearError();
    }
  }, [error, dialog]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const choose = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  const show = (name: Dialog) => choose(() => openDialog(name));

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        data-testid="branch-button"
        data-branch-name={active.name}
        disabled={!ready}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Branches: try an idea on a copy of the board"
        onClick={() => setOpen((value) => !value)}
        className="flex h-10 max-w-52 items-center gap-2 rounded-xl border border-zinc-300 bg-white/90 px-3 text-sm text-zinc-700 shadow-sm backdrop-blur hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-60 max-sm:w-10 max-sm:justify-center max-sm:px-0 dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-200 dark:hover:bg-zinc-800"
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="shrink-0"
        >
          <circle cx="6" cy="5" r="2" />
          <circle cx="6" cy="19" r="2" />
          <circle cx="18" cy="8" r="2" />
          <path d="M6 7v10M18 10c0 4-6 3-12 7" />
        </svg>
        <span className="truncate max-sm:sr-only">{active.name}</span>
      </button>

      {open && (
        <div
          role="menu"
          data-testid="branch-menu"
          className="absolute top-12 left-0 z-30 w-72 rounded-xl border border-zinc-300 bg-white p-1.5 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
        >
          <p className="px-3 pt-1 pb-1 text-xs font-medium text-zinc-500 uppercase dark:text-zinc-400">
            Branches
          </p>
          <div className="max-h-56 overflow-y-auto">
            {branches.map((branch) => {
              const from = branches.find((other) => other.id === branch.parentId);
              return (
                <button
                  key={branch.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={branch.id === active.id}
                  data-testid="branch-item"
                  data-branch-name={branch.name}
                  className={itemClass}
                  onClick={choose(() => void useBranchStore.getState().switchTo(branch.id))}
                >
                  <span className="truncate">
                    {branch.id === active.id ? "✓ " : ""}
                    {branch.name}
                  </span>
                  {from && <span className="shrink-0 text-xs text-zinc-500">from {from.name}</span>}
                </button>
              );
            })}
          </div>
          <div className="my-1 border-t border-zinc-200 dark:border-zinc-700" />
          <Action testId="branch-new" onClick={show("fork")}>
            New branch from “{active.name}”…
          </Action>
          <Action testId="branch-rename" disabled={isMain} onClick={show("rename-branch")}>
            Rename this branch…
          </Action>
          <Action testId="branch-compare" disabled={branches.length < 2} onClick={show("compare")}>
            Compare branches…
          </Action>
          <Action
            testId="branch-merge"
            disabled={!parent}
            title={parent ? undefined : "The main board has nothing to merge into"}
            onClick={show("merge")}
          >
            {parent ? `Merge into ${parent.name}…` : "Merge into parent…"}
          </Action>
          <Action testId="branch-snapshots" onClick={show("snapshots")}>
            Snapshots…
          </Action>
          <div className="my-1 border-t border-zinc-200 dark:border-zinc-700" />
          <Action
            testId="branch-delete"
            disabled={isMain || hasChildren}
            title={
              isMain
                ? "The main board can not be deleted"
                : hasChildren
                  ? "This branch has branches of its own"
                  : undefined
            }
            onClick={show("delete-branch")}
          >
            Delete this branch…
          </Action>
        </div>
      )}
    </div>
  );
}
