"use client";

import { useRef, useState, type ReactNode } from "react";
import { useUiStore } from "@/store/uiStore";
import { useMenuKeys } from "../useMenuKeys";
import { exportableElements, importBoardFile, saveBoardFile } from "./exportActions";

const itemClass =
  "flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-zinc-800 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-zinc-100 dark:hover:bg-zinc-800";

function Item({
  testId,
  onClick,
  children,
}: {
  testId: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      data-testid={testId}
      className={itemClass}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/**
 * The menu at the top left: open a .makeit file, save to a file, export an image and clear the board.
 * (Opening a file is a hidden file input that the "Open" item clicks.)
 */
export function Menu({
  getScreenSize,
}: {
  getScreenSize: () => { width: number; height: number };
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const openDialog = useUiStore((state) => state.openDialog);

  const { closeMenu } = useMenuKeys(open, setOpen, rootRef);

  const choose = (action: () => void) => () => {
    closeMenu();
    action();
  };

  // a plain function, so the ref is only read when the item is clicked
  function pickFile() {
    closeMenu();
    fileRef.current?.click();
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        data-testid="menu-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Menu"
        title="Menu"
        onClick={() => setOpen((value) => !value)}
        className="flex size-10 items-center justify-center rounded-xl border border-zinc-300 bg-white/90 text-zinc-700 shadow-sm backdrop-blur hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-200 dark:hover:bg-zinc-800"
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          data-testid="menu"
          className="motion-pop absolute top-12 left-0 z-30 max-h-[calc(100dvh-4.5rem)] w-56 origin-top-left overflow-y-auto rounded-xl border border-zinc-300 bg-white p-1.5 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
        >
          <Item testId="menu-open" onClick={pickFile}>
            Open file…
          </Item>
          <Item
            testId="menu-save"
            onClick={choose(() => saveBoardFile(exportableElements(false), false))}
          >
            Save to file
          </Item>
          <Item testId="menu-export" onClick={choose(() => openDialog("export"))}>
            Export image…
          </Item>
          <Item testId="menu-shortcuts" onClick={choose(() => openDialog("shortcuts"))}>
            Keyboard shortcuts…
          </Item>
          <div className="my-1 border-t border-zinc-200 dark:border-zinc-700" />
          <Item testId="menu-clear" onClick={choose(() => openDialog("clear"))}>
            Clear canvas…
          </Item>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept=".makeit,.rea,.json,application/json"
        data-testid="import-input"
        className="hidden"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // so the same file can be chosen again
          if (file) void importBoardFile(file, getScreenSize());
        }}
      />
    </div>
  );
}
