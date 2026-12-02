/**
 * True when the person asked their device for less motion (a system setting). Read each time it is needed, so a
 * change in the settings counts straight away. On the server, or where the setting cannot be read, it is false.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
