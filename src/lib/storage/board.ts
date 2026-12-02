import type { SceneElement } from "@/lib/elements/types";
import { parseScene, type BoardAppState } from "@/lib/export/file";

/** Somewhere to keep named pieces of text. IndexedDB in the browser, a plain map in tests. */
export interface BoardStorage {
  read: (key: string) => Promise<string | null>;
  write: (key: string, text: string) => Promise<void>;
  remove: (key: string) => Promise<void>;
}

/** The board that is open right now. (Several saved boards come with accounts, in Phase 8.) */
export const CURRENT_KEY = "current";
/** A saved board that could not be restored is kept here, so it is not lost when the new board is saved. */
export const BACKUP_KEY = "backup";

export function createMemoryStorage(): BoardStorage {
  const map = new Map<string, string>();
  return {
    read: async (key) => map.get(key) ?? null,
    write: async (key, text) => void map.set(key, text),
    remove: async (key) => void map.delete(key),
  };
}

export type LoadedBoard =
  | { status: "empty" }
  | { status: "ok"; elements: SceneElement[]; appState: BoardAppState | null }
  /** Something was saved, but it cannot be read (damaged, or made by a newer Make IT). `raw` is the saved text. */
  | { status: "broken"; error: string; raw: string }
  /** Storage itself could not be read (blocked by the browser, for example). */
  | { status: "unavailable"; message: string };

/** Reads a saved board (the current one unless another key is given). Never throws. */
export async function loadSavedBoard(
  storage: BoardStorage,
  key: string = CURRENT_KEY,
): Promise<LoadedBoard> {
  let raw: string | null;
  try {
    raw = await storage.read(key);
  } catch (error) {
    return {
      status: "unavailable",
      message: error instanceof Error ? error.message : String(error),
    };
  }
  if (raw === null) return { status: "empty" };

  const parsed = parseScene(raw);
  if (!parsed.ok) return { status: "broken", error: parsed.error, raw };
  return { status: "ok", elements: parsed.elements, appState: parsed.appState };
}

/** Saves the text of the current board. */
export function saveBoard(storage: BoardStorage, text: string): Promise<void> {
  return storage.write(CURRENT_KEY, text);
}

/** Keeps a copy of a board that could not be restored. Never throws: it is a last effort. */
export async function keepBackup(storage: BoardStorage, raw: string): Promise<void> {
  try {
    await storage.write(BACKUP_KEY, raw);
  } catch {
    // nothing more can be done
  }
}

const DATABASE = "rea";
const STORE = "boards";

/** Storage in the browser's IndexedDB (a database that survives reloads and has room for big boards). */
export function createIndexedDbStorage(): BoardStorage {
  let opened: Promise<IDBDatabase> | null = null;
  const open = () =>
    (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new Error("This browser has no IndexedDB, so the board cannot be saved here."));
        return;
      }
      const request = indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error("The browser would not open its storage."));
      request.onblocked = () =>
        reject(new Error("The browser's storage is blocked by another tab."));
    }).catch((error) => {
      opened = null; // try again next time
      throw error;
    }));

  /** Runs one request in its own transaction and waits until it is really written. */
  const run = async <T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>,
  ) => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error ?? new Error("Saving failed."));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("Saving was stopped (the storage may be full)."));
    });
  };

  return {
    read: async (key) => {
      const value = await run("readonly", (store) => store.get(key));
      return typeof value === "string" ? value : null;
    },
    write: async (key, text) => void (await run("readwrite", (store) => store.put(text, key))),
    remove: async (key) => void (await run("readwrite", (store) => store.delete(key))),
  };
}
