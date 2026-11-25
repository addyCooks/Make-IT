import type { SceneElement } from "@/lib/elements/types";

/** Where to move the picked elements in the stack: all the way up or down, or one step. */
export type ZMove = "front" | "back" | "forward" | "backward";

/** The new order of a list of "is it picked?" flags. Returns the new order as indexes into `picked`. */
function newOrder(picked: readonly boolean[], move: ZMove): number[] {
  const order = picked.map((_, index) => index);
  const isPicked = (position: number) => picked[order[position]];
  const swap = (a: number, b: number) => ([order[a], order[b]] = [order[b], order[a]]);

  switch (move) {
    case "front":
      return [...order.filter((i) => !picked[i]), ...order.filter((i) => picked[i])];
    case "back":
      return [...order.filter((i) => picked[i]), ...order.filter((i) => !picked[i])];
    case "forward":
      // from the top down, so a block of picked elements moves up together
      for (let i = order.length - 2; i >= 0; i--) {
        if (isPicked(i) && !isPicked(i + 1)) swap(i, i + 1);
      }
      return order;
    case "backward":
      for (let i = 1; i < order.length; i++) {
        if (isPicked(i) && !isPicked(i - 1)) swap(i, i - 1);
      }
      return order;
  }
}

/**
 * Moves the picked elements in the stacking order (the list is back to front). Deleted elements are
 * invisible, so they are stepped over and stay where they are. The elements themselves are not
 * changed. If the order would stay the same, the very same list comes back.
 */
export function reorder(
  elements: readonly SceneElement[],
  ids: readonly string[],
  move: ZMove,
): readonly SceneElement[] {
  const wanted = new Set(ids);
  const liveSlots: number[] = [];
  elements.forEach((element, index) => {
    if (!element.isDeleted) liveSlots.push(index);
  });
  const live = liveSlots.map((slot) => elements[slot]);

  const order = newOrder(
    live.map((element) => wanted.has(element.id)),
    move,
  );
  if (order.every((from, to) => from === to)) return elements;

  const next = elements.slice();
  liveSlots.forEach((slot, position) => {
    next[slot] = live[order[position]];
  });
  return next;
}
