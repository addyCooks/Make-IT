/** How long an invite link works, unless the owner chooses otherwise. */
export const DEFAULT_INVITE_DAYS = 7;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,64}$/;

const browserRandomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));

/**
 * The secret in an invite link: 32 random bytes (256 bits) written with letters, digits, - and _.
 * Whoever has the link can join, so the secret must be impossible to guess. It is shown once, when the
 * link is made; the database only keeps a fingerprint of it (see hashInviteToken).
 * `randomBytes` is only passed by tests.
 */
export function createInviteToken(
  randomBytes: (length: number) => Uint8Array = browserRandomBytes,
): string {
  const bytes = randomBytes(32);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function isInviteToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN_PATTERN.test(value);
}

/**
 * The fingerprint of a secret: its SHA-256, as lower-case hex. This is exactly what the database works
 * out itself when somebody opens the link (accept_invite), so the two can be compared, but a copy of
 * the table does not give anybody a way in.
 */
export async function hashInviteToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The link to send to somebody. */
export function inviteLink(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}/join/${token}`;
}

/** The secret in a path like `/join/<secret>`, or null when the path is not an invite link. */
export function tokenFromPath(path: string): string | null {
  const match = /^\/join\/([^/?#]+)$/.exec(path);
  return match && isInviteToken(match[1]) ? match[1] : null;
}
