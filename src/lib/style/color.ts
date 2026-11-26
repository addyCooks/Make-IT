/**
 * Turns what someone typed into a colour code like "#e03131", or null if it is not one. Accepts six
 * or three hex digits, with or without the #, in any case ("fa0" becomes "#ffaa00").
 */
export function normalizeHex(input: string): string | null {
  const digits = input.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(digits)) {
    return `#${digits
      .toLowerCase()
      .split("")
      .map((digit) => digit + digit)
      .join("")}`;
  }
  if (/^[0-9a-f]{6}$/i.test(digits)) return `#${digits.toLowerCase()}`;
  return null;
}
