/** Who you are to the other people on a board: a name and a colour. */
export interface Identity {
  name: string;
  color: string;
}

/** Colours for cursors and name tags: strong enough to see on the light and the dark board. */
export const COLLAB_COLORS = [
  "#e03131",
  "#1971c2",
  "#2f9e44",
  "#f08c00",
  "#9c36b5",
  "#0c8599",
  "#d6336c",
  "#5f3dc4",
  "#e8590c",
  "#099268",
] as const;

const ADJECTIVES = [
  "Curious",
  "Brave",
  "Quiet",
  "Clever",
  "Gentle",
  "Swift",
  "Cheerful",
  "Patient",
  "Sunny",
  "Bold",
  "Calm",
  "Eager",
];

const ANIMALS = [
  "Otter",
  "Heron",
  "Fox",
  "Panda",
  "Gecko",
  "Falcon",
  "Lynx",
  "Badger",
  "Dolphin",
  "Koala",
  "Robin",
  "Walrus",
];

/** Where the identity is kept in the browser. */
export const IDENTITY_KEY = "rea.identity";

const MAX_NAME_LENGTH = 24;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g;

/** What localStorage offers that we use (so tests can pass a plain object). */
export interface KeyValueStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

/**
 * A name that is safe to show and to send: no control characters, spaces squeezed, at most 24
 * letters. Null when nothing is left (or it was not text to begin with).
 */
export function sanitizeName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(CONTROL_CHARACTERS, "").replace(/\s+/g, " ").trim();
  const short = name.slice(0, MAX_NAME_LENGTH).trim();
  return short === "" ? null : short;
}

export const isHexColor = (value: unknown): value is string =>
  typeof value === "string" && HEX_COLOR.test(value);

const pick = <T>(list: readonly T[], random: () => number): T =>
  list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/** A made-up identity such as "Curious Otter" in a colour. `random` gives numbers from 0 up to 1. */
export function createIdentity(random: () => number = Math.random): Identity {
  const adjective = pick(ADJECTIVES, random);
  const animal = pick(ANIMALS, random);
  return { name: `${adjective} ${animal}`, color: pick(COLLAB_COLORS, random) };
}

export function saveIdentity(storage: KeyValueStorage, identity: Identity): void {
  try {
    storage.setItem(IDENTITY_KEY, JSON.stringify(identity));
  } catch {
    /* a private window may not allow saving: the identity then lasts until the page closes */
  }
}

/** Your identity: the one saved in this browser, or a new one that is then saved. */
export function loadIdentity(
  storage: KeyValueStorage,
  random: () => number = Math.random,
): Identity {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(IDENTITY_KEY) ?? "null");
    if (typeof parsed === "object" && parsed !== null) {
      const { name, color } = parsed as Record<string, unknown>;
      const safeName = sanitizeName(name);
      if (safeName !== null && isHexColor(color)) return { name: safeName, color };
    }
  } catch {
    /* nothing saved, or it cannot be read: make a new one */
  }
  const identity = createIdentity(random);
  saveIdentity(storage, identity);
  return identity;
}
