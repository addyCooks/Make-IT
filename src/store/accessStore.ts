import { create } from "zustand";
import { can, type Role } from "@/lib/boards/permissions";

interface AccessState {
  /**
   * What the signed-in person may do on the board that is on screen. Null means the board has no roles
   * (it is only yours, or a quick room that anybody with the link may draw on): everything is allowed.
   */
  role: Role | null;
}

interface AccessActions {
  setRole: (role: Role | null) => void;
}

export const initialAccessState: AccessState = { role: null };

export const useAccessStore = create<AccessState & AccessActions>((set) => ({
  ...initialAccessState,
  setRole: (role) => set({ role }),
}));

/**
 * May the board on screen be changed right now? A viewer can look and move around but nothing they do
 * changes the board, on their screen or for anybody else (the sync server drops their changes too).
 */
export function canEditNow(): boolean {
  const { role } = useAccessStore.getState();
  return role === null || can(role, "edit");
}
