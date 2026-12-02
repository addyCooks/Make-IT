"use client";

import { Fragment } from "react";
import { SHORTCUT_GROUPS } from "@/lib/tools/shortcutHelp";
import { useUiStore } from "@/store/uiStore";
import { Modal } from "./menu/Modal";

/** One key cap. */
function Key({ children }: { children: string }) {
  return (
    <kbd className="rounded-md border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-mono text-xs text-zinc-800 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100">
      {children}
    </kbd>
  );
}

/** "Keyboard shortcuts": every key the board understands, in groups. Press ? or Esc to put it away. */
export function ShortcutsDialog() {
  const close = useUiStore((state) => state.closeDialog);

  return (
    <Modal title="Keyboard shortcuts" testId="shortcuts-dialog" wide onClose={close}>
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h3 className="mb-1.5 text-sm font-semibold">{group.title}</h3>
            <ul className="flex flex-col gap-1.5">
              {group.items.map((item) => (
                <li key={item.label} className="flex items-start justify-between gap-3 text-sm">
                  <span>{item.label}</span>
                  <span className="flex shrink-0 flex-wrap items-center justify-end gap-x-1.5 gap-y-1">
                    {item.keys.map((combination, index) => (
                      <Fragment key={combination.join("+")}>
                        {index > 0 && (
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">or</span>
                        )}
                        <span className="flex items-center gap-0.5">
                          {combination.map((cap, position) => (
                            <Fragment key={`${cap}-${position}`}>
                              {position > 0 && (
                                <span className="text-xs text-zinc-500 dark:text-zinc-400">+</span>
                              )}
                              <Key>{cap}</Key>
                            </Fragment>
                          ))}
                        </span>
                      </Fragment>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-between gap-3">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">On a Mac, Ctrl means Cmd.</p>
        <button
          type="button"
          data-testid="shortcuts-close"
          onClick={close}
          className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:hover:bg-zinc-800"
        >
          Close
        </button>
      </div>
    </Modal>
  );
}
