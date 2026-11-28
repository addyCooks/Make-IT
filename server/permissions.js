/**
 * What a role may do on a saved board, as far as the sync server is concerned. It must agree with
 * src/lib/boards/permissions.ts and with the database rules (supabase/migrations).
 *
 * @param {string | null | undefined} role  "owner", "editor", "viewer" or nothing
 */
export function roleCanEdit(role) {
  return role === "owner" || role === "editor";
}
