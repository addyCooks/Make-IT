import { getElementBounds } from "@/lib/elements/bounds";
import type { SceneElement } from "@/lib/elements/types";
import { boxesOverlap, type Box } from "@/lib/geometry/box";
import type { Point } from "@/lib/geometry/viewport";

/** The size of one cell of the grid, in scene units. About the size of a typical shape or a little more. */
export const DEFAULT_CELL_SIZE = 256;
/** An element that covers more cells than this is not put in every one of them; it is checked on every query instead. */
const MAX_CELLS_PER_ELEMENT = 64;

/**
 * How far an element's drawing can reach beyond its own box: the thickness of the line, the wobble of
 * the hand-drawn look and, for an arrow, its head. The index uses this so that it never leaves out an
 * element whose drawing touches a box. (Being generous only costs a few extra elements to look at.)
 */
export function drawMargin(element: SceneElement): number {
  return element.strokeWidth * 3 + 24 + (element.type === "arrow" ? 24 : 0);
}

/** The box that holds everything an element draws: its turned box grown by `drawMargin`. */
export function paddedBounds(element: SceneElement): Box {
  const box = getElementBounds(element);
  const margin = drawMargin(element);
  return {
    x: box.x - margin,
    y: box.y - margin,
    width: box.width + 2 * margin,
    height: box.height + 2 * margin,
  };
}

interface Entry {
  element: SceneElement;
  bounds: Box;
  /** Position in the scene's list: the stacking order, back to front. */
  order: number;
  /** The cells this entry is stored in, or null when it is in the "big" list. */
  cells: number[] | null;
  /** The last sync and the last query that saw this entry (so nothing is handled twice). */
  seen: number;
  stamp: number;
}

/** Cell numbers are made from the two cell coordinates; this is the range each can have. */
const HALF = 1 << 20;
const SPAN = 1 << 21;
const cellKey = (cx: number, cy: number) =>
  (Math.max(-HALF, Math.min(HALF - 1, cx)) + HALF) * SPAN +
  (Math.max(-HALF, Math.min(HALF - 1, cy)) + HALF);

/**
 * A grid that remembers where every element is, so that "what is in this box?" and "what is at this
 * point?" do not have to look at every element on the board. The scene is cut into square cells; each
 * element is listed in the cells its box touches, so a question only looks at the cells it touches.
 *
 * `sync` brings the grid up to date with the scene's list. The scene never changes an element in
 * place, so an element that is the very same object as before has not moved and costs nothing; only
 * new or changed ones are put in again. Answers come back in stacking order (back to front), and
 * deleted elements are not in the grid.
 */
export class GridIndex {
  private readonly entries = new Map<string, Entry>();
  private readonly cells = new Map<number, Entry[]>();
  private readonly big = new Set<Entry>();
  private synced: readonly SceneElement[] | null = null;
  private generation = 0;
  private queryNumber = 0;

  /** What the last `sync` did (for tests and the dev counter). */
  lastSync = { inserted: 0, removed: 0 };

  constructor(private readonly cellSize: number = DEFAULT_CELL_SIZE) {}

  /** How many live elements the grid holds. */
  get size(): number {
    return this.entries.size;
  }

  sync(elements: readonly SceneElement[]): void {
    if (elements === this.synced) {
      this.lastSync = { inserted: 0, removed: 0 };
      return;
    }
    this.synced = elements;
    this.generation++;
    let inserted = 0;
    let removed = 0;
    let seen = 0;

    for (let i = 0; i < elements.length; i++) {
      const element = elements[i];
      const entry = this.entries.get(element.id);

      if (element.isDeleted) {
        if (entry) {
          this.detach(entry);
          this.entries.delete(element.id);
          removed++;
        }
        continue;
      }
      seen++;
      if (entry && entry.element === element) {
        entry.order = i;
        entry.seen = this.generation;
        continue;
      }
      if (entry) this.detach(entry);
      const fresh: Entry = {
        element,
        bounds: paddedBounds(element),
        order: i,
        cells: null,
        seen: this.generation,
        stamp: 0,
      };
      this.entries.set(element.id, fresh);
      this.attach(fresh);
      inserted++;
    }

    // elements that were in the grid but are no longer in the list
    if (this.entries.size > seen) {
      for (const [id, entry] of this.entries) {
        if (entry.seen === this.generation) continue;
        this.detach(entry);
        this.entries.delete(id);
        removed++;
      }
    }
    this.lastSync = { inserted, removed };
  }

  /** The elements whose drawing may touch the box, back to front. */
  queryBox(box: Box): SceneElement[] {
    const x0 = Math.floor(box.x / this.cellSize);
    const x1 = Math.floor((box.x + box.width) / this.cellSize);
    const y0 = Math.floor(box.y / this.cellSize);
    const y1 = Math.floor((box.y + box.height) / this.cellSize);
    const stamp = ++this.queryNumber;
    const found: Entry[] = [];

    const consider = (entry: Entry) => {
      if (entry.stamp === stamp) return;
      entry.stamp = stamp;
      if (boxesOverlap(entry.bounds, box)) found.push(entry);
    };

    const cellCount = (x1 - x0 + 1) * (y1 - y0 + 1);
    if (cellCount > this.entries.size) {
      // a box this big touches more cells than there are elements: looking at each element is cheaper
      for (const entry of this.entries.values()) consider(entry);
    } else {
      for (let cx = x0; cx <= x1; cx++) {
        for (let cy = y0; cy <= y1; cy++) {
          const list = this.cells.get(cellKey(cx, cy));
          if (list) for (const entry of list) consider(entry);
        }
      }
      for (const entry of this.big) consider(entry);
    }

    found.sort((a, b) => a.order - b.order);
    return found.map((entry) => entry.element);
  }

  /** The elements whose drawing may be within `tolerance` of the point, back to front. */
  queryPoint(point: Point, tolerance: number): SceneElement[] {
    return this.queryBox({
      x: point.x - tolerance,
      y: point.y - tolerance,
      width: 2 * tolerance,
      height: 2 * tolerance,
    });
  }

  private attach(entry: Entry): void {
    const { bounds } = entry;
    const x0 = Math.floor(bounds.x / this.cellSize);
    const x1 = Math.floor((bounds.x + bounds.width) / this.cellSize);
    const y0 = Math.floor(bounds.y / this.cellSize);
    const y1 = Math.floor((bounds.y + bounds.height) / this.cellSize);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > MAX_CELLS_PER_ELEMENT) {
      this.big.add(entry);
      return;
    }
    const keys: number[] = [];
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const key = cellKey(cx, cy);
        keys.push(key);
        const list = this.cells.get(key);
        if (list) list.push(entry);
        else this.cells.set(key, [entry]);
      }
    }
    entry.cells = keys;
  }

  private detach(entry: Entry): void {
    if (entry.cells === null) {
      this.big.delete(entry);
      return;
    }
    for (const key of entry.cells) {
      const list = this.cells.get(key);
      if (!list) continue;
      const at = list.indexOf(entry);
      if (at !== -1) {
        list[at] = list[list.length - 1];
        list.pop();
      }
      if (list.length === 0) this.cells.delete(key);
    }
    entry.cells = null;
  }
}
