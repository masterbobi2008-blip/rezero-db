import type { NamesView } from "../../api/calls";
import type { Schemas } from "../../api/client";

// A made-up stand-in for the server's answer, for tests only (the app never imports it): the 82
// characters of the prototype, in made-up stories. The sums here stand for Go's.

type Status = Schemas["StoryStatus"];
type Card = Schemas["NameCard"];

const ranges = ["0–1.99", "2–3.99", "4–4.99", "5–5.99", "6–7.99", "8–8.99", "9–10"];
const colours: Schemas["ScoreBand"]["name"][] = [
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "ocean",
  "sapphire",
];

export function score(value: number, decimals = 2): Schemas["Score"] {
  const n = [2, 4, 5, 6, 8, 9].filter((from) => value >= from).length;
  const shown = value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const range = ranges[n] ?? "";
  return {
    exact: shown,
    shown,
    band: { number: n + 1, name: colours[n] ?? "red", range, label: `Score band ${range}` },
  };
}

const statusWords: Record<Status, string> = {
  upcoming: "Upcoming",
  reading: "Reading now",
  completed: "Completed",
  bypassed: "Bypassed",
  dropped: "Dropped",
};

const titles = [
  "The Lantern Keeper’s Long Night",
  "The Night the Bells Rang",
  "Harbour in Winter",
  "The Cartographer Meets Cats",
  "A Map Without Names",
  "The Weaver’s Promise",
  "The Salt Merchant’s Road",
  "The Harbour Master’s Promise",
  "The Lamp-Lit Study Circle",
  "The Tabby’s Sunny Tricks",
  "A Long Morning at the Mill That Takes Two Lines to Read",
  "The Quiet Festival",
  "A Quiet Night Before the Voyage",
  "Ashes on the Northern Road",
  "The Lamplighter’s Errand",
  "Elowen’s Winter Lessons",
  "A Ferry Too Early",
  "The Clerk’s Splendid Year",
  "The Boathouse Party: Evening Edition",
  "An Alternate Ending",
];

const turns: Status[] = ["upcoming", "completed", "upcoming", "completed", "upcoming"];

/** Sixty stories, best score first; the last ones have no score. */
const stories = Array.from({ length: 60 }, (_, i) => {
  const status: Status =
    i === 0
      ? "reading"
      : i % 16 === 7
        ? "bypassed"
        : i === 40
          ? "dropped"
          : (turns[i % 5] ?? "upcoming");
  const title = titles[i % titles.length] ?? "";
  return {
    id: `story-${String(i + 1)}`,
    title: i < titles.length ? title : `${title}, part ${i < 2 * titles.length ? "2" : "3"}`,
    score: i < 56 ? score(Math.max(1, 10 - i * 0.16)) : undefined,
    part: status === "completed" ? "read" : i % 16 === 7 || i === 40 ? "left_out" : "to_read",
    status,
    words: statusWords[status],
    after: i % 7 === 6 ? undefined : `After Volume ${String((i % 6) + 1)}`,
  } satisfies Schemas["NameStory"];
});

const plural = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

export interface Who {
  name: string;
  /** In how many stories. */
  stories: number;
  /** The volume he was first met in; 7 for the side stories, 0 for not known. */
  met: number;
  also?: string[];
}

