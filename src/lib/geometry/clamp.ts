/** Keeps `value` between `min` and `max` (both included). Throws if `min` is bigger than `max`. */
export function clamp(value: number, min: number, max: number): number {
  if (min > max) {
    throw new RangeError(`clamp: min (${min}) must not be bigger than max (${max})`);
  }
  return Math.min(Math.max(value, min), max);
}
