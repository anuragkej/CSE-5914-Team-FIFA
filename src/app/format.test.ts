import { describe, expect, it } from "vitest";
import { MISSING, money, relativeTime } from "./format";

describe("money", () => {
  it("keeps whole dollars bare and shows cents otherwise", () => {
    expect(money(null)).toBe(MISSING);
    expect(money(145000)).toBe("$1,450");
    expect(money(0)).toBe("$0");
    expect(money(4550)).toBe("$45.50");
    expect(money(50)).toBe("$0.50");
  });
});

describe("relativeTime", () => {
  const now = new Date("2026-11-18T12:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

  it("counts up from just now to weeks, then shows a date", () => {
    expect(relativeTime(ago(10_000), now)).toBe("just now");
    expect(relativeTime(ago(60_000), now)).toBe("1 minute ago");
    expect(relativeTime(ago(5 * 3_600_000), now)).toBe("5 hours ago");
    expect(relativeTime(ago(2 * 86_400_000), now)).toBe("2 days ago");
    expect(relativeTime(ago(8 * 86_400_000), now)).toBe("1 week ago");
    expect(relativeTime("2026-09-01T12:00:00Z", now)).toBe("Sep 1, 2026");
  });

  it("treats clock skew as just now and bad input as missing", () => {
    expect(relativeTime(ago(-60_000), now)).toBe("just now");
    expect(relativeTime("yesterday", now)).toBe(MISSING);
  });
});
