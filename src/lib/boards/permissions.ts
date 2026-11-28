/**
 * Who may do what on a saved board. These rules are written down three times and must agree:
 * here (so the screens only offer what is allowed), in the database (row level security, see
 * supabase/migrations) and in the sync server (server/permissions.js). The database and the server
 * are the ones that really enforce them; the screens only follow.
 */

export const ROLES = ["owner", "editor", "viewer"] as const;
export type Role = (typeof ROLES)[number];

/** The roles an invite link can give: nobody is invited as an owner. */
export type InviteRole = Exclude<Role, "owner">;

export type BoardAction =
  "view" | "edit" | "setThumbnail" | "rename" | "delete" | "invite" | "manageMembers" | "leave";

const ALLOWED: Record<BoardAction, readonly Role[]> = {
  view: ["owner", "editor", "viewer"],
  edit: ["owner", "editor"],
  setThumbnail: ["owner", "editor"],
  rename: ["owner"],
  delete: ["owner"],
  invite: ["owner"],
  manageMembers: ["owner"],
  // the owner does not leave, they delete the board
  leave: ["editor", "viewer"],
};

/** May somebody with this role (null: not on the board) do this? */
export function can(role: Role | null, action: BoardAction): boolean {
  return role !== null && ALLOWED[action].includes(role);
}

/**
 * May `actor` switch a member from `target` to `next`? Only the owner changes roles, only between
 * editor and viewer: nobody becomes an owner and the owner's own role never changes.
 */
export function canChangeRole(actor: Role | null, target: Role, next: Role): boolean {
  return can(actor, "manageMembers") && target !== "owner" && next !== "owner";
}

/**
 * May `actor` take `targetId` off the board? The owner removes anybody else; everybody else can only
 * remove themselves (leave), and the owner can not do that either.
 */
export function canRemoveMember(
  actor: Role | null,
  actorId: string,
  targetId: string,
  targetRole: Role,
): boolean {
  if (actor === null || targetRole === "owner") return false;
  if (actorId === targetId) return true;
  return can(actor, "manageMembers");
}

export function parseRole(value: unknown): Role | null {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value)
    ? (value as Role)
    : null;
}

export function isInviteRole(value: unknown): value is InviteRole {
  return value === "editor" || value === "viewer";
}

const RANK: Record<Role, number> = { viewer: 0, editor: 1, owner: 2 };

/** Whichever of the two has more rights (null counts as none). */
export function strongest(a: Role | null, b: Role | null): Role | null {
  if (a === null) return b;
  if (b === null) return a;
  return RANK[a] >= RANK[b] ? a : b;
}

const LABELS: Record<Role, string> = { owner: "Owner", editor: "Can edit", viewer: "Can view" };

/** The name of a role as shown to people. */
export function roleLabel(role: Role): string {
  return LABELS[role];
}