const crowd =
  "Alder48.1 Cassia41.1 Elowen33.2 Brannoch19.1 Dunmore14.2 Gideon12.3 Fenwick11.4 Isolde9.5 Orrin8.1 Tamsin8.2 Wendell7.1 Rosalind7.3 Bramwell6.2 Corwin6.1 Eudora6.4 Florian5.2 Greta5.1 Hadley5.3 Ingram5.5 Juniper4.1 Kester4.2 Lorcan4.6 Mabel4.3 Nerys4.1 Oswin4.2 Hollis3.7 Jorah3.7 Perrin3.3 Quill3.1 Rowena3.2 Silas3.4 Tobias3.1 Ursula3.5 Verity3.2 Winslow3.3 Yarrow3.1 Ansel2.1 Clover2.2 Dorothea2.7 Edmund2.3 Fern2.4 Hester2.1 Ivor2.5 Jessamy2.7 Kendrick2.2 Lavinia2.1 Merrick2.6 Nettie2.3 Odette2.4 Piers2.7 Rufus2.1 Sorrel2.2 Linnet1.6 Thaddeus1.1 Una1.7 Vance1.2 Abner1.3 Briony1.7 Cuthbert1.1 Dilys1.4 Enid1.7 Fergus1.2 Gwendolyn1.5 Horace1.7 Imogen1.1 Jasper1.6 Keziah1.3 Leopold1.7 Muriel1.2 Ned1.1 Olwen1.4 Percival1.7 Roderick1.5 Maren0.6 Sybil0.1 Tibbs0.2 Blythe0.3 Linus0.1 Clement0.5 Harriet0.4 Osbert0.2 Philippa0.6";

export const everyone: readonly Who[] = crowd.split(" ").map((words): Who => {
  const [, name = "", count, met] = /^(\D+)(\d+)\.(\d)$/.exec(words) ?? [];
  const also = { Alder: ["Alder Wren"], Elowen: ["Ellie"] }[name];
  return { name, stories: Number(count), met: Number(met), also };
});

export const idOf = (name: string): string => name.toLowerCase().replaceAll(" ", "-");

function cardOf({ name, stories: count, met, also = [] }: Who, n: number): Card {
  const card: Card = {
    id: idOf(name),
    stamp: `stamp-${idOf(name)}`,
    name,
    also,
    words: count === 0 ? "no side story" : plural(count, "story", "stories"),
    met:
      met === 0
        ? undefined
        : met === 7
          ? { words: "First met in the side stories", short: "Side" }
          : { words: `First met in Volume ${String(met)}`, short: `Vol. ${String(met)}` },
    step: met === 0 ? 6 : met - 1,
  };
  if (count === 0) return card;
  const mine = Array.from({ length: count }, (_, i) => (i + n) % stories.length)
    .sort((a, b) => a - b)
    .map((story, i) => ({ story, role: i % 3 === 0 ? ("supporting" as const) : ("main" as const) }))
    .sort((a, b) => Number(out(a.story)) - Number(out(b.story)));
  const of = (part: Schemas["NameStory"]["part"]) =>
    mine.filter((e) => stories[e.story]?.part === part).length;
  const [read, left, leftOut] = [of("read"), of("to_read"), of("left_out")];
  const scores = mine.flatMap((e) => Number(stories[e.story]?.score?.exact ?? []) || []);
  const main = mine.filter((e) => e.role === "main").length;
  return {
    ...card,
    count: String(count),
    share: String((read * 100) / count),
    left: left > 0 ? `${String(left)} still to read` : read === count ? "all read" : "nothing left",
    average:
      scores.length === 0 ? undefined : score(scores.reduce((a, b) => a + b, 0) / scores.length, 1),
    opened: {
      facts: [
        [
          [read, "read"],
          [left, "still to read"],
          [leftOut, "bypassed"],
        ]
          .filter(([m]) => Number(m) > 0)
          .map(([m, words]) => `${String(m)} ${String(words)}`)
          .join(", "),
        `${String(read * 31)} of ${(count * 42).toLocaleString("en-US")} pages read`,
        main === 0
          ? `Supporting in ${String(count)}`
          : main === count
            ? `Main in ${String(main)}`
            : `Main in ${String(main)}, supporting in ${String(count - main)}`,
      ],
      best: scores.length === 0 ? undefined : score(Math.max(...scores), 1),
      counts: { toRead: String(left), read: String(read), all: String(count) },
      opensOn: left > 0 ? "to_read" : read > 0 ? "read" : "all",
      stories: mine,
    },
  };
}

const out = (story: number) => stories[story]?.part === "left_out";

