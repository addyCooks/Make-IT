/** Whole seconds until `endsAt` (milliseconds on the clock), rounded up so "00:00" only shows when time is up. */
export function secondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** Minutes until `endsAt`, not rounded, never below zero. */
export function minutesLeft(endsAt: number, now: number): number {
  return Math.max(0, (endsAt - now) / 60_000);
}

/** A clock face: 65 seconds is "01:05" and 45 minutes is "45:00". */
export function formatClock(totalSeconds: number): string {
  const seconds = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}
