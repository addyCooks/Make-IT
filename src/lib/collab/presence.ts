import type { Point } from "@/lib/geometry/viewport";
import { isHexColor, sanitizeName, type Identity } from "./identity";

/** What every browser tells the others about itself (kept in Yjs's "awareness", never saved). */
export interface Presence {
  user: Identity;
  /** Where the mouse is, in scene coordinates, or null while it is not over the board. */
  cursor: Point | null;
}

/** Another person on the board. */
export interface Peer {
  /** Yjs's number for that browser. */
  clientId: number;
  name: string;
  color: string;
  cursor: Point | null;
}

/** The colour used when somebody sends a colour that is not a plain hex code. */
const FALLBACK_COLOR = "#868e96";

export function toPresence(user: Identity, cursor: Point | null): Presence {
  return { user: { name: user.name, color: user.color }, cursor };
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

function readCursor(value: unknown): Point | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { x, y } = value as Record<string, unknown>;
  return isFiniteNumber(x) && isFiniteNumber(y) ? { x, y } : null;
}

/**
 * The other people on the board, from the awareness states (clientId -> what they sent). What
 * arrives from other browsers could be anything, so it is checked: names are cleaned, colours must
 * be hex codes, a cursor must be two numbers, and an entry that is not a person is left out.
 */
export function readPeers(
  states: ReadonlyMap<number, Record<string, unknown>>,
  selfId: number,
): Peer[] {
  const peers: Peer[] = [];
  for (const [clientId, state] of states) {
    if (clientId === selfId || typeof state !== "object" || state === null) continue;
    const user = state.user;
    if (typeof user !== "object" || user === null) continue;
    const name = sanitizeName((user as Record<string, unknown>).name);
    if (name === null) continue;
    const color = (user as Record<string, unknown>).color;
    peers.push({
      clientId,
      name,
      color: isHexColor(color) ? color : FALLBACK_COLOR,
      cursor: readCursor(state.cursor),
    });
  }
  return peers.sort((a, b) => a.clientId - b.clientId);
}

/** One or two capital letters to put in a coloured circle: "Curious Otter" -> "CO". */
export function initialsOf(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase());
  return letters.length > 0 ? letters.join("") : "?";
}
