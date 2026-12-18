// The one formatting module (D7 R2, D11; 03 "Words and numbers"). It only
// turns values the API sends into text: it never rounds and never calculates
// anything the rules decide. Every page shows numbers and dates through it.

/** A number the API worked out: exact text and the text to show (D7 R2). */
export interface ApiNumber {
  exact: string;
  shown: string;
}

// Our own month and weekday names: browsers write September as "Sept" in
// British English, and 03 wants "Sep".
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The true minus sign (U+2212) shown to people; code and data use "-". */
const minus = "−";
/** The en dash between two ends of a span ("p. 4–10", "1 Jul – 12 Jul"). */
const dash = "–";

// --- Dates ----------------------------------------------------------------

/** A plain date: a day with no time or zone (the contract's Date, "2026-11-28"). */
interface PlainDate {
  year: number;
  month: number; // 1–12
  day: number;
}

function parseDate(text: string): PlainDate {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (m === null) throw new Error("not a date");
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error("not a date");
  }
  return { year, month, day };
}

function monthName(d: PlainDate): string {
  return months[d.month - 1] ?? "";
}

function weekdayOf(d: PlainDate): string {
  // The weekday of a calendar date, worked out in UTC so the device's own
  // time zone can't move it (D15: never the device's zone).
  return weekdays[new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay()] ?? "";
}

/** "28 Nov 2026" */
export function formatDate(date: string): string {
  const d = parseDate(date);
  return `${d.day} ${monthName(d)} ${d.year}`;
}

/** "18 Nov" */
export function formatShortDate(date: string): string {
  const d = parseDate(date);
  return `${d.day} ${monthName(d)}`;
}

/** "18 Nov" in today's year, otherwise "18 Nov 2025". */
export function formatNearDate(date: string, today: string): string {
  return parseDate(date).year === parseDate(today).year ? formatShortDate(date) : formatDate(date);
}

/** "Thursday, 3 Dec 2026" */
export function formatLongDate(date: string): string {
  return `${weekdayOf(parseDate(date))}, ${formatDate(date)}`;
}

/** "Thursday", or "Thu" when short. */
export function formatWeekday(date: string, length: "long" | "short" = "long"): string {
  const name = weekdayOf(parseDate(date));
  return length === "short" ? name.slice(0, 3) : name;
}

/** "1 Jul – 12 Jul 2026"; across years both ends in full: "28 Dec 2026 – 3 Jan 2027". */
export function formatDateRange(from: string, to: string): string {
  if (from === to) return formatDate(from);
  const a = parseDate(from);
  const b = parseDate(to);
  const start = a.year === b.year ? formatShortDate(from) : formatDate(from);
  return `${start} ${dash} ${formatDate(to)}`;
}

// Times are stored in UTC and shown in Sofia's time (03), whatever zone the
// device is in. Intl gives the parts; the month name is our own.
const sofiaParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Sofia",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** A moment ("2026-11-28T12:05:00Z") in Sofia's time: "28 Nov 2026, 14:05". */
export function formatTime(instant: string): string {
  const t = new Date(instant);
  if (Number.isNaN(t.getTime())) throw new Error("not a time");
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    sofiaParts.formatToParts(t).find((p) => p.type === type)?.value ?? "";
  const d = { year: Number(part("year")), month: Number(part("month")), day: Number(part("day")) };
  return `${d.day} ${monthName(d)} ${d.year}, ${part("hour")}:${part("minute")}`;
}

/** "As of 28 Nov 2026, 14:05": when the answer a page shows was made, for a copy kept offline (phase 26). */
export function formatAsOf(instant: string): string {
  return `As of ${formatTime(instant)}`;
}

// --- Numbers ----------------------------------------------------------------

/** Thousands commas on the whole part of a number written as text. */
function groupDigits(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * A decimal the API sent as text ("2032.5", "-0.28"), shown as it is with
 * thousands commas and a true minus: "2,032.5", "−0.28". Never rounded.
 */
export function formatDecimal(text: string): string {
  const m = /^(-?)(\d+)(\.\d+)?$/.exec(text);
  if (m === null) throw new Error("not a decimal");
  const [, sign = "", whole = "", fraction = ""] = m;
  const zero = /^0+$/.test(whole) && /^\.?0*$/.test(fraction);
  return `${sign !== "" && !zero ? minus : ""}${groupDigits(whole)}${fraction}`;
}

/** A whole number: "2,032", "−3". */
export function formatWhole(n: number): string {
  if (!Number.isSafeInteger(n)) throw new Error("not a whole number");
  return formatDecimal(String(n));
}

/** A number the API worked out ({exact, shown}): its shown text. */
export function formatNumber(n: ApiNumber): string {
  return formatDecimal(n.shown);
}

/** Exact values in worked examples: trailing zeros dropped ("4.7750" → "4.775"). */
export function formatExact(text: string): string {
  return formatDecimal(text.includes(".") ? text.replace(/\.?0+$/, "") : text);
}

/** With its sign: "+1", "−3", "0". */
export function formatSigned(value: number | string): string {
  const text = formatDecimal(typeof value === "number" ? String(value) : value);
  return text.startsWith(minus) || /^[0.,]+$/.test(text) ? text : `+${text}`;
}

/** "1 page", "2,032 pages", "1 story" / "2 stories". */
export function formatCount(n: number, singular: string, plural = `${singular}s`): string {
  return `${formatWhole(n)} ${n === 1 ? singular : plural}`;
}

/** "0 to 5", "0 to 4.5"; with a negative end both carry signs: "−3 to +1". */
export function formatRange(from: string, to: string): string {
  if (from.startsWith("-") || to.startsWith("-"))
    return `${formatSigned(from)} to ${formatSigned(to)}`;
  return `${formatDecimal(from)} to ${formatDecimal(to)}`;
}

/** "p. 26", "p. 4–10". */
export function formatPages(from: number, to?: number): string {
  if (to === undefined || to === from) return `p. ${formatWhole(from)}`;
  return `p. ${formatWhole(from)}${dash}${formatWhole(to)}`;
}
