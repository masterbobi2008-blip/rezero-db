import type { Schemas } from "../../api/client";

// Made-up answers of Settings (phase 68), for the tests only: never imported by the app.

export const settings: Schemas["Settings"] = {
  version: 4,
  listDensity: "comfortable",
  showAllCovers: false,
  englishVolumes: 30,
};

export const view: Schemas["SettingsView"] = {
  settings,
  englishLowest: 6,
  englishMost: 46,
  rubric: { code: "v3", name: "Made-up Index", stamp: "s1", since: "2026-06-14" },
};

/** Seven volumes reached, one of them with a picture, and one stored picture further on. */
export const spines: Schemas["SpinesView"] = {
  volumes: Array.from({ length: 30 }, (_, i) => ({
    number: i + 1,
    stored: i + 1 === 9,
    reached: i < 7,
  })),
};

export const log: Schemas["AppLog"] = {
  days: [
    {
      date: "2026-12-29",
      name: "Today",
      lines: [
        { id: "a", time: "21:38", what: "Signed in", result: "Done", problem: false, details: [] },
        {
          id: "b",
          time: "20:52",
          what: "Stats",
          result: "The app couldn’t answer",
          problem: true,
          errorId: "E-7K2M4P",
          details: [
            { label: "What", value: "Stats. The app couldn’t answer." },
            { label: "Why", value: "The database took too long." },
            { label: "Error ID", value: "E-7K2M4P" },
          ],
        },
      ],
    },
    {
      date: "2026-12-27",
      name: "Sunday, 27 Dec 2026",
      lines: [
        { id: "c", time: "9:05", what: "Signed out", result: "Done", problem: false, details: [] },
      ],
    },
  ],
};

/** The Google Sheet in every state its room has (phase 71). */
export const sheets = {
  none: {
    state: "none",
    title: "No sheet linked yet",
    text: "The app can keep a copy of your reading and scores in a Google Sheet.",
    shareWith: "made-up@example.com",
    pushAfterSave: true,
    behind: false,
    again: false,
    plate: { text: "No sheet linked yet" },
    pull: { text: "No sheet linked yet" },
  },
  good: {
    state: "good",
    title: "Your sheet is up to date",
    text: "Pushed today at 21:38",
    name: "Made-up sheet (gen 2 test)",
    pushAfterSave: true,
    behind: false,
    again: false,
    line: {
      problem: false,
      room: "app",
      title: "Everything is all right",
      text: "Sheet written at 21:38",
    },
    lastPull: "Last pull 12 Dec 2026, 18:05",
    plate: { when: "Today at 21:38", text: "Everything is in your sheet" },
    pull: { when: "12 Dec 2026, 18:05", text: "7 changes taken" },
  },
  pushing: {
    state: "pushing",
    title: "Writing to your sheet…",
    text: "This takes a few seconds",
    name: "Made-up sheet (gen 2 test)",
    pushAfterSave: true,
    behind: true,
    again: false,
    line: {
      problem: false,
      room: "app",
      title: "Everything is all right",
      text: "Sheet written at 21:38",
    },
    plate: { when: "Today at 21:38", text: "A change waits" },
    pull: { text: "Not pulled yet" },
  },
  behind: {
    state: "behind",
    title: "Your sheet is behind",
    text: "Google didn’t answer at 20:52. The app tries again every minute while it is open.",
    errorId: "E-7K2M4P",
    name: "Made-up sheet (gen 2 test)",
    pushAfterSave: true,
    behind: true,
    again: true,
    line: {
      problem: true,
      room: "sheet",
      title: "Your sheet is behind",
      text: "Sheet written yesterday at 21:38",
    },
    plate: {
      when: "Yesterday at 21:38",
      text: "A change waits",
      failed: "20:52 failed",
      errorId: "E-7K2M4P",
    },
    pull: { text: "Not pulled yet", failed: "20:50 failed", errorId: "E-4M8RTD" },
  },
  lost: {
    state: "lost",
    title: "The app can’t open your sheet any more",
    text: "Share it with the app again, as Editor, or change the link.",
    errorId: "E-7K2M4P",
    name: "Made-up sheet (gen 2 test)",
    pushAfterSave: false,
    behind: true,
    again: false,
    line: {
      problem: true,
      room: "sheet",
      title: "The app can’t open your sheet any more",
      text: "Sheet written yesterday at 21:38",
    },
    plate: { when: "Yesterday at 21:38", text: "A change waits" },
    pull: { text: "Not pulled yet" },
  },
} satisfies Record<string, Schemas["SheetView"]>;

