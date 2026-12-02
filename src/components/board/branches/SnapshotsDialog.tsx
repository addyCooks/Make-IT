"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Snapshot } from "@/lib/branching/branches";
import { useBranchStore } from "@/store/branchStore";
import { useMessageStore } from "@/store/messageStore";
import { useUiStore } from "@/store/uiStore";
import { Modal } from "../menu/Modal";
import { errorClass, fieldClass, mutedClass, primaryButton, secondaryButton } from "./styles";

const liveCount = (snapshot: Snapshot) =>
  snapshot.elements.filter((element) => !element.isDeleted).length;

/**
 * Named copies of the open branch ("v1 - first idea") that can be brought back. Restoring puts the
 * snapshot on the board as one step, so Ctrl+Z gives the board back as it was.
 */
export function SnapshotsDialog() {
  const close = useUiStore((state) => state.closeDialog);
  const { branches, activeId, error } = useBranchStore();
  const active = branches.find((branch) => branch.id === activeId) ?? branches[0];
  const [snapshots, setSnapshots] = useState<Snapshot[] | null>(null);
  const [name, setName] = useState("");
  const [restoring, setRestoring] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setSnapshots(await useBranchStore.getState().snapshots());
  }, []);
  useEffect(() => {
    let stale = false;
    void useBranchStore
      .getState()
      .snapshots()
      .then((list) => {
        if (!stale) setSnapshots(list);
      });
    return () => {
      stale = true;
      useBranchStore.getState().clearError();
    };
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (await useBranchStore.getState().saveSnapshot(name)) {
      setName("");
      await reload();
    }
  }

  function restore(snapshot: Snapshot) {
    useBranchStore.getState().restoreSnapshot(snapshot);
    useMessageStore.getState().show({
      kind: "info",
      text: `Brought back “${snapshot.name}”. Ctrl+Z puts the board back as it was.`,
    });
    close();
  }

  async function remove(snapshot: Snapshot) {
    await useBranchStore.getState().deleteSnapshot(snapshot.id);
    await reload();
  }

  return (
    <Modal title={`Snapshots of “${active.name}”`} testId="snapshots-dialog" onClose={close}>
      <form onSubmit={(event) => void save(event)} className="mb-4">
        <label className="mb-1 block text-sm font-medium" htmlFor="snapshot-name-input">
          Save the board as it is now
        </label>
        <div className="flex gap-2">
          <input
            id="snapshot-name-input"
            data-testid="snapshot-name-input"
            autoFocus
            autoComplete="off"
            value={name}
            placeholder="for example: v1 - first idea"
            onChange={(event) => setName(event.target.value)}
            className={fieldClass}
          />
          <button type="submit" data-testid="snapshot-save" className={primaryButton}>
            Save
          </button>
        </div>
        {error && (
          <p role="alert" data-testid="snapshot-error" className={errorClass}>
            {error}
          </p>
        )}
      </form>

      {snapshots?.length === 0 && (
        <p data-testid="snapshots-empty" className={mutedClass}>
          No snapshots yet.
        </p>
      )}
      <ul className="max-h-72 divide-y divide-zinc-200 overflow-y-auto dark:divide-zinc-700">
        {[...(snapshots ?? [])].reverse().map((snapshot) => (
          <li
            key={snapshot.id}
            data-testid="snapshot-row"
            data-name={snapshot.name}
            className="flex flex-wrap items-center justify-between gap-2 py-2"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{snapshot.name}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {new Date(snapshot.createdAt).toLocaleString()} · {liveCount(snapshot)} elements
              </p>
            </div>
            {restoring === snapshot.id ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Replace the board on screen?
                </span>
                <button
                  type="button"
                  data-testid="snapshot-restore-confirm"
                  className={primaryButton}
                  onClick={() => restore(snapshot)}
                >
                  Restore
                </button>
                <button
                  type="button"
                  data-testid="snapshot-restore-cancel"
                  className={secondaryButton}
                  onClick={() => setRestoring(null)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  data-testid="snapshot-restore"
                  className={secondaryButton}
                  onClick={() => setRestoring(snapshot.id)}
                >
                  Restore…
                </button>
                <button
                  type="button"
                  data-testid="snapshot-delete"
                  aria-label={`Delete the snapshot ${snapshot.name}`}
                  className={`${secondaryButton} text-red-600 dark:text-red-400`}
                  onClick={() => void remove(snapshot)}
                >
                  Delete
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          data-testid="snapshots-close"
          className={secondaryButton}
          onClick={close}
        >
          Close
        </button>
      </div>
    </Modal>
  );
}
