// A made-up stand-in for the server's Daily Log, for tests only (never imported by the app, like
// `log/fixture.ts`). It keeps a small log of made-up sessions and answers in the contract's
// shapes: the view, a month's diary pages (three days at a time, so paging shows with few
// sessions), delete and restore. Its sums are the test's own; the app works none out.
import type { Schemas } from "../../api/client";

type View = Schemas["DailyLogView"];
type Day = Schemas["DlDayDetail"];
type Entry = Schemas["DlDiaryEntry"];
type Page = Schemas["DlDiaryPage"];
type Month = Schemas["DlCalendarMonth"];

/** How many reading days one diary page holds here (the server's is 20). */
export const pageSize = 3;

export interface FakeSession {
  id: string;
  version: number;
  /** "2026-12-17" */
  date: string;
  title: string;
  kind: "Volume" | "Side story" | "Something else";
  from: number;
  to: number;
  chapters?: string;
  reread?: boolean;
  estimated?: boolean;
  note?: string;
  /** Set while it is in the Trash: the day it was deleted. */
  deletedOn?: string;
}

const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;
const weekdayNames = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const parts = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return { y: y ?? 0, m: m ?? 1, d: d ?? 1 };
};
const utc = (date: string) => {
  const { y, m, d } = parts(date);
  return Date.UTC(y, m - 1, d);
};
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (date: string, n: number) => iso(utc(date) + n * 86_400_000);
const short = (date: string) =>
  `${String(parts(date).d)} ${monthNames[parts(date).m - 1]?.slice(0, 3) ?? ""}`;
const long = (date: string) => `${short(date)} ${String(parts(date).y)}`;
const weekday = (date: string) => weekdayNames[new Date(utc(date)).getUTCDay()] ?? "";
const monthOf = (date: string) => date.slice(0, 7);
const plural = (n: number, word: string) => `${String(n)} ${word}${n === 1 ? "" : "s"}`;
const shadeOf = (pages: number) =>
  pages === 0 ? 0 : pages < 10 ? 1 : pages < 20 ? 2 : pages < 35 ? 3 : 4;
const amountWords = ["Rest day", "1–9 pages", "10–19 pages", "20–34 pages", "35 or more"] as const;

/** The log as the tests first find it: December's days, three in November, one in the Trash. */
export function startingSessions(): FakeSession[] {
  return [
    {
      id: "s-nov-02",
      version: 1,
      date: "2026-11-02",
      title: "Volume 4",
      kind: "Volume",
      from: 40,
      to: 47,
    },
    {
      id: "s-nov-20",
      version: 1,
      date: "2026-11-20",
      title: "Volume 4",
      kind: "Volume",
      from: 48,
      to: 59,
    },
    {
      id: "s-nov-30",
      version: 1,
      date: "2026-11-30",
      title: "Volume 4",
      kind: "Volume",
      from: 60,
      to: 69,
    },
    {
      id: "s-dec-12",
      version: 1,
      date: "2026-12-12",
      title: "Volume 5",
      kind: "Volume",
      from: 80,
      to: 94,
    },
    {
      id: "s-dec-15",
      version: 1,
      date: "2026-12-15",
      title: "Short essay collection",
      kind: "Something else",
      from: 1,
      to: 5,
      estimated: true,
    },
    {
      id: "s-dec-16",
      version: 1,
      date: "2026-12-16",
      title: "A Quiet Week at the Mill",
      kind: "Side story",
      from: 1,
      to: 8,
      reread: true,
    },
    {
      id: "s-dec-17a",
      version: 1,
      date: "2026-12-17",
      title: "Volume 5",
      kind: "Volume",
      from: 95,
      to: 106,
      chapters: "Chapter 2–3 · finishes Chapter 2",
    },
    {
      id: "s-dec-17b",
      version: 2,
      date: "2026-12-17",
      title: "Ashes on the Northern Road",
      kind: "Side story",
      from: 133,
      to: 142,
      note: "Read on the train",
    },
    {
      id: "s-dec-18",
      version: 1,
      date: "2026-12-18",
      title: "Volume 5",
      kind: "Volume",
      from: 107,
      to: 120,
    },
    {
      id: "s-trash",
      version: 3,
      date: "2026-12-10",
      title: "The Lantern Keeper’s Wager",
      kind: "Side story",
      from: 1,
      to: 5,
      deletedOn: "2026-12-18",
    },
  ];
}

export interface FakeOptions {
  today?: string;
  sessions?: FakeSession[];
  /** The calendar's months, oldest first. */
  months?: string[];
}

export class FakeLog {
  today: string;
  start = "2026-07-01";
  sessions: FakeSession[];
  months: string[];

  constructor(options: FakeOptions = {}) {
    this.today = options.today ?? "2026-12-19";
    this.sessions = options.sessions ?? startingSessions();
    this.months = options.months ?? ["2026-11", "2026-12"];
  }

