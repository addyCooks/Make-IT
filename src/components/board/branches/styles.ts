/** Class names shared by the branch screens (buttons and fields look the same as in the other dialogs). */
const button =
  "rounded-lg px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-40";

export const primaryButton = `${button} bg-indigo-600 text-white hover:bg-indigo-700 disabled:hover:bg-indigo-600`;
export const secondaryButton = `${button} border border-zinc-300 hover:bg-zinc-100 disabled:hover:bg-transparent dark:border-zinc-600 dark:hover:bg-zinc-800`;
export const dangerButton = `${button} bg-red-600 text-white hover:bg-red-700 focus-visible:outline-red-400`;

export const fieldClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100";

export const errorClass = "mt-2 text-sm text-red-600 dark:text-red-400";
export const mutedClass = "text-sm text-zinc-600 dark:text-zinc-300";
