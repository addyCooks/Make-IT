import { fontString } from "./fonts";

/** The part of the browser's font loading (`document.fonts`) that we use. Tests pass a fake. */
export interface FontLoader {
  load: (font: string, text?: string) => Promise<unknown>;
}

/**
 * Waits until the handwriting font has loaded, so text is measured and drawn with it and not with a
 * stand-in (a stand-in has different letter widths, so boxes would be the wrong size). Gives up after
 * `timeoutMs` and never throws: if the font cannot load, the system fallback fonts are used.
 * Resolves true when the font loaded, false otherwise.
 */
export async function ensureFontsLoaded(
  loader: FontLoader | undefined,
  options: { timeoutMs?: number } = {},
): Promise<boolean> {
  if (!loader) return false;
  const timeoutMs = options.timeoutMs ?? 2000;

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs);
  });
  const loading = loader
    .load(fontString("hand", 20))
    .then((faces) => (Array.isArray(faces) ? faces.length > 0 : true))
    .catch(() => false);

  try {
    return await Promise.race([loading, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
