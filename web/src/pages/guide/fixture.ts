import type { GuideView } from "../../api/calls";
import type { GuideTopic } from "./find";

// The server's answer on a day of the made-up journey (views.MadeUp), for tests only: never
// imported by the app. The sentences are the picks'; every number is made up.

export const guideView: GuideView = {
  topics: [
    {
      drawing: {
        from: "1 Jul, day 1",
        kind: "line",
        marks: [
          {
            at: "11.236",
            size: "0",
          },
          {
            at: "22.472",
            size: "0",
          },
          {
            at: "33.708",
            size: "0",
          },
          {
            at: "44.944",
            size: "0",
          },
          {
            at: "56.18",
            size: "0",
          },
          {
            at: "67.416",
            size: "0",
          },
          {
            at: "78.652",
            size: "0",
          },
          {
            at: "89.888",
            size: "0",
          },
        ],
        to: "28 Sep, day 90",
      },
      id: "journey-day",
      lines: ["28 Sep 2026 − 1 Jul 2026 + 1 = 90"],
      name: "Journey day",
      sentences: [
        "The day you started is day 1, so one is added at the end.",
        "Rest days count too.",
        "The app works this out for today, by the date in Sofia.",
      ],
    },
    {
      drawing: {
        from: "Volumes",
        kind: "pieces",
        marks: [
          {
            at: "0",
            label: "1,379",
            size: "76.611",
          },
          {
            at: "76.611",
            label: "421",
            look: "dashed",
            size: "23.389",
          },
        ],
        to: "Side stories",
      },
      id: "pages-read",
      lines: ["1,379 + 421 = 1,800"],
      name: "Pages read",
      sentences: [
        "Every page you log counts, from the volumes and from the side stories.",
        "A session from page 40 to page 52 is 13 pages, because both ends count.",
        "Pages you read again count in your daily figures, but they never move a book forward.",
      ],
    },
    {
      drawing: {
        from: "day 1",
        kind: "pace",
        marks: [
          {
            at: "0",
            label: "20.0",
            size: "9.091",
          },
          {
            at: "9.091",
            label: "20.0",
            size: "9.091",
          },
          {
            at: "18.182",
            label: "20.0",
            size: "9.091",
          },
          {
            at: "27.273",
            label: "20.0",
            size: "9.091",
          },
          {
            at: "36.364",
            label: "20.0",
            size: "9.091",
          },
          {
            at: "45.455",
            label: "20.0",
            size: "9.091",
          },
          {
            at: "54.545",
            label: "20.0",
            size: "9.091",
          },
          {
            at: "63.636",
            label: "20.0",
            size: "9.091",
          },
          {
            at: "72.727",
            label: "20.0",
            size: "9.091",
          },
          {
            at: "81.818",
            label: "20.0",
            size: "9.091",
          },
          {
            at: "90.909",
            label: "20.0",
            size: "9.091",
          },
        ],
        more: true,
        to: "day 90",
        whole: "1,800 pages",
      },
      id: "pace",
      lines: ["1,800 ÷ 90 = 20.0 a day", "1,800 ÷ 75 reading days = 24.0"],
      name: "Pace",
      sentences: [
        "Your pace shares all your pages out over every day of the journey, rest days too.",
        "Per reading day, only the days you read on count, so that figure is never lower.",
        "Only the answer you see is rounded.",
        "The app goes on with the exact number.",
      ],
    },
    {
      drawing: {
        kind: "bars",
        marks: [
          {
            at: "0",
            label: "0",
            look: "rest",
            size: "0",
            under: "Tue",
          },
          {
            at: "14.286",
            label: "25",
            size: "78.125",
            under: "Wed",
          },
          {
            at: "28.571",
            label: "32",
            size: "100",
            under: "Thu",
          },
          {
            at: "42.857",
            label: "14",
            size: "43.75",
            under: "Fri",
          },
          {
            at: "57.143",
            label: "21",
            size: "65.625",
            under: "Sat",
          },
          {
            at: "71.429",
            label: "28",
            size: "87.5",
            under: "Sun",
          },
          {
            at: "85.714",
            label: "0",
            look: "rest",
            size: "0",
            under: "Mon",
          },
        ],
      },
      id: "home-and-stats",
      lines: ["120 ÷ 7 = 17.1 a day"],
      name: "Home and Stats",
      sentences: [
        "The last 7 days are today and the six days before it, always shared out over 7.",
        "Weeks run from Monday to Sunday.",
        "A week that isn’t full yet, like the first and this one, is drawn lighter.",
        "The average score on Stats uses only stories with a score.",
      ],
    },
    {
      about: "Volume 5",
      drawing: {
        from: "8 Sep",
        kind: "dots",
        marks: [
          {
            at: "0",
            size: "6.25",
          },
          {
            at: "6.25",
            size: "6.25",
          },
          {
            at: "12.5",
            look: "rest",
            size: "6.25",
          },
          {
            at: "18.75",
            size: "6.25",
          },
          {
            at: "25",
            size: "6.25",
          },
          {
            at: "31.25",
            size: "6.25",
          },
          {
            at: "37.5",
            size: "6.25",
          },
          {
            at: "43.75",
            size: "6.25",
          },
          {
            at: "50",
            look: "rest",
            size: "6.25",
          },
          {
            at: "56.25",
            size: "6.25",
          },
          {
            at: "62.5",
            size: "6.25",
          },
          {
            at: "68.75",
            size: "6.25",
          },
          {
            at: "75",
            size: "6.25",
          },
          {
            at: "81.25",
            size: "6.25",
          },
          {
            at: "87.5",
            look: "rest",
            size: "6.25",
          },
          {
            at: "93.75",
            size: "6.25",
          },
        ],
        to: "23 Sep",
      },
      id: "started-finished-days",
      lines: ["16 days − 3 rest days = 13 reading days"],
      name: "Started, finished, days",
      sentences: [
        "A book starts on the day of its first session and is finished when you log its last page.",
        "The days in between that you didn’t read it are left out.",
        "So pages per day for one book means per day you read it.",
      ],
    },
    {
      about: "Arc 2",
      drawing: {
        from: "day 15",
        key: "Dashed: side content",
        kind: "pieces",
        marks: [
          {
            at: "0",
            label: "Volume 2",
            size: "37.5",
          },
          {
            at: "37.5",
            look: "dashed",
            size: "5",
          },
          {
            at: "42.5",
            label: "Volume 3",
            size: "37.5",
          },
          {
            at: "80",
            look: "dashed",
            size: "20",
          },
        ],
        to: "day 54",
      },
      id: "arcs",
      lines: ["Day 54 − day 15 + 1 = 40 days"],
      name: "Arcs and the timeline",
      sentences: [
        "An arc starts on the first day of its first volume.",
        "It ends the day before the next arc starts, so the side stories after its last volume still belong to it.",
        "A day with a volume and a side story counts once.",
      ],
    },
    {
      drawing: {
        from: "15 Sep",
        kind: "dots",
        marks: [
          {
            at: "0",
            size: "7.143",
          },
          {
            at: "7.143",
            look: "rest",
            size: "7.143",
          },
          {
            at: "14.286",
            size: "7.143",
          },
          {
            at: "21.429",
            size: "7.143",
          },
          {
            at: "28.571",
            size: "7.143",
          },
          {
            at: "35.714",
            size: "7.143",
          },
          {
            at: "42.857",
            size: "7.143",
          },
          {
            at: "50",
            look: "rest",
            size: "7.143",
          },
          {
            at: "57.143",
            size: "7.143",
          },
          {
            at: "64.286",
            size: "7.143",
          },
          {
            at: "71.429",
            size: "7.143",
          },
          {
            at: "78.571",
            size: "7.143",
          },
          {
            at: "85.714",
            size: "7.143",
          },
          {
            at: "92.857",
            look: "waiting",
            size: "7.143",
          },
        ],
        ring: {
          at: "57.143",
          label: "5 in a row",
          size: "35.714",
        },
        to: "today",
      },
      id: "streaks",
      lines: ["23 to 27 Sep = 5 days in a row", "90 days − 75 reading days = 15 rest days"],
      name: "Streaks and rest days",
      sentences: [
        "A day with at least one page is a reading day.",
        "A day without any is a rest day, and it ends the streak.",
        "Today never ends it before the day is over.",
      ],
    },
  ],
};

