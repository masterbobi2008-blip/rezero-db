// A STAND-IN FOR THE SERVER, phase 27 only: the one place in the web app that works out the
// Daily Log (a recorded exception to "no maths in React", like phase 24's Log reading
// stand-in). It turns the made-up sessions in `sample.ts` into the view the server will send
// in phase 28 (`model.ts`), so the page itself only shows what it is given. Phase 28 moves
// these rules to Go (03, "Daily stats"; `journey.DailyStats` already has the numbers) and
// deletes this file.
//
// Two decimals ("18.8 per reading day", "10.7 pages a day") must be rounded half away from
// zero, as Go does. The lint ban on Math.round and friends stays: they are worked out here in
// whole numbers (tenths), which is exact, and nowhere else in the app.

import {
  formatCount,
  formatDate,
  formatDecimal,
  formatPages,
  formatShortDate,
  formatWeekday,
  formatWhole,
} from "../../format/format";
import type {
  Calendar,
  CalendarMonth,
  DailyLogSource,
  DailyLogView,
  DayDetail,
  DiaryDay,
  DiaryEntry,
  DiaryPage,
  DiarySession,
  LightState,
  Shade,
  Strip,
  TrashItem,
} from "./model";
import type { Kind, SampleItem, SampleSession } from "./sample";

export interface StandInInput {
  /** Today in Sofia ("2026-12-19"). */
  today: string;
  /** The first counted day ("2026-07-01"). */
  firstDay: string;
  items: Readonly<Record<string, SampleItem>>;
  /** In log order. */
  sessions: readonly SampleSession[];
  trash: readonly { session: SampleSession; deletedOn: string }[];
}

/** How many reading days the diary shows at a time (Bobi's pick 15). */
export const diaryStep = 20;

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

const kindWords: Readonly<Record<Kind, string>> = {
  volume: "Volume",
  story: "Side story",
  other: "Something else",
};

// --- Dates (plain "YYYY-MM-DD" strings, worked out in UTC so no time zone moves them) -----

const dayMs = 86_400_000;

function toMs(date: string): number {
  const [y = 0, m = 1, d = 1] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function addDays(date: string, n: number): string {
  return fromMs(toMs(date) + n * dayMs);
}

/** Days from `a` to `b`. */
function between(a: string, b: string): number {
  return (toMs(b) - toMs(a)) / dayMs;
}

function monthKey(date: string): string {
  return date.slice(0, 7);
}

function monthName(key: string): string {
  return monthNames[Number(key.slice(5, 7)) - 1] ?? "";
}

function monthTitle(key: string): string {
  return `${monthName(key)} ${key.slice(0, 4)}`;
}

function nextMonth(key: string): string {
  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(5, 7));
  return m === 12 ? `${String(y + 1)}-01` : `${String(y)}-${String(m + 1).padStart(2, "0")}`;
}