const backup = (n: number, when: string, size = "1.2 MB"): Schemas["BackupRow"] => ({
  id: `b${String(n)}`,
  when,
  size,
});
const kept = [
  backup(1, "30 Dec 2026, 01:06"),
  backup(2, "29 Dec 2026, 01:06"),
  backup(3, "28 Dec 2026, 21:40"),
  backup(4, "28 Dec 2026, 01:07"),
  backup(5, "27 Dec 2026, 01:06"),
  backup(6, "26 Dec 2026, 01:06", "1.1 MB"),
];

const checks: Schemas["BackupCheck"][] = [
  { state: "checking", text: "Checking…" },
  { state: "good", text: "All right, checked today" },
  { state: "bad", text: "2 tables are damaged (check.tables_damaged)" },
  { state: "unfinished", text: "The check didn’t work (blob.http_500)" },
];

/** The backups in every state their room has (phase 73). */
export const backups = {
  none: {
    state: "none",
    title: "Backups aren’t set up yet",
    text: "The app needs its keys for them on the server first.",
    canBackUp: false,
    backups: [],
    plate: { text: "No backup yet" },
  },
  empty: {
    state: "empty",
    title: "No backup yet",
    text: "Press Back up now to make the first one. After that the app makes one every night.",
    canBackUp: true,
    backups: [],
    plate: { text: "No backup yet" },
  },
  good: {
    state: "good",
    title: "Your data is backed up",
    text: "Today at 01:06, 1.2 MB",
    laptop: "On your laptop since 30 Dec 2026, 20:14",
    canBackUp: true,
    backups: kept,
    plate: { when: "Today at 01:06", text: "1.2 MB, 6 backups kept" },
  },
  /** After "Check this backup", with every answer it has (phase 74). */
  checked: {
    state: "good",
    title: "Your data is backed up",
    text: "Today at 01:06, 1.2 MB",
    laptop: "On your laptop since 30 Dec 2026, 20:14",
    canBackUp: true,
    backups: kept.slice(0, 4).map((one, i) => ({ ...one, check: checks[i] })),
    plate: { when: "Today at 01:06", text: "1.2 MB, 4 backups kept" },
  },
  old: {
    state: "old",
    title: "Last backup 4 days ago",
    text: "26 Dec 2026, 01:06, 1.1 MB",
    laptop: "Not on your laptop yet",
    canBackUp: true,
    backups: kept.slice(5),
    plate: { when: "26 Dec 2026, 01:06", text: "1.1 MB, 1 backup kept" },
  },
  running: {
    state: "running",
    title: "Backing up…",
    text: "This takes about a minute. You can leave this page.",
    laptop: "Not on your laptop yet",
    canBackUp: true,
    backups: kept.slice(1),
    plate: { when: "Yesterday at 01:06", text: "1.2 MB, 5 backups kept" },
  },
  failed: {
    state: "failed",
    title: "The backup didn’t work",
    text: "Your older backups are safe.",
    errorId: "E-4M8RTD",
    laptop: "The newest one on your laptop is from 28 Dec 2026, 01:07",
    canBackUp: true,
    backups: kept.slice(1),
    plate: {
      when: "Yesterday at 01:06",
      text: "1.2 MB, 5 backups kept",
      failed: "01:06 failed",
      errorId: "E-4M8RTD",
    },
  },
} satisfies Record<string, Schemas["BackupsView"]>;

/** The line at the top when the backup is what is wrong. */
export const oldBackupLine: Schemas["SettingsLine"] = {
  problem: true,
  room: "backups",
  title: "Last backup 4 days ago",
  text: "26 Dec 2026, 01:06. Everything else is all right.",
};

