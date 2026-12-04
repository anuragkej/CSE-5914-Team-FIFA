import type { Cadence, Cents } from "@/domain/types";

const wholeDollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const withCents = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const MISSING = "—";

export function money(cents: Cents | null): string {
  if (cents === null) return MISSING;
  const format = cents % 100 === 0 ? wholeDollars : withCents;
  return format.format(cents / 100);
}

export function percent(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}

export function signedPercent(fraction: number | null): string {
  if (fraction === null) return MISSING;
  const whole = Math.round(fraction * 100);
  return `${whole > 0 ? "+" : ""}${whole}%`;
}

export const cadenceLabel: Record<Cadence, string> = {
  monthly: "per month",
  annual: "per year",
  one_time: "one time",
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

/** "just now", "5 minutes ago", "2 days ago", then a date once it is over four weeks old. */
export function relativeTime(iso: string, now: Date): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return MISSING;
  const elapsed = Math.max(0, now.getTime() - then);
  if (elapsed < MINUTE) return "just now";
  if (elapsed < HOUR) return plural(Math.floor(elapsed / MINUTE), "minute");
  if (elapsed < DAY) return plural(Math.floor(elapsed / HOUR), "hour");
  if (elapsed < 7 * DAY) return plural(Math.floor(elapsed / DAY), "day");
  if (elapsed < 28 * DAY) return plural(Math.floor(elapsed / (7 * DAY)), "week");
  return shortDate.format(new Date(then));
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"} ago`;
}