/** Every date of a month, oldest first. */
function monthDates(key: string): string[] {
  const out: string[] = [];
  for (let d = `${key}-01`; monthKey(d) === key; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Empty cells before the 1st, with weeks starting on Monday. */
function blanksBefore(key: string): number {
  return (new Date(toMs(`${key}-01`)).getUTCDay() + 6) % 7;
}

// --- Numbers ----------------------------------------------------------------------------

/** n ÷ d to one decimal, half away from zero (n ≥ 0, d > 0), in whole tenths: "18.8". */
function oneDecimal(n: number, d: number): string {
  const twice = 20 * n + d;
  const tenths = (twice - (twice % (2 * d))) / (2 * d);
  return formatDecimal(`${String((tenths - (tenths % 10)) / 10)}.${String(tenths % 10)}`);
}

function shadeOf(pages: number): Shade {
  if (pages === 0) return 0;
  if (pages < 10) return 1;
  if (pages < 20) return 2;
  if (pages < 35) return 3;
  return 4;
}

const amountWords: Readonly<Record<Shade, string>> = {
  0: "Rest day",
  1: "1–9 pages",
  2: "10–19 pages",
  3: "20–34 pages",
  4: "35 or more",
};

function pagesOf(s: SampleSession): number {
  return s.to - s.from + 1;
}

// --- Chapters ---------------------------------------------------------------------------

/** "Chapter 2–3" for a run of numbered chapters; otherwise the names with commas. */
function partNames(names: readonly string[]): string {
  const numbers = names.map((n) => /^Chapter (\d+)$/.exec(n)?.[1]).map(Number);
  const run =
    names.length > 1 &&
    numbers.every((n, i) => !Number.isNaN(n) && (i === 0 || n === (numbers[i - 1] ?? 0) + 1));
  return run
    ? `Chapter ${String(numbers[0])}–${String(numbers[numbers.length - 1])}`
    : names.join(", ");
}

/** Bobi's wording (picks): "Chapter 2–3 · finishes Chapter 2". Undefined without a chapter map. */
function chapterLine(item: SampleItem, from: number, to: number): string | undefined {
  if (item.chapters === undefined) return undefined;
  const covered = item.chapters.filter((c) => c.first <= to && c.last >= from);
  if (covered.length === 0) return undefined;
  const finished = covered.filter((c) => c.last >= from && c.last <= to);
  const text = partNames(covered.map((c) => c.name));
  return finished.length > 0
    ? `${text} · finishes ${partNames(finished.map((c) => c.name))}`
    : text;
}

// --- The view ---------------------------------------------------------------------------

export function buildSource(input: StandInInput): DailyLogSource {
  const { today, firstDay, items } = input;
  const sessions = input.sessions.filter((s) => s.date <= today);
  const itemOf = (s: SampleSession): SampleItem => {
    const item = items[s.item];
    if (item === undefined) throw new Error(`no sample item ${s.item}`);
    return item;
  };
  const dayNumber = (date: string) => between(firstDay, date) + 1;

  const pagesOn = new Map<string, number>();
  const byDate = new Map<string, SampleSession[]>();
  for (const s of sessions) {
    pagesOn.set(s.date, (pagesOn.get(s.date) ?? 0) + pagesOf(s));
    byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]);
  }
  const pages = (date: string) => pagesOn.get(date) ?? 0;

  // The counted days, oldest first, with their streaks (03).
  const counted: string[] = [];
  for (let d = firstDay; d <= today; d = addDays(d, 1)) counted.push(d);
  const streakOn = new Map<string, number>();
  let run = 0;
  let longest = 0;
  for (const d of counted) {
    run = pages(d) > 0 ? run + 1 : 0;
    streakOn.set(d, run);
    longest = Math.max(longest, run);
  }
  const todayLogged = pages(today) > 0;
  const current = todayLogged
    ? (streakOn.get(today) ?? 0)
    : (streakOn.get(addDays(today, -1)) ?? 0);
  const reading = counted.filter((d) => pages(d) > 0).length;
  const rest = counted.length - reading;
  const total = sessions.reduce((sum, s) => sum + pagesOf(s), 0);
  let best: { date: string; pages: number } | null = null;
  for (const d of counted) if (pages(d) > (best?.pages ?? 0)) best = { date: d, pages: pages(d) };
  let lastSeven = 0;
  for (let i = 0; i < 7; i++) lastSeven += pages(addDays(today, -i));

  // The streak's lights: the last 14 counted days, oldest at the left.
  const lightDays = counted.slice(-14);
  const lights: LightState[] = lightDays.map((d) =>
    pages(d) > 0 ? "reading" : d === today ? "today-unlogged" : "rest",
  );
  const lit = lights.filter((l) => l === "reading").length;
  const lightsLabel = todayLogged
    ? `Last ${formatCount(lightDays.length, "day")}: ${formatCount(lit, "reading day")}, including today`
    : lightDays.length === 1
      ? "Today: not logged yet"
      : `Last ${formatCount(lightDays.length, "day")}: ${formatCount(lit, "reading day")}, today not logged yet`;

  const strip: Strip = {
    today: {
      label: "Today",
      value: `Day ${formatWhole(dayNumber(today))}`,
      unit: "",
      lines: [
        formatDate(today),
        total === 0
          ? "Last 7 days: no pages yet"
          : `Last 7 days: ${oneDecimal(lastSeven, 7)} pages a day`,
      ],
    },
    streaks: {
      label: "Streaks",
      value: formatWhole(current),
      unit: current === 1 ? "day now" : "days now",
      lines: [
        `Longest: ${formatCount(longest, "day")}`,
        todayLogged ? "Today is counted" : "Today counts once you log",
      ],
      lights,
      lightsLabel,
    },
    days: {
      label: "Days",
      value: formatWhole(reading),
      unit: "reading",
      lines: [formatCount(rest, "rest day"), `of ${formatCount(counted.length, "day")} counted`],
    },
    pages: {
      label: "Pages",
      value: formatWhole(total),
      unit: "in total",
      lines: [
        reading === 0 ? "No reading days yet" : `${oneDecimal(total, reading)} per reading day`,
        best === null
          ? "Best day: none yet"
          : `Best day: ${formatWhole(best.pages)} · ${formatDate(best.date)}`,
      ],
    },
  };

  // --- The calendar ---
  const monthKeys: string[] = [];
  for (let k = monthKey(firstDay); k <= monthKey(today); k = nextMonth(k)) monthKeys.push(k);
  const manyYears = monthKeys.some((k) => k.slice(0, 4) !== monthKeys[0]?.slice(0, 4));
  const cellLabel = (d: string): string => {
    if (d > today) return `${formatDate(d)}: still to come`;
    const p = pages(d);
    if (d === today)
      return `${formatDate(d)}, today: ${p > 0 ? formatCount(p, "page") : "no pages yet"}`;
    return `${formatDate(d)}: ${p > 0 ? formatCount(p, "page") : "rest day"}`;
  };
  const months: CalendarMonth[] = monthKeys.map((key) => {
    const dates = monthDates(key).filter((d) => d >= firstDay);
    return {
      key,
      name: monthName(key),
      blanks: blanksBefore(key),
      days: dates.map((d) => ({
        date: d,
        shade: d > today ? 0 : shadeOf(pages(d)),
        label: cellLabel(d),
        today: d === today,
        toCome: d > today,
      })),
      caption: `Pages read each day, ${monthTitle(key)}`,
      chip: manyYears ? monthTitle(key) : monthName(key),
      rows: dates
        .filter((d) => d <= today)
        .map((d) => ({
          date: d,
          dateText: d === today ? `${formatShortDate(d)} (today)` : formatShortDate(d),
          pages: formatWhole(pages(d)),
          amount: d === today && pages(d) === 0 ? "Not logged yet" : amountWords[shadeOf(pages(d))],
        })),
    };
  });
  // The laptop's rows: half-years, newest first.
  const halves = new Map<string, string[]>();
  for (const key of monthKeys) {
    const half = `${key.slice(0, 4)}-${Number(key.slice(5, 7)) <= 6 ? "1" : "2"}`;
    halves.set(half, [...(halves.get(half) ?? []), key]);
  }
  const calendar: Calendar = { months, rows: [...halves.values()].reverse() };

  // --- Sessions as the page writes them ---
  const diarySession = (s: SampleSession): DiarySession => {
    const item = itemOf(s);
    const n = pagesOf(s);
    const range = formatPages(s.from, s.to);
    return {
      id: s.id,
      version: 1,
      title: item.title,
      kind: kindWords[item.kind],
      range,
      pages: formatWhole(n),
      chapters: chapterLine(item, s.from, s.to),
      reread: s.reread === true,
      estimated: s.estimated === true,
      note: s.note,
      ribbon:
        item.last === null
          ? null
          : {
              done: s.from - item.first,
              to: s.to - item.first + 1,
              total: item.last - item.first + 1,
              reread: s.reread === true,
            },
      meta: `${kindWords[item.kind]} · ${formatDate(s.date)} · day ${formatWhole(dayNumber(s.date))}`,
      pagesLine: `${range} · ${formatCount(n, "page")}`,
    };
  };

  const dayMeta = (d: string): string => {
    const p = pages(d);
    const tail = p > 0 ? formatCount(p, "page") : d === today ? "today" : "rest day";
    return `${formatWeekday(d)} · day ${formatWhole(dayNumber(d))} · ${tail}`;
  };

  const days: Record<string, DayDetail> = {};
  for (const d of counted) {
    const list = byDate.get(d) ?? [];
    days[d] = {
      date: d,
      heading: formatShortDate(d),
      meta: dayMeta(d),
      sessions: list.map((s) => {
        const ds = diarySession(s);
        return {
          id: s.id,
          title: ds.title,
          range: ds.range,
          pages: ds.pages,
          line: [
            ds.kind,
            ds.chapters,
            ds.reread ? "Re-read" : undefined,
            ds.estimated ? "Estimated" : undefined,
          ]
            .filter((x) => x !== undefined)
            .join(" · "),
        };
      }),
      empty:
        list.length > 0
          ? undefined
          : d === today
            ? "Nothing logged yet today."
            : "No sessions on this day.",
    };
  }

  // --- The diary: one month's reading days, newest first, with the rest days between ---
  const restText = (run: readonly string[]): string => {
    const newest = run[0] ?? "";
    const oldest = run[run.length - 1] ?? "";
    if (run.length === 1) return `1 rest day · ${formatShortDate(oldest)}`;
    const span = `${String(Number(oldest.slice(8)))}–${formatShortDate(newest)}`;
    return `${formatCount(run.length, "rest day")} · ${span}`;
  };
  const monthEntries = (key: string): DiaryEntry[] => {
    const dates = monthDates(key)
      .filter((d) => d >= firstDay && d <= today && !(d === today && !todayLogged))
      .reverse();
    const out: DiaryEntry[] = [];
    let restRun: string[] = [];
    const flush = () => {
      if (restRun.length > 0)
        out.push({ kind: "rest", key: `rest-${restRun[0] ?? ""}`, text: restText(restRun) });
      restRun = [];
    };
    for (const d of dates) {
      if (pages(d) === 0) {
        restRun.push(d);
        continue;
      }
      flush();
      const day: DiaryDay = {
        kind: "day",
        date: d,
        heading: formatShortDate(d),
        meta: dayMeta(d),
        shade: shadeOf(pages(d)) as Exclude<Shade, 0>,
        sessions: (byDate.get(d) ?? []).map(diarySession),
      };
      out.push(day);
    }
    flush();
    return out;
  };

  const pageOf = (key: string, cursor: number, size: number): DiaryPage => {
    const all = monthEntries(key);
    const totalDays = all.filter((e) => e.kind === "day").length;
    const entries: DiaryEntry[] = [];
    let before = 0;
    for (const e of all) {
      const inPage =
        before >= cursor &&
        (before < cursor + size ||
          (e.kind === "rest" && before === totalDays && totalDays <= cursor + size));
      if (inPage) entries.push(e);
      if (e.kind === "day") before += 1;
    }
    const left = totalDays - (cursor + size);
    return {
      entries,
      more:
        left > 0
          ? {
              label: left === 1 ? "Show the other day" : `Show the other ${formatWhole(left)} days`,
              cursor: String(cursor + size),
            }
          : null,
    };
  };

  const currentKey = monthKey(today);
  const folded = monthKeys
    .filter((k) => k !== currentKey)
    .reverse()
    .map((key) => {
      const dates = monthDates(key).filter((d) => d >= firstDay && d <= today);
      const r = dates.filter((d) => pages(d) > 0).length;
      const p = dates.reduce((sum, d) => sum + pages(d), 0);
      return {
        key,
        name: monthTitle(key),
        line:
          r === 0
            ? "No reading days"
            : `${formatCount(r, "reading day")} · ${formatCount(p, "page")}`,
      };
    });

  const trash: TrashItem[] = input.trash.map(({ session, deletedOn }) => ({
    id: session.id,
    title: itemOf(session).title,
    line: `${formatPages(session.from, session.to)} · deleted ${formatShortDate(deletedOn)}`,
  }));

  const view: DailyLogView = {
    today,
    subtitle:
      reading === 0
        ? "No reading days yet"
        : `${formatCount(reading, "reading day")} out of ${formatWhole(counted.length)}`,
    firstDay: total === 0 && counted.length === 1,
    strip,
    calendar,
    days,
    diary: {
      current: {
        key: currentKey,
        name: monthTitle(currentKey),
        page: pageOf(currentKey, 0, diaryStep),
      },
      folded,
    },
    trash: { label: `Recently deleted (${formatWhole(trash.length)})`, items: trash },
  };

  return {
    view,
    diary: (month, cursor) => pageOf(month, cursor === null ? 0 : Number(cursor), diaryStep),
  };
}
