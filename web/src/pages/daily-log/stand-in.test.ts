import { describe, expect, it } from "vitest";
import type { CalendarDay } from "./model";
import {
  deletedInSample,
  items,
  sessions,
  todaysSession,
  trashed,
  winterSessions,
  type SampleItem,
  type SampleSession,
} from "./sample";
import { buildSource } from "./stand-in";

// The stand-in for phase 28's server (phase 27's recorded exception to "no maths in the
// page"): it must give exactly the words and numbers of Bobi's picks for the made-up sample.

const base = { today: "2026-12-19", firstDay: "2026-07-01", items, trash: trashed };

function day(source: ReturnType<typeof buildSource>, date: string): CalendarDay {
  const found = source.view.calendar.months.flatMap((m) => m.days).find((d) => d.date === date);
  if (found === undefined) throw new Error(`no ${date}`);
  return found;
}

describe("the sample's numbers (the picks' state 1)", () => {
  const source = buildSource({ ...base, sessions });
  const { strip } = source.view;

  it("fills the strip with the picks' words", () => {
    expect(source.view.subtitle).toBe("118 reading days out of 172");
    expect(strip.today).toMatchObject({
      value: "Day 172",
      lines: ["19 Dec 2026", "Last 7 days: 10.7 pages a day"],
    });
    expect(strip.streaks).toMatchObject({
      value: "4",
      unit: "days now",
      lines: ["Longest: 21 days", "Today counts once you log"],
      lightsLabel: "Last 14 days: 10 reading days, today not logged yet",
    });
    expect(strip.streaks.lights).toHaveLength(14);
    expect(strip.streaks.lights.at(-1)).toBe("today-unlogged");
    expect(strip.days).toMatchObject({
      value: "118",
      lines: ["54 rest days", "of 172 days counted"],
    });
    expect(strip.pages).toMatchObject({
      value: "2,214",
      lines: ["18.8 per reading day", "Best day: 65 · 10 Aug 2026"],
    });
  });

  it("words each cell's label, and today's", () => {
    expect(day(source, "2026-12-17").label).toBe("17 Dec 2026: 22 pages");
    expect(day(source, "2026-12-13").label).toBe("13 Dec 2026: rest day");
    expect(day(source, "2026-12-19")).toMatchObject({
      label: "19 Dec 2026, today: no pages yet",
      today: true,
      shade: 0,
    });
  });

  it("starts weeks on Monday: 1 Dec 2026 is a Tuesday, so one blank cell", () => {
    const december = source.view.calendar.months.at(-1);
    expect(december?.blanks).toBe(1);
    expect(source.view.calendar.months[0]?.blanks).toBe(2); // 1 Jul 2026 is a Wednesday
  });

  it("gives the table's caption, row words and today's row", () => {
    const december = source.view.calendar.months.at(-1);
    expect(december?.caption).toBe("Pages read each day, December 2026");
    expect(december?.rows.find((r) => r.date === "2026-12-02")).toMatchObject({
      dateText: "2 Dec",
      amount: "Rest day",
    });
    expect(december?.rows.at(-1)).toMatchObject({
      dateText: "19 Dec (today)",
      amount: "Not logged yet",
    });
  });

  it("words a tapped day, a rest day and today", () => {
    expect(source.view.days["2026-12-17"]).toMatchObject({
      heading: "17 Dec",
      meta: "Thursday · day 170 · 22 pages",
    });
    expect(source.view.days["2026-12-17"]?.sessions[0]?.line).toBe(
      "Volume · Chapter 2–3 · finishes Chapter 2",
    );
    expect(source.view.days["2026-12-14"]?.empty).toBe("No sessions on this day.");
    expect(source.view.days["2026-12-19"]?.empty).toBe("Nothing logged yet today.");
  });

  it("writes the diary newest first, with the rest-day lines between", () => {
    const page = source.diary("2026-12", null);
    const first = page.entries[0];
    expect(first?.kind === "day" && first.meta).toBe("Friday · day 171 · 14 pages");
    expect(page.entries).toContainEqual({
      kind: "rest",
      key: "rest-2026-12-14",
      text: "2 rest days · 13–14 Dec",
    });
    expect(page.more).toBeNull();
  });

  it("folds the earlier months with their lines, and pages them 20 days at a time", () => {
    expect(source.view.diary.folded.map((m) => [m.name, m.line])).toEqual([
      ["November 2026", "21 reading days · 386 pages"],
      ["October 2026", "19 reading days · 373 pages"],
      ["September 2026", "20 reading days · 370 pages"],
      ["August 2026", "25 reading days · 480 pages"],
      ["July 2026", "20 reading days · 360 pages"],
    ]);
    const november = source.diary("2026-11", null);
    expect(november.entries.filter((e) => e.kind === "day")).toHaveLength(20);
    expect(november.more?.label).toBe("Show the other day");
    const rest = source.diary("2026-11", november.more?.cursor ?? null);
    expect(rest.entries.filter((e) => e.kind === "day")).toHaveLength(1);
    expect(rest.more).toBeNull();
    expect(source.diary("2026-08", null).more?.label).toBe("Show the other 5 days");
  });

  it("lists the Trash", () => {
    expect(source.view.trash.label).toBe("Recently deleted (2)");
    expect(source.view.trash.items.map((t) => t.line)).toEqual([
      "p. 1–5 · deleted 18 Dec",
      "p. 107–110 · deleted 18 Dec",
    ]);
  });
});

