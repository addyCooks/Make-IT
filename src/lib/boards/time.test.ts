import { describe, expect, it } from "vitest";
import { formatLastEdited } from "./time";

const NOW = Date.parse("2026-06-15T12:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe("formatLastEdited", () => {
  it("says just now for the last minute", () => {
    expect(formatLastEdited(ago(0), NOW)).toBe("just now");
    expect(formatLastEdited(ago(44 * SECOND), NOW)).toBe("just now");
  });

  it("counts minutes", () => {
    expect(formatLastEdited(ago(MINUTE), NOW)).toBe("1 minute ago");
    expect(formatLastEdited(ago(5 * MINUTE), NOW)).toBe("5 minutes ago");
    expect(formatLastEdited(ago(59 * MINUTE), NOW)).toBe("59 minutes ago");
  });

  it("counts hours", () => {
    expect(formatLastEdited(ago(HOUR), NOW)).toBe("1 hour ago");
    expect(formatLastEdited(ago(23 * HOUR), NOW)).toBe("23 hours ago");
  });

  it("says yesterday, then counts days for a week", () => {
    expect(formatLastEdited(ago(DAY), NOW)).toBe("yesterday");
    expect(formatLastEdited(ago(47 * HOUR), NOW)).toBe("yesterday");
    expect(formatLastEdited(ago(2 * DAY), NOW)).toBe("2 days ago");
    expect(formatLastEdited(ago(6 * DAY), NOW)).toBe("6 days ago");
  });

  it("gives the date after that", () => {
    expect(formatLastEdited("2026-03-12T10:00:00Z", NOW)).toBe("Mar 12, 2026");
    expect(formatLastEdited(ago(30 * DAY), NOW)).toBe("May 16, 2026");
  });

  it("treats a time a little in the future (clocks differ) as just now", () => {
    expect(formatLastEdited(new Date(NOW + 30 * SECOND).toISOString(), NOW)).toBe("just now");
  });

  it("copes with something that is not a date", () => {
    expect(formatLastEdited("not a date", NOW)).toBe("unknown");
    expect(formatLastEdited("", NOW)).toBe("unknown");
  });
});
