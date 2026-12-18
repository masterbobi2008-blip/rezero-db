// Sofia's date, worked out on the device (phase 26, D15 N1 and "Dates in TypeScript"): a session
// logged at 23:50 and sent at 00:10 keeps the earlier day, because the day is fixed when it is
// logged. Always Europe/Sofia, never the device's own zone, and from Intl (the browser's own
// time-zone data) rather than a module: one zone and plain dates are all that is needed.

const sofiaDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Sofia",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The day it is in Sofia at `now`, as the contract writes a date: "2026-12-19". */
export function sofiaToday(now: Date): string {
  const parts = sofiaDate.formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/**
 * The day before a plain date. It counts on the calendar (the date as a day in UTC, which has
 * no summer time), never by taking milliseconds off a real moment.
 */
export function dayBefore(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined) {
    throw new Error("not a date");
  }
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}