describe("the other states' numbers", () => {
  it("counts today once it's logged (state 2)", () => {
    const { view } = buildSource({ ...base, sessions: [...sessions, todaysSession] });
    expect(view.subtitle).toBe("119 reading days out of 172");
    expect(view.strip.streaks.value).toBe("5");
    expect(view.strip.streaks.lines[1]).toBe("Today is counted");
    expect(view.strip.days.lines[0]).toBe("53 rest days");
    expect(view.strip.pages.value).toBe("2,222");
    expect(view.strip.pages.lines[0]).toBe("18.7 per reading day");
    expect(view.strip.today.lines[1]).toBe("Last 7 days: 11.9 pages a day");
  });

  it("takes a deleted session out of every number (state 5)", () => {
    const { view } = buildSource({
      ...base,
      sessions: sessions.filter((s) => s.id !== deletedInSample),
    });
    expect(view.strip.pages.value).toBe("2,204");
    expect(view.strip.pages.lines[0]).toBe("18.7 per reading day");
    expect(view.strip.today.lines[1]).toBe("Last 7 days: 9.3 pages a day");
  });

  it("gives day 1 its own words, July alone and the later days still to come (state 8)", () => {
    const source = buildSource({ ...base, today: "2026-07-01", sessions: [], trash: [] });
    const { view } = source;
    expect(view.firstDay).toBe(true);
    expect(view.subtitle).toBe("No reading days yet");
    expect(view.strip.today.lines).toEqual(["1 Jul 2026", "Last 7 days: no pages yet"]);
    expect(view.strip.streaks.lines).toEqual(["Longest: 0 days", "Today counts once you log"]);
    expect(view.strip.streaks.lights).toEqual(["today-unlogged"]);
    expect(view.strip.days.lines).toEqual(["1 rest day", "of 1 day counted"]);
    expect(view.strip.pages.lines).toEqual(["No reading days yet", "Best day: none yet"]);
    expect(view.calendar.rows).toEqual([["2026-07"]]);
    expect(day(source, "2026-07-02")).toMatchObject({
      label: "2 Jul 2026: still to come",
      toCome: true,
    });
    expect(view.trash.items).toEqual([]);
  });

  it("puts the newest half-year row on top after six months (After January)", () => {
    const { view } = buildSource({
      ...base,
      today: "2027-01-20",
      sessions: [...sessions, ...winterSessions],
    });
    expect(view.calendar.rows).toEqual([
      ["2027-01"],
      ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"],
    ]);
    expect(view.diary.current.key).toBe("2027-01");
  });
});

describe("the shades' edges", () => {
  const book: Record<string, SampleItem> = {
    book: { title: "A made-up book", kind: "other", first: 1, last: 500 },
  };
  const pages = [9, 10, 19, 20, 34, 35];
  const daily: SampleSession[] = pages.map((n, i) => ({
    id: `e${String(i)}`,
    date: `2026-07-0${String(i + 1)}`,
    item: "book",
    from: 1,
    to: n,
  }));
  const source = buildSource({
    today: "2026-07-07",
    firstDay: "2026-07-01",
    items: book,
    sessions: daily,
    trash: [],
  });

  it.each([
    [1, 9, 1],
    [2, 10, 2],
    [3, 19, 2],
    [4, 20, 3],
    [5, 34, 3],
    [6, 35, 4],
  ])("1 Jul + %i: %i pages is shade %i", (n, count, shade) => {
    const d = day(source, `2026-07-0${String(n)}`);
    expect(d.shade).toBe(shade);
    expect(d.label).toBe(`${String(n)} Jul 2026: ${String(count)} pages`);
  });

  it("words the table's amounts by shade", () => {
    const rows = source.view.calendar.months[0]?.rows.map((r) => r.amount);
    expect(rows).toEqual([
      "1–9 pages",
      "10–19 pages",
      "10–19 pages",
      "20–34 pages",
      "20–34 pages",
      "35 or more",
      "Not logged yet",
    ]);
  });
});
