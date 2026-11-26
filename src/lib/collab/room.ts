/** What a room name can look like. The sync server accepts exactly the same names. */
export const ROOM_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

const browserRandomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));

/**
 * A new, hard-to-guess room name: 16 random bytes (128 bits) written with letters, digits, - and _.
 * Anyone who has the name can join, so the name is the only thing that keeps a room private.
 * `randomBytes` is only passed by tests.
 */
export function createRoomId(
  randomBytes: (length: number) => Uint8Array = browserRandomBytes,
): string {
  const bytes = randomBytes(16);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function isValidRoomId(id: string): boolean {
  return ROOM_ID_PATTERN.test(id);
}

/** The room named in the address (`?room=...`), or null when there is none or the name is not a proper one. */
export function roomIdFromSearch(search: string): string | null {
  const id = new URLSearchParams(search).get("room");
  return id !== null && isValidRoomId(id) ? id : null;
}

/** The link to send to somebody so that they join the room. */
export function roomLink(origin: string, id: string): string {
  return `${origin.replace(/\/+$/, "")}/board?room=${id}`;
}
