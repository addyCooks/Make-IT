/** The pill-shaped buttons of the landing page, shared so they all look alike. */
const base =
  "motion-press inline-flex items-center justify-center rounded-full text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 motion-safe:transition-[translate,scale,background-color,box-shadow] motion-safe:hover:-translate-y-0.5";

/** The main button: indigo with a soft glow. */
export const primaryPill = `${base} bg-indigo-600 px-6 py-3 text-white shadow-[0_10px_28px_-8px_rgb(79_70_229/0.6)] hover:bg-indigo-500`;

/** A quieter button: white with a thin edge. */
export const secondaryPill = `${base} border border-zinc-300 bg-white px-6 py-3 text-zinc-800 shadow-sm hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800`;

/** The small indigo button, for the top bar of the boards page. */
export const smallPrimaryPill = `${base} bg-indigo-600 px-4 py-2 text-white shadow-[0_8px_20px_-8px_rgb(79_70_229/0.6)] hover:bg-indigo-500`;

/** A small button with a thin edge, for quieter choices next to it. */
export const smallOutlinePill = `${base} border border-zinc-300 bg-white/70 px-4 py-2 text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900/70 dark:text-zinc-100 dark:hover:bg-zinc-800`;

/** The small dark button in the top bar. */
export const barPill = `${base} bg-zinc-900 px-4 py-2 text-white hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200`;