type Side = Schemas["PullSide"];
const partNames = ["Character", "World", "Reach", "Craft"];
const band = (number: number, name: Schemas["ScoreBand"]["name"]): Schemas["ScoreBand"] => ({
  number,
  name,
  range: "made up",
  label: `Made-up band ${String(number)}`,
});
const [orange, yellow, green, teal] = [
  band(2, "orange"),
  band(3, "yellow"),
  band(4, "green"),
  band(5, "teal"),
];

/** The four numbers and the score; `was` holds the app's where the sheet says something else. */
const rated = (
  numbers: string[],
  score: string,
  band: Schemas["ScoreBand"],
  was: (string | undefined)[] = [],
): Side => ({
  parts: numbers.map((shown, i) => {
    const old = was[i];
    return old === undefined
      ? { shown }
      : { shown, changed: `${partNames[i] ?? ""} ${shown}, was ${old}` };
  }),
  score: {
    exact: score,
    shown: score,
    band,
  },
});
const says = (words: string): Side => ({ words, parts: [] });
const first = ["empty", "empty", "empty", "empty"];

const offers: Schemas["PullOffer"][] = [
  {
    stamp: "p1",
    kind: "rating",
    name: "The Quiet Festival",
    app: rated(["3.89", "1.25", "0.49", "0.50"], "6.11", teal),
    sheet: rated(["3.89", "1.75", "0.49", "0.50"], "6.36", teal, [undefined, "1.25"]),
  },
  {
    stamp: "p2",
    kind: "rating",
    name: "Tea Leaves for Beginners",
    app: rated(["3.79", "0.92", "0.92", "−1.50"], "3.93", orange),
    sheet: rated(["3.79", "0.92", "0.92", "−1.00"], "4.43", yellow, [
      undefined,
      undefined,
      undefined,
      "−1.50",
    ]),
  },
  {
    stamp: "p3",
    kind: "rating",
    name: "An Alternate Ending",
    note: "Rated for the first time",
    app: says("No rating yet"),
    sheet: rated(["3.00", "1.00", "2.00", "0.00"], "5.00", green, first),
  },
  {
    stamp: "p4",
    kind: "by_name",
    name: "Made-up Story With a Rather Long Name That Has to Wrap",
    note: "Not linked yet",
    app: says("In the app"),
    sheet: says("No App Id yet"),
  },
  {
    stamp: "p5",
    kind: "new",
    name: "The Night Ferry",
    note: "New row",
    app: says("Not in the app"),
    sheet: rated(["2.80", "2.20", "1.40", "0.30"], "5.25", green, first),
  },
  {
    stamp: "p6",
    kind: "new",
    name: "The Visitor’s Book",
    note: "New row",
    app: says("Not in the app"),
    sheet: says("No rating yet"),
  },
];
const parts = [
  { name: "Character", short: "Char." },
  { name: "World", short: "World" },
  { name: "Reach", short: "Reach" },
  { name: "Craft", short: "Craft" },
];
const notPulled = [
  { row: 9, name: "A Half-Written Rating", why: "Craft holds words, not a number." },
  { row: 14, name: "Twice Told", why: "This name stands twice in the sheet." },
  { row: 15, name: "Twice Told", why: "This name stands twice in the sheet." },
  { row: 21, name: "Before Any Heading", why: "There is no arc above it." },
  { row: 30, name: "A Stray Id", why: "Its App Id isn’t one of your stories." },
  { row: 31, name: "One More Row", why: "Its App Id stands twice in the sheet." },
];
const without = { parts: [], offers: [], notPulled: [] };

/** What Pull answers (phase 72). */
export const pulls = {
  offers: {
    state: "offers",
    summary: "3 changed ratings, 2 new rows, 1 row to link",
    parts,
    offers,
    notPulled,
  },
  unchanged: {
    ...without,
    state: "unchanged",
    title: "Nothing new in your sheet",
    text: "Your last pull was on 12 Dec 2026, at 18:05. Nothing changed since then.",
  },
  unlinked: {
    ...without,
    state: "unlinked",
    title: "No sheet linked yet",
    text: "Link your sheet first, then the app can read it.",
  },
  failed: {
    ...without,
    state: "failed",
    title: "Your sheet couldn’t be read",
    text: "Google didn’t answer at 20:52. Try again in a minute.",
    errorId: "E-7K2M4P",
  },
} satisfies Record<string, Schemas["PullView"]>;
