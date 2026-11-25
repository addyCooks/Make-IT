import type { SceneElement } from "@/lib/elements/types";

export interface VersionCache<T> {
  /** The cached value for this element, built first if the element is new or has changed. */
  get(element: SceneElement): T;
  /** Forgets every element whose id is not in `liveIds`, so deleted elements do not pile up. */
  prune(liveIds: ReadonlySet<string>): void;
  clear(): void;
  /** How many elements have a value stored. */
  readonly size: number;
}

/**
 * Remembers one expensive-to-build value per element (a rough.js drawing, a pen outline, ...).
 * The value is rebuilt only when the element's `version` changes, which is exactly what updateElement
 * bumps, so unchanged elements cost nothing to redraw. Only the latest version of each element is kept.
 */
export function createVersionCache<T>(build: (element: SceneElement) => T): VersionCache<T> {
  const entries = new Map<string, { version: number; value: T }>();

  return {
    get(element) {
      const entry = entries.get(element.id);
      if (entry && entry.version === element.version) return entry.value;
      const value = build(element);
      entries.set(element.id, { version: element.version, value });
      return value;
    },
    prune(liveIds) {
      for (const id of entries.keys()) {
        if (!liveIds.has(id)) entries.delete(id);
      }
    },
    clear() {
      entries.clear();
    },
    get size() {
      return entries.size;
    },
  };
}
