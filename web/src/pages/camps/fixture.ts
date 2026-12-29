import type { CampsView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { score } from "../names/fixture";

// A made-up stand-in for the server's answer, for tests only (the app never imports it): the 106
// stories and ten shelves of the prototype. The sums here stand for Go's.

type Shelf = Schemas["CampShelf"];
type Story = Schemas["NameStory"];
type Part = Story["part"];

/** A camp and its stories: read, still to read, left out. */
export type Camp = readonly [name: string, read: number, toRead: number, leftOut: number];

export const fixed: readonly Camp[] = [
  ["Camp Lantern", 26, 34, 4],
  ["Camp Harbour", 5, 4, 0],
  ["Camp Orchard", 7, 0, 0],
  ["Camp Ferry", 2, 4, 1],
  ["Camp Heron", 1, 2, 0],
];
export const own: readonly Camp[] = [
  ["The Mill Folk", 2, 3, 1],
  ["The Bell Guild", 1, 0, 0],
  ["The Glassmakers", 0, 1, 0],
  ["The Salt Road Club", 0, 1, 0],
];
export const without: Camp = ["No camp yet", 2, 4, 1];

const titles = [
  "The Lantern Keeper’s Long Night",
  "The Night the Bells Rang",
  "A Map Without Names",
  "A Long Morning at the Mill That Takes Two Lines to Read",
  "The Weaver’s Promise",
  "The Quiet Festival",
  "The Ferry to Heron Pond",
  "The Lamp-Lit Study Circle",
];
/** As tall as the server makes books of 197, 41, 12, 60… pages. */
const heights = [46, 31, 25, 33, 28, 22, 43, 29, 37, 26, 46, 32];
const words: Record<Part, readonly [Story["status"], string]> = {
  read: ["completed", "Completed"],
  to_read: ["upcoming", "Upcoming"],
  left_out: ["bypassed", "Bypassed"],
};
const plural = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;
const stories = (n: number) => plural(n, "story", "stories");

export function campsView(
  camps: readonly Camp[] = fixed,
  mine: readonly Camp[] = own,
  none: Camp = without,
): CampsView {
  const all: Story[] = [];
  const shelf = ([name, ...parts]: Camp): Shelf => {
    const id = name === without[0] ? "none" : name.toLowerCase().replaceAll(" ", "-");
    const [read, toRead, leftOut] = parts;
    const count = read + toRead + leftOut;
    if (count === 0) return { id, name, words: "no story", books: [] };
    const books = (["read", "to_read", "left_out"] as const).flatMap((part, p) =>
      Array.from({ length: parts[p] ?? 0 }, () => {
        const i = all.length;
        const reading = part === "to_read" && !all.some((s) => s.status === "reading");
        all.push({
          id: `story-${String(i + 1)}`,
          title: `${titles[i % titles.length] ?? ""}${i < titles.length ? "" : `, part ${String(i)}`}`,
          score: i % 19 === 18 ? undefined : score(Math.max(1, 10 - ((i * 37) % 90) / 10)),
          part,
          status: reading ? "reading" : words[part][0],
          words: reading ? "Reading now" : words[part][1],
          after: i % 7 === 6 ? undefined : `After Volume ${String((i % 6) + 1)}`,
        });
        const tall = heights[i % heights.length] ?? 18;
        return { story: i, height: part === "left_out" ? Math.min(26, tall) : tall };
      }),
    );
    const best = books.toSorted((a, b) => {
      const value = ({ story }: { story: number }) =>
        (all[story]?.part === "left_out" ? -100 : 0) + Number(all[story]?.score?.exact ?? 0);
      return value(b) - value(a);
    });
    const left: Shelf["left"] =
      toRead > 0
        ? { state: "some", words: `${String(toRead)} to read` }
        : read === count
          ? { state: "all_read", words: "All read" }
          : { state: "nothing", words: "Nothing left" };
    return {
      id,
      name,
      words: stories(count),
      left,
      label: `${name}, ${stories(count)}, ${left.state === "some" ? left.words : left.words.toLowerCase()}`,
      books,
      share: String((read / count) * 100).slice(0, 5),
      average: score(6.1, 1),
      opened: {
        facts: [
          [
            [read, "read"],
            [toRead, "still to read"],
            [leftOut, "bypassed"],
          ]
            .filter(([n]) => Number(n) > 0)
            .map(([n, said]) => `${String(n)} ${String(said)}`)
            .join(", "),
          `${String(read * 31)} of ${(count * 42).toLocaleString("en-US")} pages read`,
        ],
        best: score(10, 1),
        counts: { toRead: String(toRead), read: String(read), all: String(count) },
        opensOn: toRead > 0 ? "to_read" : read > 0 ? "read" : "all",
        stories: best.map(({ story }) => ({ story })),
      },
    };
  };
  const shelves = camps.map(shelf);
  const together = mine.map(shelf);
  const inCamp = all.length;
  const last = [shelf(none)];
  return {
    line: all.length === 0 ? "" : `${stories(all.length)}, ${String(inCamp)} of them in a camp`,
    shelves: together.length > 0 ? shelves : [...shelves, ...last],
    together:
      together.length > 0
        ? {
            words: `${plural(together.length, "camp", "camps")} of your own`,
            shelves: [...together, ...last],
          }
        : undefined,
    stories: all,
  };
}

/** No story has a camp: one shelf, and how to set one. */
export function noCampsView(): CampsView {
  return {
    ...campsView([], [], ["No camp yet", 40, 60, 6]),
    line: "106 stories, none in a camp yet",
    note: "You set a camp when you edit a story.",
  };
}

/** Before the first side story. */
export const nothingYet: CampsView = { line: "", shelves: [], stories: [] };
