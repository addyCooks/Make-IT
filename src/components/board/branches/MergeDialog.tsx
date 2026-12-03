"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader } from "@/components/loader/Loader";
import { mergeScenes, type Choice } from "@/lib/branching/merge";
import { useBranchStore, type MergeInfo } from "@/store/branchStore";
import { useMessageStore } from "@/store/messageStore";
import { useUiStore } from "@/store/uiStore";
import { Modal } from "../menu/Modal";
import { ConflictRow } from "./ConflictRow";
import { errorClass, mutedClass, primaryButton, secondaryButton } from "./styles";

/**
 * Merges the open branch back into the branch it was made from. Whatever only the branch changed is
 * brought in; where both changed the same element, each conflict has a "keep mine / keep theirs" choice
 * ("mine" is the parent, "theirs" is this branch). A snapshot of the parent is saved first.
 */
export function MergeDialog() {
  const close = useUiStore((state) => state.closeDialog);
  const { activeId, error } = useBranchStore();
  // undefined while it is being read, null when it could not be (the error says why)
  const [info, setInfo] = useState<MergeInfo | null | undefined>(undefined);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [merging, setMerging] = useState(false);

  useEffect(() => {
    let stale = false;
    void useBranchStore
      .getState()
      .mergeInfo(activeId)
      .then((next) => {
        if (!stale) setInfo(next);
      });
    return () => {
      stale = true;
      useBranchStore.getState().clearError();
    };
  }, [activeId]);

  const result = useMemo(() => (info ? mergeScenes(info, choices) : null), [info, choices]);
  const brought = result ? result.stats.added + result.stats.removed + result.stats.changed : 0;
  const nothingToMerge = !!result && brought === 0 && result.conflicts.length === 0;
  const waiting = result?.unresolved.length ?? 0;

  async function merge() {
    if (!info || !result) return;
    setMerging(true);
    const done = await useBranchStore.getState().applyMerge(info.branch.id, result.merged);
    setMerging(false);
    if (!done) return;
    useMessageStore.getState().show({
      kind: "info",
      text: `Merged “${info.branch.name}” into “${info.parent.name}”. A snapshot of “${info.parent.name}” from before is saved, in case you want it back.`,
    });
    close();
  }

  return (
    <Modal
      title={info ? `Merge “${info.branch.name}” into “${info.parent.name}”` : "Merge"}
      testId="merge-dialog"
      wide
      onClose={close}
    >
      {info === undefined && (
        <div className="flex justify-center py-6">
          <Loader label="Reading the two boards…" size="sm" />
        </div>
      )}
      {error && (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      )}

      {info && result && (
        <>
          <p className={`mb-3 ${mutedClass}`}>
            What “{info.branch.name}” changed since it was made is brought into “{info.parent.name}
            ”. What only “{info.parent.name}” changed stays as it is.
          </p>
          <p
            data-testid="merge-summary"
            data-added={result.stats.added}
            data-removed={result.stats.removed}
            data-changed={result.stats.changed}
            data-conflicts={result.conflicts.length}
            className="mb-2 text-sm"
          >
            Coming in without a conflict: {result.stats.added} added, {result.stats.removed}{" "}
            removed, {result.stats.changed} changed.
          </p>

          {nothingToMerge && (
            <p data-testid="merge-nothing" className={mutedClass}>
              Nothing to merge: “{info.branch.name}” has no changes that “{info.parent.name}” does
              not have already.
            </p>
          )}

          {result.conflicts.length > 0 && (
            <>
              <h3 className="mt-3 text-sm font-semibold">
                {result.conflicts.length} {result.conflicts.length === 1 ? "conflict" : "conflicts"}
                : the same element was changed on both sides
              </h3>
              <ul className="max-h-80 divide-y divide-zinc-200 overflow-y-auto dark:divide-zinc-700">
                {result.conflicts.map((conflict) => (
                  <ConflictRow
                    key={conflict.id}
                    conflict={conflict}
                    choice={choices[conflict.id]}
                    onChoose={(choice) =>
                      setChoices((current) => ({ ...current, [conflict.id]: choice }))
                    }
                    parentName={info.parent.name}
                    branchName={info.branch.name}
                  />
                ))}
              </ul>
            </>
          )}
          {waiting > 0 && (
            <p data-testid="merge-unresolved" className={errorClass}>
              {waiting === 1
                ? "1 conflict still needs a choice."
                : `${waiting} conflicts still need a choice.`}
            </p>
          )}
        </>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          data-testid="merge-cancel"
          className={secondaryButton}
          onClick={close}
        >
          Cancel
        </button>
        <button
          type="button"
          data-testid="merge-confirm"
          className={primaryButton}
          disabled={!result || nothingToMerge || waiting > 0 || merging}
          onClick={() => void merge()}
        >
          Merge
        </button>
      </div>
    </Modal>
  );
}