type Example = Omit<GuideTopic, "name" | "sentences">;

const withExamples = (examples: Record<string, Example>): GuideView => ({
  topics: guideView.topics.map(({ id, name, sentences }) => ({
    ...(examples[id] ?? { id, lines: [] }),
    name,
    sentences,
  })),
});

/** Day 1, with 17 pages logged. */
export const dayOne = withExamples({
  "journey-day": {
    drawing: {
      from: "1 Jul, day 1",
      kind: "line",
      marks: [],
    },
    id: "journey-day",
    lines: ["1 Jul 2026 − 1 Jul 2026 + 1 = 1"],
  },
  "pages-read": {
    drawing: {
      from: "Volumes",
      kind: "pieces",
      marks: [
        {
          at: "0",
          label: "12",
          size: "100",
        },
      ],
      to: "Side stories",
    },
    id: "pages-read",
    lines: ["12 + 0 = 12"],
  },
  pace: {
    drawing: {
      from: "day 1",
      kind: "pace",
      marks: [
        {
          at: "0",
          label: "12.0",
          size: "100",
        },
      ],
      whole: "12 pages",
    },
    id: "pace",
    lines: ["12 ÷ 1 = 12.0 a day", "12 ÷ 1 reading day = 12.0"],
  },
  "home-and-stats": {
    drawing: {
      kind: "bars",
      marks: [
        {
          at: "0",
          label: "0",
          look: "rest",
          size: "0",
          under: "Thu",
        },
        {
          at: "14.286",
          label: "0",
          look: "rest",
          size: "0",
          under: "Fri",
        },
        {
          at: "28.571",
          label: "0",
          look: "rest",
          size: "0",
          under: "Sat",
        },
        {
          at: "42.857",
          label: "0",
          look: "rest",
          size: "0",
          under: "Sun",
        },
        {
          at: "57.143",
          label: "0",
          look: "rest",
          size: "0",
          under: "Mon",
        },
        {
          at: "71.429",
          label: "0",
          look: "rest",
          size: "0",
          under: "Tue",
        },
        {
          at: "85.714",
          label: "12",
          size: "100",
          under: "Wed",
        },
      ],
    },
    id: "home-and-stats",
    lines: ["12 ÷ 7 = 1.7 a day"],
  },
  "started-finished-days": {
    id: "started-finished-days",
    lines: [],
    waiting: "Your example appears here once you’ve finished a volume.",
  },
  arcs: {
    id: "arcs",
    lines: [],
    waiting: "Your example appears here once you’ve finished an arc.",
  },
  streaks: {
    drawing: {
      kind: "dots",
      marks: [
        {
          at: "0",
          size: "100",
        },
      ],
      ring: {
        at: "0",
        label: "1 in a row",
        size: "100",
      },
      to: "today",
    },
    id: "streaks",
    lines: ["1 Jul = 1 day in a row", "1 day − 1 reading day = 0 rest days"],
  },
});

