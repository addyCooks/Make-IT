"use client";

import { useEffect, useMemo, useState } from "react";
import { describeChange, diffIsEmpty, diffScenes } from "@/lib/branching/diff";
import {
  CHANGE_COLORS,
  comparisonBounds,
  countHighlights,
  highlightBoxes,
  type ChangeKind,
} from "@/lib/branching/highlights";
import type { SceneElement } from "@/lib/elements/types";
import { useBranchStore } from "@/store/branchStore";
import { useUiStore } from "@/store/uiStore";
import { Modal } from "../menu/Modal";
import { ComparePicture } from "./ComparePicture";
import { errorClass, fieldClass, mutedClass, secondaryButton } from "./styles";

const KINDS: { kind: ChangeKind; word: string }[] = [
  { kind: "added", word: "added" },
  { kind: "removed", word: "removed" },
  { kind: "changed", word: "changed" },
];

const live = (elements: readonly SceneElement[]) =>
  elements.filter((element) => !element.isDeleted);
/** The same empty list every time, so a picture with nothing in it is not drawn again for nothing. */
const NOTHING: SceneElement[] = [];

interface Loaded {
  key: string;
  left: SceneElement[];
  right: SceneElement[];
}

/**
 * Two branches side by side. The one on the left is the starting point and the one on the right is
 * compared to it: what the right one added is outlined in green, what it removed (still drawn on the
 * left) in red, and what it changed in yellow, on both sides. Both pictures use the same frame, so
 * everything is in the same place on both.
 */
export function CompareDialog() {
  const close = useUiStore((state) => state.closeDialog);
  const { branches, activeId, error } = useBranchStore();
  const active = branches.find((branch) => branch.id === activeId) ?? branches[0];
  const [leftId, setLeftId] = useState(
    active.parentId ?? branches.find((branch) => branch.id !== active.id)?.id ?? active.id,
  );
  const [rightId, setRightId] = useState(active.id);
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  const key = `${leftId}|${rightId}`;
  useEffect(() => {
    let stale = false;
    void useBranchStore
      .getState()
      .compare(leftId, rightId)
      .then((boards) => {
        if (!stale && boards) {
          setLoaded({ key: `${leftId}|${rightId}`, left: live(boards.a), right: live(boards.b) });
        }
      });
    return () => {
      stale = true;
      useBranchStore.getState().clearError();
    };
  }, [leftId, rightId]);

  const boards = loaded?.key === key ? loaded : null; // never the pictures of the branches that were chosen before
  const diff = useMemo(() => (boards ? diffScenes(boards.left, boards.right) : null), [boards]);
  const bounds = useMemo(
    () => (boards ? comparisonBounds(boards.left, boards.right) : null),
    [boards],
  );
  const leftBoxes = useMemo(() => (diff ? highlightBoxes(diff, "left") : []), [diff]);
  const rightBoxes = useMemo(() => (diff ? highlightBoxes(diff, "right") : []), [diff]);
  const counts = diff ? countHighlights(diff) : { added: 0, removed: 0, changed: 0 };

  const changes = diff
    ? [
        ...diff.added.map((element) => ({
          kind: "added" as const,
          text: describeChange({ kind: "added", element }),
        })),
        ...diff.removed.map((element) => ({
          kind: "removed" as const,
          text: describeChange({ kind: "removed", element }),
        })),
        ...diff.changed.map((change) => ({
          kind: "changed" as const,
          text: describeChange({ kind: "changed", element: change.after, fields: change.fields }),
        })),
      ]
    : [];

  const nameOf = (id: string) => branches.find((branch) => branch.id === id)?.name ?? id;
  const renderSide = (
    which: "left" | "right",
    value: string,
    onChange: (id: string) => void,
    elements: SceneElement[],
    boxes: typeof leftBoxes,
  ) => (
    <div className="min-w-0">
      <label className="mb-1 block text-sm font-medium" htmlFor={`compare-${which}-select`}>
        {which === "left" ? "Starting point" : "Compared to it"}
      </label>
      <select
        id={`compare-${which}-select`}
        data-testid={`compare-${which}-select`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`mb-2 ${fieldClass}`}
      >
        {branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
          </option>
        ))}
      </select>
      <ComparePicture
        testId={`compare-${which}`}
        label={`The board of “${nameOf(value)}”`}
        elements={elements}
        highlights={boxes}
        bounds={bounds}
      />
    </div>
  );

  return (
    <Modal title="Compare branches" testId="compare-dialog" wide onClose={close}>
      <div className="grid gap-4 sm:grid-cols-2">
        {renderSide("left", leftId, setLeftId, boards?.left ?? NOTHING, leftBoxes)}
        {renderSide("right", rightId, setRightId, boards?.right ?? NOTHING, rightBoxes)}
      </div>

      <div
        data-testid="compare-summary"
        data-added={counts.added}
        data-removed={counts.removed}
        data-changed={counts.changed}
        className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"
      >
        {KINDS.map(({ kind, word }) => (
          <span key={kind} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block size-3 rounded-sm"
              style={{ backgroundColor: CHANGE_COLORS[kind] }}
            />
            {counts[kind]} {word}
          </span>
        ))}
      </div>

      {error && (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      )}
      {diff && diffIsEmpty(diff) && (
        <p data-testid="compare-same" className={`mt-3 ${mutedClass}`}>
          These two boards have the same elements: nothing was added, removed or changed.
        </p>
      )}
      {changes.length > 0 && (
        <ul className="mt-3 max-h-32 overflow-y-auto text-sm">
          {changes.map((change, index) => (
            <li
              key={index}
              data-testid="compare-change"
              data-kind={change.kind}
              className="flex items-center gap-2 py-0.5"
            >
              <span
                aria-hidden="true"
                className="inline-block size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: CHANGE_COLORS[change.kind] }}
              />
              {change.text}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          data-testid="compare-close"
          className={secondaryButton}
          onClick={close}
        >
          Close
        </button>
      </div>
    </Modal>
  );
}
