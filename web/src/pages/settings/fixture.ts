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