/** Nothing logged yet. */
export const nothingYet = withExamples({
  "journey-day": {
    drawing: {
      from: "1 Jul, day 1",
      kind: "line",
      marks: [
        {
          at: "6.135",
          size: "0",
        },
        {
          at: "12.27",
          size: "0",
        },
        {
          at: "18.405",
          size: "0",
        },
        {
          at: "24.54",
          size: "0",
        },
        {
          at: "30.675",
          size: "0",
        },
        {
          at: "36.81",
          size: "0",
        },
        {
          at: "42.945",
          size: "0",
        },
        {
          at: "49.08",
          size: "0",
        },
        {
          at: "55.215",
          size: "0",
        },
        {
          at: "61.35",
          size: "0",
        },
        {
          at: "67.485",
          size: "0",
        },
        {
          at: "73.62",
          size: "0",
        },
        {
          at: "79.755",
          size: "0",
        },
        {
          at: "85.89",
          size: "0",
        },
        {
          at: "92.025",
          size: "0",
        },
        {
          at: "98.16",
          size: "0",
        },
      ],
      to: "11 Dec, day 164",
    },
    id: "journey-day",
    lines: ["11 Dec 2026 − 1 Jul 2026 + 1 = 164"],
  },
  "pages-read": {
    id: "pages-read",
    lines: [],
    waiting: "Your example appears here once you’ve logged some pages.",
  },
  pace: {
    id: "pace",
    lines: [],
    waiting: "Your example appears here once you’ve logged some pages.",
  },
  "home-and-stats": {
    id: "home-and-stats",
    lines: [],
    waiting: "Your example appears here once you’ve logged some pages.",
  },
  "started-finished-days": {
    id: "started-finished-days",
    lines: [],
    waiting: "Your example appears here once you’ve finished a volume.",
  },
  arcs: {
    id: "arcs",
    lines: [],
    waiting: "Your example appears here once you’ve finished an arc.",
  },
  streaks: {
    id: "streaks",
    lines: [],
    waiting: "Your example appears here once you’ve logged some pages.",
  },
});
