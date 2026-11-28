"use client";

import { useUiStore } from "@/store/uiStore";
import { BranchNameDialog } from "./BranchNameDialog";
import { CompareDialog } from "./CompareDialog";
import { DeleteBranchDialog } from "./DeleteBranchDialog";
import { MergeDialog } from "./MergeDialog";
import { SnapshotsDialog } from "./SnapshotsDialog";

/** Whichever branch dialog is open (none, most of the time). */
export function BranchDialogs() {
  const dialog = useUiStore((state) => state.dialog);
  switch (dialog) {
    case "fork":
      return <BranchNameDialog mode="fork" />;
    case "rename-branch":
      return <BranchNameDialog mode="rename" />;
    case "delete-branch":
      return <DeleteBranchDialog />;
    case "compare":
      return <CompareDialog />;
    case "merge":
      return <MergeDialog />;
    case "snapshots":
      return <SnapshotsDialog />;
    default:
      return null;
  }
}
