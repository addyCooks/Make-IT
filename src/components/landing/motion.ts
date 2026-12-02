import type { CSSProperties } from "react";

/** Starts a `motion-rise` (or `motion-float`) piece this many milliseconds late, so pieces arrive one after another. */
export function delayed(ms: number): CSSProperties {
  return { "--motion-delay": `${ms}ms` } as CSSProperties;
}

/** A card that lifts a little when the pointer is on it. The `motion-safe` parts do not apply for reduced motion. */
export const liftOnHover =
  "motion-safe:transition-[translate,box-shadow] motion-safe:hover:-translate-y-1 motion-safe:hover:shadow-lg";
