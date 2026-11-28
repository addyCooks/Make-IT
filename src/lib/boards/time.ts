const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? "" : "s"} ago`;

const plural_in = (count: number, unit: string) =>
  `expires in ${count} ${unit}${count === 1 ? "" : "s"}`;

/** How long an invite link still works: "expires in 5 days", "expires in 3 hours", or "expired". */
export function formatExpiry(iso: string, now: number = Date.now()): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "unknown";
  const left = time - now;
  if (left <= 0) return "expired";
  if (left >= DAY) return plural_in(Math.floor(left / DAY), "day");
  if (left >= HOUR) return plural_in(Math.floor(left / HOUR), "hour");
  return plural_in(Math.max(1, Math.floor(left / MINUTE)), "minute");
}

/**
 * "just now", "5 minutes ago", "yesterday", "3 days ago", or the date for anything older than a week:
 * how long ago a board was last changed, for the dashboard. `now` is only passed by tests.
 */
export function formatLastEdited(iso: string, now: number = Date.now()): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "unknown";
  const age = now - time;
  if (age < 45 * SECOND) return "just now"; // also a time a little ahead of this computer's clock
  if (age < HOUR) return plural(Math.max(1, Math.floor(age / MINUTE)), "minute");
  if (age < DAY) return plural(Math.floor(age / HOUR), "hour");
  if (age < 2 * DAY) return "yesterday";
  if (age < 7 * DAY) return plural(Math.floor(age / DAY), "day");
  return new Date(time).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
