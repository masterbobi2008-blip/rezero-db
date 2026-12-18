// Made-up answers for the log page's tests (phase 25): a small stand-in for the server, with
// invented titles only. It answers the few forms the tests type; the real rules are Go's
// (`server/internal/views/log.go`, with its own tests).
import type { Schemas } from "../../api/client";

type ListGroup = Schemas["LogGroup"];
type LogDay = Schemas["LogDay"];
type SessionPreview = Schemas["LogPreview"];
type LogPreviewRequestLike = Pick<
  Schemas["LogPreviewRequest"],
  "work" | "from" | "to" | "dateMode" | "reread" | "editing"
>;

export const day: LogDay = { today: "2026-12-11", yesterday: "2026-12-10", firstDay: "2026-07-01" };

interface Item {
  title: string;
  status: string;
  reading: boolean;
  first: number;
  last: number | null;
  next: number;
}

export const items: Record<string, Item> = {
  "work-v5": {
    title: "Volume 5",
    status: "Reading",
    reading: true,
    first: 1,
    last: 258,
    next: 121,
  },
  "work-new": {
    title: "The Mill Lantern",
    status: "Upcoming",
    reading: false,
    first: 1,
    last: 40,
    next: 1,
  },
  "work-open": {
    title: "The Glass Orchard",
    status: "Reading",
    reading: true,
    first: 1,
    last: null,
    next: 31,
  },
  "work-done": {
    title: "A Quiet Week at the Mill",
    status: "Completed",
    reading: false,
    first: 1,
    last: 60,
    next: 61,
  },
  other: {
    title: "Something else",
    status: "Moves no progress",
    reading: false,
    first: 1,
    last: null,
    next: 1,
  },
};

export const groups: ListGroup[] = [
  {
    name: "Being read",
    entries: [
      {
        id: "work-v5",
        kind: "volume",
        title: "Volume 5",
        meta: "120 / 258",
        reading: true,
        from: "121",
        reread: false,
      },
      {
        id: "work-open",
        kind: "story",
        title: "The Glass Orchard",
        meta: "Last page not known",
        reading: true,
        from: "31",
        reread: false,
      },
    ],
  },
  {
    name: "Not finished",
    entries: [
      {
        id: "work-new",
        kind: "story",
        title: "The Mill Lantern",
        meta: "Upcoming",
        reading: false,
        from: "1",
        reread: false,
      },
    ],
  },
  {
    name: "Finished",
    entries: [
      {
        id: "work-done",
        kind: "story",
        title: "A Quiet Week at the Mill",
        meta: "Completed",
        reading: false,
        from: "1",
        reread: true,
      },
    ],
  },
  {
    name: "Something else",
    entries: [
      {
        id: "other",
        kind: "other",
        title: "Something else",
        meta: "Type a title",
        reading: false,
        from: "1",
        reread: false,
      },
    ],
  },
];

const whole = (n: number) => String(n);

/** The answer for a form, as the server would give it for these few cases. */
export function previewFor(req: LogPreviewRequestLike): SessionPreview {
  const item = items[req.work] ?? items["work-v5"];
  if (item === undefined) throw new Error("no item");
  const from = /^\d+$/.test(req.from ?? "") ? Number(req.from) : null;
  const to = /^\d+$/.test(req.to ?? "") ? Number(req.to) : null;
  const last = item.last;
  const errors: SessionPreview["errors"] = {};
  if (to !== null && last !== null && to > last) {
    errors.to = `${item.title} ends on page ${whole(last)}. Enter ${whole(last)} or less.`;
  }
  if (to !== null && from !== null && to < from) {
    errors.to = `Pages to can't be before pages from (${whole(from)}).`;
  }
  const problems = Object.keys(errors).length;
  const complete = from !== null && to !== null && problems === 0;
  const target = (n: number) => (last === null ? n : Math.min(n, last));
  const base = from ?? item.next;
  const overlapping = req.work === "work-v5" && from === 115 && complete;
  const reachesEnd = complete && !req.reread && last !== null && to === last;
  const preview: SessionPreview = {
    item: {
      title: item.title,
      statusText: item.status,
      reading: item.reading,
      ribbon:
        last === null
          ? "No pages yet · next page 1 · last page not known yet"
          : `${whole(item.next - 1)} / ${whole(last)} pages · next page ${whole(item.next)} · last page ${whole(last)}`,
      firstPage: item.first,
      nextPage: item.next,
    },
    ofLast: last === null ? "" : `of ${whole(last)}`,
    errors,
    problemCount: problems,
    problemLine: problems > 0 ? "Fix the problem above to save." : undefined,
    complete,
    hint: "Type the page you reached, or press +5, +10 or +20.",
    liveLine: complete
      ? `${whole(to - from + 1)} pages read · pages ${whole(from)}–${whole(to)}`
      : undefined,
    notes: [],
    warning: overlapping
      ? {
          kind: "overlap",
          text: "Today you already logged pages 115–130 of Volume 5. Pages 115–130 would count twice.",
          changeFrom: 131,
        }
      : undefined,
    saveLabel: overlapping ? "Save anyway" : req.editing ? "Save changes" : "Save session",
    saveAllowed: complete,
    reachesEnd,
    autoReading: req.work === "work-new" && !req.reread,
    thread:
      last === null
        ? undefined
        : {
            min: from ?? item.next,
            max: last,
            value: complete ? to : (from ?? item.next),
            progress: "46.5",
            stretchStart: "46.5",
            stretchScale: "0.2",
            stretchOpacity: "1",
            light: "50",
            lightSet: complete,
            overlap: overlapping ? { start: "44", width: "6" } : undefined,
            ticks: ["30", "60"],
            labels: [{ name: "Chapter 1", centre: "15", current: true }],
            sliderStart: "46.5",
            sliderWidth: "53.5",
            valueText: complete ? `Page ${whole(to)}` : "Not set",
            back10: complete ? Math.max(from, to - 10) : (from ?? item.next),
            forward10: complete ? target(to + 10) : (from ?? item.next),
            snap: [{ from: 128, to: 132, page: 130 }],
            bubbleChapter: "Chapter 1",
            bubbleShift: "0",
            hint: "Drag the light to the page you reached.",
          },
    openEnded:
      last === null
        ? {
            text: "The last page isn't known yet, so the thread has no end to drag along.",
            stretch: complete,
          }
        : undefined,
    quick: [
      { label: "+5", to: target(base + 4), on: complete && to === target(base + 4) },
      { label: "+10", to: target(base + 9), on: complete && to === target(base + 9) },
      { label: "+20", to: target(base + 19), on: complete && to === target(base + 19) },
      { label: "To the end", to: last ?? undefined, on: complete && last !== null && to === last },
    ],
    steps: {
      back: complete ? Math.max(base, to - 1) : base,
      forward: complete ? target(to + 1) : base,
    },
    endReason:
      last === null ? "To the end needs the last page. You can add it on the story's page." : "",
    sessionDate: req.dateMode === "yesterday" ? day.yesterday : day.today,
    completion: {
      pagesLine: "258 / 258 pages",
      text: "You reached page 258, the last page of Volume 5.",
    },
    title: item.title,
    isOther: req.work === "other",
  };
  return preview;
}