  private live(): FakeSession[] {
    return this.sessions.filter((s) => s.deletedOn === undefined);
  }
  private pagesOn(date: string): number {
    return this.live()
      .filter((s) => s.date === date)
      .reduce((n, s) => n + (s.to - s.from + 1), 0);
  }
  private dayNumber(date: string): number {
    return (utc(date) - utc(this.start)) / 86_400_000 + 1;
  }
  /** The reading days of a month, newest first. */
  private readingDays(month: string): string[] {
    return [
      ...new Set(
        this.live()
          .filter((s) => monthOf(s.date) === month)
          .map((s) => s.date),
      ),
    ]
      .sort()
      .reverse();
  }

  view(): View {
    const live = this.live();
    const readingDays = new Set(live.map((s) => s.date)).size;
    const total = live.reduce((n, s) => n + (s.to - s.from + 1), 0);
    const todayNo = this.dayNumber(this.today);
    const loggedToday = this.pagesOn(this.today) > 0;
    const lastDays = Array.from({ length: Math.min(14, todayNo) }, (_, i) =>
      addDays(this.today, i - Math.min(14, todayNo) + 1),
    );
    const lit = lastDays.filter((d) => this.pagesOn(d) > 0).length;
    const lights = lastDays.map((d) =>
      this.pagesOn(d) > 0
        ? ("lit" as const)
        : d === this.today
          ? ("today-unlogged" as const)
          : ("rest" as const),
    );
    const currentMonth = monthOf(this.today);
    const folded = this.months
      .filter((m) => m !== currentMonth && this.readingDays(m).length > 0)
      .reverse()
      .map((m) => {
        const pages = live
          .filter((s) => monthOf(s.date) === m)
          .reduce((n, s) => n + (s.to - s.from + 1), 0);
        return {
          key: m,
          name: `${monthNames[parts(`${m}-01`).m - 1] ?? ""} ${String(parts(`${m}-01`).y)}`,
          line: `${plural(this.readingDays(m).length, "reading day")} · ${plural(pages, "page")}`,
        };
      });
    const trashed = this.sessions
      .filter((s) => s.deletedOn !== undefined)
      .sort((a, b) => ((b.deletedOn ?? "") > (a.deletedOn ?? "") ? 1 : -1));
    const days: Record<string, Day> = {};
    for (const key of this.months) {
      const first = `${key}-01`;
      for (let n = 0; ; n++) {
        const date = addDays(first, n);
        if (monthOf(date) !== key || date > this.today) break;
        days[date] = this.dayDetail(date);
      }
    }
    return {
      today: this.today,
      readingPosition: 6,
      subtitle: `${plural(readingDays, "reading day")} out of ${String(todayNo)}`,
      firstDay: live.length === 0,
      strip: {
        today: {
          label: "Today",
          value: `Day ${String(todayNo)}`,
          unit: "",
          lines: [
            "Last 7 days: 10.7 pages a day",
            loggedToday ? "Today is counted" : "Today counts once you log",
          ],
        },
        streaks: {
          label: "Streaks",
          value: live.length === 0 ? "0" : "4",
          unit: "days now",
          lines: ["Longest: 21 days", live.length === 0 ? "No reading days yet" : "Since 15 Dec"],
          lights,
          lightsLabel: `Last ${plural(lastDays.length, "day")}: ${plural(lit, "reading day")}, ${loggedToday ? "including today" : "today not logged yet"}`,
        },
        days: {
          label: "Days",
          value: String(readingDays),
          unit: "reading",
          lines: [plural(todayNo - readingDays, "rest day"), `of ${String(todayNo)} days counted`],
        },
        pages: {
          label: "Pages",
          value: String(total),
          unit: "in total",
          lines: ["18.8 per reading day", "Best day: 65 · 10 Aug 2026"],
        },
      },
      calendar: {
        months: this.months.map((m) => this.calendarMonth(m)),
        rows: [this.months],
      },
      days,
      diary: {
        current: {
          key: currentMonth,
          name: monthNames[parts(`${currentMonth}-01`).m - 1] ?? "",
          page: this.page(currentMonth, {}),
        },
        folded,
      },
      trash: {
        label: `Recently deleted (${String(trashed.length)})`,
        items: trashed.map((s) => ({
          id: s.id,
          version: s.version,
          title: s.title,
          line: `p. ${String(s.from)}–${String(s.to)} · deleted ${short(s.deletedOn ?? "")}`,
        })),
      },
    };
  }

