"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useBranchStore } from "@/store/branchStore";
import { useMessageStore } from "@/store/messageStore";
import { useUiStore } from "@/store/uiStore";
import { Modal } from "../menu/Modal";
import { errorClass, fieldClass, mutedClass, primaryButton, secondaryButton } from "./styles";

/**
 * Asks for a branch name: for a new branch (a copy of the board as it is now, which is then opened) or
 * to rename the open one. A name that is empty, too long or already used is explained and asked again.
 */
export function BranchNameDialog({ mode }: { mode: "fork" | "rename" }) {
  const close = useUiStore((state) => state.closeDialog);
  const { branches, activeId, error } = useBranchStore();
  const active = branches.find((branch) => branch.id === activeId) ?? branches[0];
  const [name, setName] = useState(mode === "rename" ? active.name : "");

  // an old problem is not shown again, and this dialog's own problems do not outlive it
  useEffect(() => {
    useBranchStore.getState().clearError();
    return () => useBranchStore.getState().clearError();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const store = useBranchStore.getState();
    if (mode === "fork") {
      const made = await store.fork(name);
      if (!made) return;
      useMessageStore.getState().show({
        kind: "info",
        text: `Branch “${made.name}” is open: a copy of “${active.name}”.`,
      });
    } else if (!(await store.rename(active.id, name))) {
      return;
    }
    close();
  }

  return (
    <Modal
      title={mode === "fork" ? "New branch" : "Rename branch"}
      testId="branch-name-dialog"
      onClose={close}
    >
      <form onSubmit={(event) => void submit(event)}>
        {mode === "fork" && (
          <p className={`mb-3 ${mutedClass}`}>
            Makes a copy of “{active.name}” as it is now and opens it. Try your idea there; later
            you can compare the two and merge the copy back.
          </p>
        )}
        <label className="mb-1 block text-sm font-medium" htmlFor="branch-name-input">
          Branch name
        </label>
        <input
          id="branch-name-input"
          data-testid="branch-name-input"
          autoFocus
          autoComplete="off"
          value={name}
          placeholder="for example: new layout"
          onChange={(event) => setName(event.target.value)}
          className={fieldClass}
        />
        {error && (
          <p role="alert" data-testid="branch-name-error" className={errorClass}>
            {error}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={secondaryButton} onClick={close}>
            Cancel
          </button>
          <button type="submit" data-testid="branch-name-submit" className={primaryButton}>
            {mode === "fork" ? "Create branch" : "Rename"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