/** The page's answer for these people; everyone of the prototype without any. */
export function namesView(
  people: readonly Who[] = everyone,
  more: Partial<NamesView> = {},
): NamesView {
  const size = (name: string) => people.find((p) => p.name === name)?.stories ?? 0;
  const met = (name: string) => people.find((p) => p.name === name)?.met || 9;
  const cards = people
    .map(cardOf)
    .sort((a, b) => size(b.name) - size(a.name) || met(a.name) - met(b.name));
  const leads = cards.filter((c) => size(c.name) > 1).slice(0, 7);
  const rest = cards.filter((c) => !leads.includes(c));
  const say = (n: number) => plural(n, "character", "characters");
  const group = (heading: string, list: Card[], words = say(list.length)) =>
    list.length === 0
      ? []
      : [{ plates: "small" as const, heading, words, names: list.map((c) => c.id) }];
  const heading = leads.length === 0 ? "Everyone" : "Everyone else";
  const byName = (a: Card, b: Card) => a.name.localeCompare(b.name, "en");
  const average = (c: Card) => Number(c.average?.exact ?? -1);
  const n = cards.length;
  return {
    count: String(n),
    noun: n === 1 ? "character" : "characters",
    tail: "met so far",
    title: `${say(n)} met so far`,
    short: say(n),
    leads: leads.map((c) => c.id),
    sorts: [
      {
        key: "stories",
        label: "Most stories",
        groups: [
          ...group(
            "In several stories",
            rest.filter((c) => size(c.name) > 1),
          ),
          ...group(
            "In one story",
            rest.filter((c) => size(c.name) === 1),
          ),
          ...group(
            "In no side story",
            rest.filter((c) => size(c.name) === 0),
          ),
        ],
      },
      { key: "name", label: "Name", groups: group(heading, rest.toSorted(byName), "A to Z") },
      {
        key: "met",
        label: "First met",
        groups: group(
          heading,
          rest.toSorted((a, b) => met(a.name) - met(b.name) || byName(a, b)),
          "in the order you met them",
        ),
      },
      {
        key: "average",
        label: "Average",
        groups: group(
          heading,
          rest.toSorted((a, b) => average(b) - average(a) || byName(a, b)),
          "best average first",
        ),
      },
    ],
    names: cards,
    stories,
    steps: 7,
    hidden: [
      { id: "barnaby", stamp: "stamp-barnaby", name: "Barnaby", words: "3 stories" },
      { id: "petunia", stamp: "stamp-petunia", name: "Petunia", words: "1 story" },
    ],
    firsts: [
      ...[6, 5, 4, 3, 2, 1].map((v) => ({ value: String(v), label: `Volume ${String(v)}` })),
      { value: "", label: "Side stories" },
    ],
    first: "6",
    ...more,
  };
}

const spots =
  "Harbour Town|41|1,Tidewater Mill|9|2,The Ferry Landing|6|1,The Northern Road|5|6,The Archive|4|4,The Old Lighthouse|3|3,Bellmaker’s Square|2|1,The Rope Bridge|2|2,Heron Pond|2|5,Fennel Hill|2|7,The Glass Orchard|1|7,Cooper’s Yard|1|2,The Long Stair|1|3,The Clock House|1|4,The Dry Fountain|1|7,The Boat Sheds|1|1,The Fish Steps|1|6,The Salt Flats|0|5,Millbrook Lane|0|3";

/** The 19 places of the prototype of Locations (phase 56). */
export const everywhere: readonly Who[] = spots.split(",").map((words): Who => {
  const [name = "", count, met] = words.split("|");
  const also = { "The Archive": ["the Old Archive"], "Harbour Town": ["Harbour"] }[name];
  return { name, stories: Number(count), met: Number(met), also };
});

