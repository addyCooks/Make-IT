/** Where people go after signing in when nothing else was asked for. */
export const DEFAULT_NEXT = "/boards";

/**
 * A place on this website to go to after signing in. Anything that could lead to another website (a
 * full address, `//host`, backslashes, odd characters) is replaced by the dashboard, so a crafted link
 * can not use the login to send somebody somewhere else.
 */
export function safeNextPath(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_NEXT;
  if (!value.startsWith("/") || value.startsWith("//")) return DEFAULT_NEXT;
  if (/[\\\u0000- \u007f]/.test(value)) return DEFAULT_NEXT;
  return value;
}

/** The address the login provider sends people back to (and which page to open once they are in). */
export function callbackUrl(origin: string, next: unknown): string {
  return `${origin.replace(/\/+$/, "")}/auth/callback?next=${encodeURIComponent(safeNextPath(next))}`;
}