  private calendarMonth(key: string): Month {
    const first = `${key}-01`;
    const name = monthNames[parts(first).m - 1] ?? "";
    const days: Month["days"] = [];
    const rows: Month["rows"] = [];
    for (let n = 0; ; n++) {
      const date = addDays(first, n);
      if (monthOf(date) !== key) break;
      const toCome = date > this.today;
      const today = date === this.today;
      const pages = this.pagesOn(date);
      const shade = shadeOf(pages);
      const label = toCome
        ? `${long(date)}: still to come`
        : today
          ? `${long(date)}, today: ${pages === 0 ? "no pages yet" : plural(pages, "page")}`
          : `${long(date)}: ${pages === 0 ? "rest day" : plural(pages, "page")}`;
      days.push({ date, shade, label, today, toCome });
      if (!toCome)
        rows.push({
          date,
          dateText: today ? `${short(date)} (today)` : short(date),
          pages: String(pages),
          amount: today && pages === 0 ? "Not logged yet" : amountWords[shade],
        });
    }
    return {
      key,
      name,
      blanks: (new Date(utc(first)).getUTCDay() + 6) % 7,
      days,
      caption: `Pages read each day, ${name} ${String(parts(first).y)}`,
      chip: name,
      rows,
    };
  }

  private dayDetail(date: string): Day {
    const sessions = this.live().filter((s) => s.date === date);
    const pages = this.pagesOn(date);
    const base = `${weekday(date)} · day ${String(this.dayNumber(date))}`;
    return {
      date,
      heading: short(date),
      meta: pages === 0 ? base : `${base} · ${plural(pages, "page")}`,
      sessions: sessions.map((s) => ({
        id: s.id,
        title: s.title,
        range: `p. ${String(s.from)}–${String(s.to)}`,
        pages: String(s.to - s.from + 1),
        line: s.chapters === undefined ? s.kind : `${s.kind} · ${s.chapters}`,
      })),
      empty:
        sessions.length > 0
          ? undefined
          : date === this.today
            ? "Nothing logged yet today."
            : "No sessions on this day.",
    };
  }

  /** A month's diary page: the first, the one after `before`, or down to `through`. */
  page(month: string, from: { before?: string; through?: string }): Page {
    const days = this.readingDays(month);
    const begin = from.before === undefined ? 0 : days.findIndex((d) => d < (from.before ?? ""));
    if (begin < 0) return { entries: [] };
    let end = Math.min(begin + pageSize, days.length);
    if (from.through !== undefined) {
      const at = days.indexOf(from.through);
      if (at >= 0) {
        const count = at + 1 - begin;
        end = Math.min(begin + count + ((pageSize - (count % pageSize)) % pageSize), days.length);
      }
    }
    const shown = days.slice(begin, end);
    const entries: Entry[] = [];
    shown.forEach((date, i) => {
      const before = shown[i - 1];
      if (before !== undefined) {
        const gap = (utc(before) - utc(date)) / 86_400_000 - 1;
        if (gap > 0) {
          const a = addDays(date, 1);
          const b = addDays(before, -1);
          entries.push({
            kind: "rest",
            key: `rest-${a}`,
            text: `${plural(gap, "rest day")} · ${gap === 1 ? short(a) : `${String(parts(a).d)}–${short(b)}`}`,
          });
        }
      }
      const sessions = this.live().filter((s) => s.date === date);
      const pages = this.pagesOn(date);
      entries.push({
        kind: "day",
        key: date,
        date,
        heading: short(date),
        meta: `${weekday(date)} · day ${String(this.dayNumber(date))} · ${plural(pages, "page")}`,
        shade: shadeOf(pages),
        sessions: sessions.map((s) => ({
          id: s.id,
          version: s.version,
          title: s.title,
          kind: s.kind,
          range: `p. ${String(s.from)}–${String(s.to)}`,
          pages: String(s.to - s.from + 1),
          chapters: s.chapters,
          reread: s.reread === true,
          estimated: s.estimated === true,
          note: s.note,
          ribbon: { done: s.from - 1, to: s.to, total: 160, reread: s.reread === true },
          meta: `${s.kind} · ${long(date)} · day ${String(this.dayNumber(date))}`,
          pagesLine: `p. ${String(s.from)}–${String(s.to)} · ${plural(s.to - s.from + 1, "page")}`,
        })),
      });
    });
    const left = days.length - end;
    const last = shown.at(-1);
    return left > 0 && last !== undefined
      ? {
          entries,
          more: {
            label: left === 1 ? "Show the other day" : `Show the other ${String(left)} days`,
            before: last,
          },
        }
      : { entries };
  }

  /** Moves a session to the Trash; `undefined` is a stale version. */
  remove(id: string, baseVersion: number): Schemas["SessionDeleted"] | undefined {
    const s = this.live().find((x) => x.id === id);
    if (s === undefined || s.version !== baseVersion) return undefined;
    s.deletedOn = this.today;
    s.version += 1;
    return { id: s.id, version: s.version, message: "Session deleted" };
  }

  /** Brings a session back; `undefined` is a stale version. */
  restore(id: string, baseVersion: number): Schemas["SessionRestored"] | undefined {
    const s = this.sessions.find((x) => x.id === id && x.deletedOn !== undefined);
    if (s === undefined || s.version !== baseVersion) return undefined;
    s.deletedOn = undefined;
    s.version += 1;
    return { id: s.id, version: s.version, message: "Session restored", overlaps: false };
  }
}
