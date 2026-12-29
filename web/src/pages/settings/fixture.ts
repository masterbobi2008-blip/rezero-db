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
    pushAfterSave: true,
    behind: false,
    again: false,
    plate: { text: "No sheet linked yet" },
  },
  good: {
    state: "good",
    title: "Your sheet is up to date",
    text: "Pushed today at 21:38",
    name: "Made-up sheet (gen 2 test)",
    pushAfterSave: true,
    behind: false,
    again: false,
    line: { problem: false, title: "Everything is all right", text: "Sheet written at 21:38" },
    plate: { when: "Today at 21:38", text: "Everything is in your sheet" },
  },
  pushing: {
    state: "pushing",
    title: "Writing to your sheet…",
    text: "This takes a few seconds",
    name: "Made-up sheet (gen 2 test)",
    pushAfterSave: true,
    behind: true,
    again: false,
    line: { problem: false, title: "Everything is all right", text: "Sheet written at 21:38" },
    plate: { when: "Today at 21:38", text: "A change waits" },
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
      title: "Your sheet is behind",
      text: "Sheet written yesterday at 21:38",
    },
    plate: {
      when: "Yesterday at 21:38",
      text: "A change waits",
      failed: "20:52 failed",
      errorId: "E-7K2M4P",
    },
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
      title: "The app can’t open your sheet any more",
      text: "Sheet written yesterday at 21:38",
    },
    plate: { when: "Yesterday at 21:38", text: "A change waits" },
  },
} satisfies Record<string, Schemas["SheetView"]>;
