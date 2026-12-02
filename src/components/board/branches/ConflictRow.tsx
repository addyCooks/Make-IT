"use client";

import { useMemo } from "react";
import { elementLabel } from "@/lib/branching/diff";
import { comparisonBounds } from "@/lib/branching/highlights";
import type { Choice, Conflict, ConflictKind } from "@/lib/branching/merge";
import type { SceneElement } from "@/lib/elements/types";
import { ComparePicture } from "./ComparePicture";

const WHAT_HAPPENED: Record<ConflictKind, string> = {
  "changed-both": "Changed on both sides",
  "deleted-vs-changed": "Removed on one side, changed on the other",
  "added-both": "Added on both sides, and they are not the same",
};

const NONE: SceneElement[] = [];

function Version({
  choice,
  value,
  onChoose,
  element,
  bounds,
  title,
  who,
  conflictId,
}: {
  choice: Choice | undefined;
  value: Choice;
  onChoose: (choice: Choice) => void;
  element: SceneElement | null;
  bounds: ReturnType<typeof comparisonBounds>;
  title: string;
  who: string;
  conflictId: string;
}) {
  const elements = useMemo(() => (element ? [element] : NONE), [element]);
  return (
    <label
      className={`block cursor-pointer rounded-lg border p-2 ${
        choice === value
          ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950"
          : "border-zinc-200 dark:border-zinc-700"
      }`}
    >
      <ComparePicture
        testId={`conflict-picture-${value}`}
        label={`${title}: ${element ? elementLabel(element) : "removed"}`}
        elements={elements}
        bounds={bounds}
        className="h-24"
      />
      <span className="mt-2 flex items-center gap-2 text-sm">
        <input
          type="radio"
          name={`conflict-${conflictId}`}
          data-testid={`conflict-${value}`}
          checked={choice === value}
          onChange={() => onChoose(value)}
          className="accent-indigo-500"
        />
        <span>
          <strong>{title}</strong>
          <span className="text-zinc-500 dark:text-zinc-400">
            {" "}
            — {element ? `as it is on ${who}` : `removed on ${who}`}
          </span>
        </span>
      </span>
    </label>
  );
}

/**
 * One element that both branches changed: shows both versions and asks which one to keep. (Until one
 * is picked, the version already in the parent stays.)
 */
export function ConflictRow({
  conflict,
  choice,
  onChoose,
  parentName,
  branchName,
}: {
  conflict: Conflict;
  choice: Choice | undefined;
  onChoose: (choice: Choice) => void;
  parentName: string;
  branchName: string;
}) {
  const label = elementLabel((conflict.mine ?? conflict.theirs ?? conflict.base)!);
  // both versions in the same frame, so the difference can be seen by eye
  const bounds = useMemo(
    () =>
      comparisonBounds(
        [conflict.mine, conflict.theirs].filter((element): element is SceneElement => !!element),
        [],
      ),
    [conflict],
  );

  return (
    <li data-testid="conflict-row" data-conflict-kind={conflict.kind} className="py-3">
      <p className="mb-2 text-sm">
        <strong>{label}</strong>
        <span className="text-zinc-500 dark:text-zinc-400"> — {WHAT_HAPPENED[conflict.kind]}</span>
        {choice === undefined && (
          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900 dark:bg-amber-900 dark:text-amber-100">
            choose one
          </span>
        )}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Version
          choice={choice}
          value="mine"
          onChoose={onChoose}
          element={conflict.mine}
          bounds={bounds}
          title="Keep mine"
          who={parentName}
          conflictId={conflict.id}
        />
        <Version
          choice={choice}
          value="theirs"
          onChoose={onChoose}
          element={conflict.theirs}
          bounds={bounds}
          title="Keep theirs"
          who={branchName}
          conflictId={conflict.id}
        />
      </div>
    </li>
  );
}
