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
          { at: "11.236", size: "0" },
          { at: "22.472", size: "0" },
          { at: "33.708", size: "0" },
          { at: "44.944", size: "0" },
          { at: "56.18", size: "0" },
          { at: "67.416", size: "0" },
          { at: "78.652", size: "0" },
          { at: "89.888", size: "0" },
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
          { at: "0", label: "1,379", size: "76.611" },
          { at: "76.611", label: "421", look: "dashed", size: "23.389" },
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
          { at: "0", label: "20.0", size: "9.091" },
          { at: "9.091", label: "20.0", size: "9.091" },
          { at: "18.182", label: "20.0", size: "9.091" },
          { at: "27.273", label: "20.0", size: "9.091" },
          { at: "36.364", label: "20.0", size: "9.091" },
          { at: "45.455", label: "20.0", size: "9.091" },
          { at: "54.545", label: "20.0", size: "9.091" },
          { at: "63.636", label: "20.0", size: "9.091" },
          { at: "72.727", label: "20.0", size: "9.091" },
          { at: "81.818", label: "20.0", size: "9.091" },
          { at: "90.909", label: "20.0", size: "9.091" },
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
          { at: "0", label: "0", look: "rest", size: "0", under: "Tue" },
          { at: "14.286", label: "25", size: "78.125", under: "Wed" },
          { at: "28.571", label: "32", size: "100", under: "Thu" },
          { at: "42.857", label: "14", size: "43.75", under: "Fri" },
          { at: "57.143", label: "21", size: "65.625", under: "Sat" },
          { at: "71.429", label: "28", size: "87.5", under: "Sun" },
          { at: "85.714", label: "0", look: "rest", size: "0", under: "Mon" },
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
          { at: "0", size: "6.25" },
          { at: "6.25", size: "6.25" },
          { at: "12.5", look: "rest", size: "6.25" },
          { at: "18.75", size: "6.25" },
          { at: "25", size: "6.25" },
          { at: "31.25", size: "6.25" },
          { at: "37.5", size: "6.25" },
          { at: "43.75", size: "6.25" },
          { at: "50", look: "rest", size: "6.25" },
          { at: "56.25", size: "6.25" },
          { at: "62.5", size: "6.25" },
          { at: "68.75", size: "6.25" },
          { at: "75", size: "6.25" },
          { at: "81.25", size: "6.25" },
          { at: "87.5", look: "rest", size: "6.25" },
          { at: "93.75", size: "6.25" },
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
          { at: "0", label: "Volume 2", size: "37.5" },
          { at: "37.5", look: "dashed", size: "5" },
          { at: "42.5", label: "Volume 3", size: "37.5" },
          { at: "80", look: "dashed", size: "20" },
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
          { at: "0", size: "7.143" },
          { at: "7.143", look: "rest", size: "7.143" },
          { at: "14.286", size: "7.143" },
          { at: "21.429", size: "7.143" },
          { at: "28.571", size: "7.143" },
          { at: "35.714", size: "7.143" },
          { at: "42.857", size: "7.143" },
          { at: "50", look: "rest", size: "7.143" },
          { at: "57.143", size: "7.143" },
          { at: "64.286", size: "7.143" },
          { at: "71.429", size: "7.143" },
          { at: "78.571", size: "7.143" },
          { at: "85.714", size: "7.143" },
          { at: "92.857", look: "waiting", size: "7.143" },
        ],
        ring: { at: "57.143", label: "5 in a row", size: "35.714" },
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
    {
      about: "Paper Boats",
      drawing: {
        kind: "pieces",
        marks: [
          { at: "0", label: "4.125", size: "58.929", under: "Reach" },
          { at: "58.929", size: "19.286" },
          { at: "78.214", size: "7.5" },
          { at: "85.714", size: "14.286" },
        ],
      },
      id: "scores",
      lines: ["4.125 + 1.35 + 0.525 + 1.00 = 7.00"],
      name: "Scores",
      score: {
        band: { label: "Score band 6–7.99", name: "teal", number: 5, range: "6–7.99" },
        exact: "7",
        shown: "7.00",
      },
      sentences: [
        "Character, World and Reach are sorted from high to low.",
        "The highest counts five times, the middle one twice and the lowest once, and the sum is divided by 4.",
        "The small pieces here are Character, World and Craft, which is added at the end.",
      ],
    },
    {
      about: "Snow on the Weir",
      drawing: {
        flip: true,
        from: "0",
        kind: "scale",
        marks: [
          { at: "67", look: "way", size: "8" },
          { at: "67", label: "6.7", look: "older", size: "0" },
          {
            at: "75",
            score: {
              band: { label: "Score band 6–7.99", name: "teal", number: 5, range: "6–7.99" },
              exact: "7.5",
              shown: "7.50",
            },
            size: "0",
          },
        ],
        to: "10",
        whole: "▲ 0.80",
      },
      id: "shift",
      lines: ["7.50 − 6.7 = 0.80, shown as ▲ 0.80"],
      name: "Older versions, Shift and Drafts",
      sentences: [
        "Shift says how far a score moved between two versions of your rubric.",
        "It’s worked out from the exact scores and rounded only at the end.",
        "For a Draft it’s the Draft’s score minus today’s, so ▲ means the Draft scores it higher.",
        "Only the Current version counts anywhere else in the app.",
      ],
    },
    {
      drawing: {
        from: "today, 1,418 pages left",
        kind: "steps",
        marks: [
          { at: "0", size: "100" },
          { at: "6.667", size: "93.333" },
          { at: "13.333", size: "86.667" },
          { at: "20", size: "80" },
          { at: "26.667", size: "73.333" },
          { at: "33.333", size: "66.667" },
          { at: "40", size: "60" },
          { at: "46.667", size: "53.333" },
          { at: "53.333", size: "46.667" },
          { at: "60", size: "40" },
          { at: "66.667", size: "33.333" },
          { at: "73.333", size: "26.667" },
          { at: "80", size: "20" },
          { at: "86.667", size: "13.333" },
          { at: "93.333", size: "6.667" },
        ],
        to: "7 Dec",
      },
      id: "queue",
      lines: ["1,418 ÷ 20.00 a day = 70.9, so 71 days", "The last day is 7 Dec 2026"],
      name: "When the queue will be finished",
      sentences: [
        "The pages left in your queue are divided by your pace, and today is the first of those days.",
        "A book you’ve started counts only what it has left.",
        "Changing the order moves the date of each book, but not the last one.",
        "If you set a planning pace, the app uses that instead.",
      ],
    },
    {
      drawing: {
        key: "Dashed: side stories read after it",
        kind: "shelf",
        marks: [
          { at: "0", label: "1", size: "16.667", stories: 2 },
          { at: "16.667", label: "2", size: "16.667", stories: 1 },
          { at: "33.333", label: "3", size: "16.667", stories: 3 },
          { at: "50", label: "4", size: "16.667", stories: 1 },
          { at: "66.667", label: "5", size: "16.667", stories: 1 },
          { at: "83.333", label: "6", size: "16.667" },
        ],
      },
      id: "volumes-and-side-stories",
      lines: ["2 + 1 + 3 + 1 + 1 + 0 = 8 finished", "1 more after no volume"],
      name: "Volumes and side stories",
      sentences: [
        "A side story belongs to the last volume you had started when you first read it.",
        "The app takes that from your log.",
        "You can choose another volume for a story, and your choice always wins.",
      ],
    },
    {
      drawing: {
        kind: "met",
        marks: [
          { at: "0", label: "nothing", size: "0", under: "before you meet them" },
          { at: "0", label: "Name", size: "0", under: "after" },
        ],
      },
      id: "characters",
      lines: [],
      name: "Characters, locations, camps",
      sentences: [
        "A name appears once you’ve met it: in a volume you’ve finished, in a story you’ve started, or because you added it yourself.",
        "Until then it isn’t shown or counted anywhere.",
        "The counts beside a name come from the stories it’s linked to.",
      ],
    },
    {
      drawing: {
        kind: "covers",
        marks: [
          { at: "0", label: "5", size: "0", under: "finished" },
          { at: "0", label: "6", size: "0", under: "next" },
          { at: "0", label: "7", look: "dashed", size: "0", under: "later" },
        ],
      },
      id: "covers",
      lines: [],
      name: "Covers and files",
      sentences: [
        "A volume’s cover appears once you’ve finished the volume before it.",
        "Until then you see only its number, and its chapter titles stay hidden too.",
        "A side story’s cover appears once you’ve started a story from that book, or finished the volume it comes after.",
        "Files you add to a story keep their own name.",
      ],
    },
    {
      drawing: { kind: "sheet", marks: [] },
      id: "sheet",
      lines: ["Last push: 17 Dec 2026, 21:38"],
      name: "The Google Sheet",
      sentences: [
        "The app is the original, and your sheet is its copy.",
        "A few seconds after every change the app writes your reading and your scores into it.",
        "Back into the app comes only what you pull and tick yourself.",
        "The app never writes into cells that are yours.",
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

/** Day 1, with 12 pages logged and nothing rated. */
export const dayOne = withExamples({
  "journey-day": {
    drawing: { from: "1 Jul, day 1", kind: "line", marks: [] },
    id: "journey-day",
    lines: ["1 Jul 2026 − 1 Jul 2026 + 1 = 1"],
  },
  "pages-read": {
    drawing: {
      from: "Volumes",
      kind: "pieces",
      marks: [{ at: "0", label: "12", size: "100" }],
      to: "Side stories",
    },
    id: "pages-read",
    lines: ["12 + 0 = 12"],
  },
  pace: {
    drawing: {
      from: "day 1",
      kind: "pace",
      marks: [{ at: "0", label: "12.0", size: "100" }],
      whole: "12 pages",
    },
    id: "pace",
    lines: ["12 ÷ 1 = 12.0 a day", "12 ÷ 1 reading day = 12.0"],
  },
  "home-and-stats": {
    drawing: {
      kind: "bars",
      marks: [
        { at: "0", label: "0", look: "rest", size: "0", under: "Thu" },
        { at: "14.286", label: "0", look: "rest", size: "0", under: "Fri" },
        { at: "28.571", label: "0", look: "rest", size: "0", under: "Sat" },
        { at: "42.857", label: "0", look: "rest", size: "0", under: "Sun" },
        { at: "57.143", label: "0", look: "rest", size: "0", under: "Mon" },
        { at: "71.429", label: "0", look: "rest", size: "0", under: "Tue" },
        { at: "85.714", label: "12", size: "100", under: "Wed" },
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
      marks: [{ at: "0", size: "100" }],
      ring: { at: "0", label: "1 in a row", size: "100" },
      to: "today",
    },
    id: "streaks",
    lines: ["1 Jul = 1 day in a row", "1 day − 1 reading day = 0 rest days"],
  },
  scores: {
    id: "scores",
    lines: [],
    waiting: "Your example appears here once you’ve rated a story.",
  },
  shift: {
    id: "shift",
    lines: [],
    waiting: "Your example appears here once a story is rated with two versions.",
  },
  queue: {
    drawing: {
      from: "today, 2,785 pages left",
      kind: "steps",
      marks: [
        { at: "0", size: "100" },
        { at: "6.667", size: "93.333" },
        { at: "13.333", size: "86.667" },
        { at: "20", size: "80" },
        { at: "26.667", size: "73.333" },
        { at: "33.333", size: "66.667" },
        { at: "40", size: "60" },
        { at: "46.667", size: "53.333" },
        { at: "53.333", size: "46.667" },
        { at: "60", size: "40" },
        { at: "66.667", size: "33.333" },
        { at: "73.333", size: "26.667" },
        { at: "80", size: "20" },
        { at: "86.667", size: "13.333" },
        { at: "93.333", size: "6.667" },
      ],
      to: "18 Feb",
    },
    id: "queue",
    lines: ["2,785 ÷ 12.00 a day = 232.1, so 233 days", "The last day is 18 Feb 2027"],
  },
  "volumes-and-side-stories": {
    id: "volumes-and-side-stories",
    lines: [],
    waiting: "Your example appears here once you’ve finished a side story.",
  },
  characters: {
    drawing: {
      kind: "met",
      marks: [
        { at: "0", label: "nothing", size: "0", under: "before you meet them" },
        { at: "0", label: "Name", size: "0", under: "after" },
      ],
    },
    id: "characters",
    lines: [],
  },
  covers: {
    drawing: {
      kind: "covers",
      marks: [
        { at: "0", label: "1", size: "0", under: "next" },
        { at: "0", label: "2", look: "dashed", size: "0", under: "later" },
      ],
    },
    id: "covers",
    lines: [],
  },
  sheet: { drawing: { kind: "sheet", marks: [] }, id: "sheet", lines: [] },
});

/** Nothing logged yet. */
export const nothingYet = withExamples({
  "journey-day": {
    drawing: {
      from: "1 Jul, day 1",
      kind: "line",
      marks: [
        { at: "6.135", size: "0" },
        { at: "12.27", size: "0" },
        { at: "18.405", size: "0" },
        { at: "24.54", size: "0" },
        { at: "30.675", size: "0" },
        { at: "36.81", size: "0" },
        { at: "42.945", size: "0" },
        { at: "49.08", size: "0" },
        { at: "55.215", size: "0" },
        { at: "61.35", size: "0" },
        { at: "67.485", size: "0" },
        { at: "73.62", size: "0" },
        { at: "79.755", size: "0" },
        { at: "85.89", size: "0" },
        { at: "92.025", size: "0" },
        { at: "98.16", size: "0" },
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
  scores: {
    id: "scores",
    lines: [],
    waiting: "Your example appears here once you’ve rated a story.",
  },
  shift: {
    id: "shift",
    lines: [],
    waiting: "Your example appears here once a story is rated with two versions.",
  },
  queue: {
    id: "queue",
    lines: [],
    waiting: "Your example appears here once there’s something in your queue.",
  },
  "volumes-and-side-stories": {
    id: "volumes-and-side-stories",
    lines: [],
    waiting: "Your example appears here once you’ve finished a side story.",
  },
  characters: {
    drawing: {
      kind: "met",
      marks: [
        { at: "0", label: "nothing", size: "0", under: "before you meet them" },
        { at: "0", label: "Name", size: "0", under: "after" },
      ],
    },
    id: "characters",
    lines: [],
  },
  covers: { drawing: { kind: "covers", marks: [] }, id: "covers", lines: [] },
  sheet: { drawing: { kind: "sheet", marks: [] }, id: "sheet", lines: [] },
});
