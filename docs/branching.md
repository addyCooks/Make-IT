# Branching (Phase 9)

Branches work like Git branches, but for a drawing: **fork** the board to try an idea on a copy, **compare** the copy
with the original, **merge** it back, and keep named **snapshots** to return to. Everything is kept in this browser
(IndexedDB), on the personal board. No account is needed.

## What you get

- **The branch button** (top left, next to the theme button) shows the branch that is open. Its menu lists every
  branch ("from main" says where a branch came from) and has: New branch, Rename, Compare, Merge into parent,
  Snapshots, Delete.
- **Fork** makes a copy of the board as it is now, remembers its parent and the moment it was forked, and opens it.
  Names are 1 to 40 letters and unique (capital letters do not count: "Main" and "main" are the same name).
- **Switching** saves the branch you leave and shows the other one. Undo does not reach across branches.
- **Compare** shows two branches side by side in the same frame (so everything sits in the same place on both).
  The left one is the starting point, the right one is compared to it. Outlines: **green** = added, **red**
  (dashed) = removed, **yellow** = changed (on both sides, each where it is). Below the pictures, one line per
  change: "Rectangle moved, restyled".
- **Merge** brings what the open branch changed into its parent. If both changed the same element, the merge
  window lists each conflict with both versions drawn and a "Keep mine / Keep theirs" choice ("mine" is the
  parent, "theirs" is the branch). The Merge button waits until every conflict has a choice. A snapshot of the
  parent called "Before merging <branch>" is saved first, so a merge can always be taken back.
- **Snapshots** are named copies of the open branch ("v1 - first idea"). Restoring one replaces the board on
  screen as one step, so Ctrl+Z gives the board back as it was.
- **Delete** asks first. The main board can not be deleted, and neither can a branch that has branches of its own.

Branches are hidden in quick rooms and on saved boards (see "What is not done" below).

## How a branch is stored

All of it goes through the same storage as the autosave (`BoardStorage`, backed by IndexedDB):

| Key              | Holds                                                                               |
| ---------------- | ----------------------------------------------------------------------------------- |
| `current`        | the main board, exactly as before Phase 9 (so nobody's old board is lost)           |
| `branch:<id>`    | another branch's board, as `.makeit` text                                           |
| `base:<id>`      | the fork point: the parent's board at the moment of the fork (or of the last merge) |
| `branches`       | the list: `{ active, branches: [{ id, name, parentId, createdAt }] }`               |
| `snapshots:<id>` | that branch's snapshots (name, time, `.makeit` text)                                |

The list is written last when forking, so a fork that is interrupted leaves no half-made branch in the menu. A
damaged list falls back to "main only" rather than refusing to open the board.

## The diff

`src/lib/branching/diff.ts`. Two scenes are compared **by element id**: only in B = added, only in A = removed,
same id but different content = changed. A deleted element counts as absent. The order of the layers is not part of
the comparison. A changed element says what changed (moved, resized, rotated, restyled, text, reshaped, regrouped,
reconnected, edited) so the list can read like a sentence.

**Why content and not version numbers.** The plan said "use ids and version numbers". But since Phase 7 an
element's `version` is a counter that each browser keeps for itself (it is not stored in the shared Yjs document),
so two copies of a board can reach the same number by different edits, or different numbers with the same drawing.
Content is the only thing that is always true, so the diff compares the fields of an element and ignores
`version`. Ids still do the matching.

## The merge

`src/lib/branching/merge.ts` is a three-way merge: it needs the fork point (the **base**), the parent now
(**mine**) and the branch now (**theirs**). For each element id:

| Situation                                  | Result                                              |
| ------------------------------------------ | --------------------------------------------------- |
| mine and theirs are the same               | keep it                                             |
| only the branch changed it (mine = base)   | take the branch's version (added, removed, changed) |
| only the parent changed it (theirs = base) | keep the parent's                                   |
| both changed it differently                | **conflict**: ask                                   |

Conflicts have three kinds: changed on both sides, removed on one side and changed on the other, and added on both
sides with different content.
Until a choice is made a conflict keeps the parent's version. The parent's layer order is kept; elements that only
the branch has come after, in the branch's order.

After a merge the fork point moves to the branch as it was merged. That way merging the same branch again later
brings in only what it changed since, and does not undo what the parent changed in between.

## Tests

- **Unit** (87 tests in `src/lib/branching`, 34 in `src/store/branchStore.test.ts`): the diff, the three-way merge
  (every row of the table, every conflict kind, both choices, and rules that must always hold, checked on random boards of 400 elements), the storage of branches
  and snapshots (including damaged data), the compare outlines, and the store that ties them to the board on screen.
- **End to end** (`e2e/branches.spec.ts`, 9 tests): fork, edit, switch (the main board is untouched, the open
  branch comes back after a reload); names are checked; compare shows green, red and yellow (the test counts pixels
  of each colour on each side); a merge with a conflict needs a choice, and both choices work; a merge without
  conflicts needs none and saves the "Before merging" snapshot; snapshots can be saved, restored (and the restore
  undone) and deleted; a branch can be renamed and deleted.

## What is not done (on purpose, for now)

- **Only the personal board has branches.** You answered this at the start of the phase: branches live in this
  browser. Saved boards and quick rooms have none yet. Branches also do not travel with a `.makeit` file: saving to a
  file saves the board that is open.
- **No history graph.** The menu is a list ("from main"), not a picture of the tree.
- **No partial merge.** A merge takes everything that has no conflict. Picking single changes is not possible; the
  way to keep only some of it is to make a new branch, or to restore the snapshot saved before the merge.
- **A change of layer order on its own is not merged** (the parent's order stays).
- Branch data lives in this browser only: clearing the site's data removes it.
