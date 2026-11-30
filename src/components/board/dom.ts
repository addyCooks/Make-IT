/** Places where people type, so keys like Space and the tool letters must stay normal characters there. */
export function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

/** The kinds of input where letters and digits are typed. A radio button, a check box or a slider is not one. */
const TEXT_LIKE_INPUTS = new Set([
  "text",
  "search",
  "email",
  "url",
  "tel",
  "password",
  "number",
  "date",
  "datetime-local",
  "month",
  "week",
  "time",
]);

/**
 * Is somebody typing words here? Narrower than isTextEntry: a radio button or a check box that has the focus
 * is only clicked, so keys like "2" (pick the rectangle tool) must still work after using one.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  const element = target as {
    tagName?: unknown;
    type?: unknown;
    isContentEditable?: unknown;
  } | null;
  if (!element || typeof element.tagName !== "string") return false;
  if (element.isContentEditable === true) return true;
  const tag = element.tagName.toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag !== "INPUT") return false;
  const type = typeof element.type === "string" ? element.type.toLowerCase() : "text";
  return TEXT_LIKE_INPUTS.has(type);
}

/** The things inside `root` that the Tab key stops at, in order (not the disabled or hidden ones). */
export function focusableWithin(root: HTMLElement): HTMLElement[] {
  const candidates = root.querySelectorAll<HTMLElement>(
    'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])',
  );
  return [...candidates].filter((element) => {
    if ((element as HTMLButtonElement).disabled) return false;
    if (element instanceof HTMLInputElement && element.type === "hidden") return false;
    if (element.tabIndex < 0) return false;
    return element.getClientRects().length > 0; // not display:none
  });
}

/** Puts the focus on the element with this test id, if it is on the page (the button that opened a panel). */
export function focusByTestId(testId: string): void {
  document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)?.focus();
}
