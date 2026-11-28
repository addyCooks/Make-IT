"use client";

import { useEffect } from "react";
import { useBranchStore } from "@/store/branchStore";
import { useMessageStore } from "@/store/messageStore";
import { useUiStore } from "@/store/uiStore";
import { Modal } from "../menu/Modal";
import { dangerButton, errorClass, mutedClass, secondaryButton } from "./styles";

/** "Delete this branch?": asks first, because the branch's board and snapshots are gone for good. */
export function DeleteBranchDialog() {
  const close = useUiStore((state) => state.closeDialog);
  const { branches, activeId, error } = useBranchStore();
  const active = branches.find((branch) => branch.id === activeId) ?? branches[0];
  const parent = branches.find((branch) => branch.id === active.parentId);

  useEffect(() => {
    useBranchStore.getState().clearError();
    return () => useBranchStore.getState().clearError();
  }, []);

  async function confirm() {
    const removed = await useBranchStore.getState().remove(active.id);
    if (!removed) return;
    useMessageStore.getState().show({ kind: "info", text: `Deleted the branch “${active.name}”.` });
    close();
  }

  return (
    <Modal title={`Delete “${active.name}”?`} testId="delete-branch-dialog" onClose={close}>
      <p className={`mb-2 ${mutedClass}`}>
        The board of this branch and its snapshots are removed from this browser. This can not be
        undone.
      </p>
      <p className={`mb-4 ${mutedClass}`}>
        {parent ? `You will be taken to “${parent.name}”, which is not changed. ` : ""}Merge the
        branch first if you want to keep its work.
      </p>
      {error && (
        <p role="alert" className={`mb-3 ${errorClass}`}>
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          data-testid="delete-branch-cancel"
          className={secondaryButton}
          onClick={close}
        >
          Cancel
        </button>
        <button
          type="button"
          data-testid="delete-branch-confirm"
          className={dangerButton}
          onClick={() => void confirm()}
        >
          Delete branch
        </button>
      </div>
    </Modal>
  );
}
