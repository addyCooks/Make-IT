/** The class the page carries while its colours fade from one theme to the other (see globals.css). */
export const THEME_FADE_CLASS = "theme-fading";
/** How long the class stays: a little longer than the fade itself. */
export const THEME_FADE_MS = 400;

interface FadeRoot {
  classList: { add: (name: string) => void; remove: (name: string) => void };
}

let timer: ReturnType<typeof setTimeout> | null = null;

/**
 * Lets the colours of the whole page fade for a moment, instead of jumping, when the theme is switched.
 * The class is put on just before the switch and taken off again after the fade, so ordinary changes
 * (hovering, typing) are not slowed down the rest of the time. Does nothing for someone who asked for
 * less motion.
 */
export function fadeTheme(root: FadeRoot, reduced: boolean): void {
  if (reduced) return;
  if (timer !== null) clearTimeout(timer);
  root.classList.add(THEME_FADE_CLASS);
  timer = setTimeout(() => {
    root.classList.remove(THEME_FADE_CLASS);
    timer = null;
  }, THEME_FADE_MS);
}