/** The answer of Locations: one wide plate, medium ones, no roles. */
export function placesView(
  places: readonly Who[] = everywhere,
  more: Partial<NamesView> = {},
): NamesView {
  const view = namesView(places);
  const say = (n: number) => plural(n, "place", "places");
  const names = view.names.map((card): Card => {
    const { met, opened } = card;
    return {
      ...card,
      met: met && { ...met, words: met.words.replace("met", "seen") },
      wordsMet:
        opened &&
        `${card.words}, ${met?.short === "Side" ? "Side stories" : (met?.short.replace("Vol.", "Volume") ?? "")}`,
      opened: opened && {
        ...opened,
        facts: opened.facts.slice(0, 2),
        stories: opened.stories.map(({ story }) => ({ story })),
      },
    };
  });
  const [first, ...others] = names;
  const leads = first !== undefined && Number(first.count ?? 0) > 1 ? [first] : [];
  if (leads[0] !== undefined) {
    leads[0].nextBest = first?.opened?.stories.find(
      ({ story }) => stories[story]?.part === "to_read",
    )?.story;
  }
  const rest = leads.length > 0 ? others : names;
  const heading = leads.length > 0 ? "Everywhere else" : "Everywhere";
  const groups = (sorted: readonly Card[], words?: string) => {
    const ids = (seen: boolean) =>
      sorted.filter((c) => (c.opened !== undefined) === seen).map((c) => c.id);
    const [some, none] = [ids(true), ids(false)];
    return [
      ...(some.length === 0
        ? []
        : [
            {
              plates: "medium" as const,
              names: some,
              ...(words === undefined ? {} : { heading, words }),
            },
          ]),
      ...(none.length === 0
        ? []
        : [
            {
              plates: "small" as const,
              names: none,
              heading: "In no side story",
              words: say(none.length),
            },
          ]),
    ];
  };
  const met = (c: Card) => places.find((p) => p.name === c.name)?.met ?? 9;
  const plainName = (c: Card) => c.name.replace(/^the /i, "");
  const byName = (a: Card, b: Card) => plainName(a).localeCompare(plainName(b), "en");
  const average = (c: Card) => Number(c.average?.exact ?? -1);
  return {
    ...view,
    noun: names.length === 1 ? "place" : "places",
    tail: "seen so far",
    title: `${say(names.length)} seen so far`,
    short: say(names.length),
    names,
    leads: leads.map((c) => c.id),
    sorts: [
      { key: "stories", label: "Most stories", groups: groups(rest) },
      { key: "name", label: "Name", groups: groups(rest.toSorted(byName), "A to Z") },
      {
        key: "met",
        label: "First seen",
        groups: groups(
          rest.toSorted((a, b) => met(a) - met(b) || byName(a, b)),
          "in the order you saw them",
        ),
      },
      {
        key: "average",
        label: "Average",
        groups: groups(
          rest.toSorted((a, b) => average(b) - average(a) || byName(a, b)),
          "best average first",
        ),
      },
    ],
    hidden: [
      { id: "reed-bank", stamp: "stamp-reed-bank", name: "The Reed Bank", words: "2 stories" },
    ],
    ...more,
  };
}

/** Two places of the first day: no wide plate yet. */
export const placesDayOne: readonly Who[] = [
  { name: "Harbour Town", stories: 1, met: 1 },
  { name: "The Ferry Landing", stories: 0, met: 1 },
];

/** A place typed wrong, to be merged into Harbour Town. */
export const placesWithMistake: readonly Who[] = [
  ...everywhere,
  { name: "Harbor Town", stories: 1, met: 1 },
];

/** Three people of the first day: nobody has two stories yet. */
export const dayOne: readonly Who[] = [
  { name: "Alder", stories: 1, met: 1 },
  { name: "Cassia", stories: 0, met: 1 },
  { name: "Brannoch", stories: 0, met: 1 },
];

/** A name typed wrong, to be merged into Alder. */
export const withMistake: readonly Who[] = [
  ...everyone,
  { name: "Alder Wrenn", stories: 1, met: 1 },
];
