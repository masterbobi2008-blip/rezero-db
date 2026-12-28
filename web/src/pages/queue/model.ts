import type { QueueView, Schemas } from "../../api/client";
import { formatCount } from "../../format/format";

// The queue as one flat list (phase 43): the current item, then what is planned. A group is
// whatever follows a volume. Everything here is about order only: which item stands after which.
// Pages and dates are the server's.

export type Item = Schemas["QueueItem"];
export type Start = Schemas["QueueStart"];
export type Places = ReadonlyMap<string, string | undefined>;

/** A move: the item stands right after another one. */
export interface Step {
  item: string;
  after: string;
}

export interface Group {
  /** The volume's item, or "start" for the group the current item is in. */
  key: string;
  volume?: Item;
  items: Item[];
  /** The item a new one stands after to land at the end of the group. */
  last: string;
}

/** The current item, then what is planned after it. */
export function flat(view: QueueView): Item[] {
  return view.current === undefined ? [...view.items] : [view.current.item, ...view.items];
}

/** The planned items by the volume they follow; the first group is the current item's. */
export function groupsOf(current: Item, items: readonly Item[]): Group[] {
  let group: Group = { key: "start", items: [], last: current.id };
  const out = [group];
  for (const item of items) {
    if (item.kind === "volume") {
      group = { key: item.id, volume: item, items: [], last: item.id };
      out.push(group);
    } else {
      group.items.push(item);
      group.last = item.id;
    }
  }
  return out;
}

/** The list with one item put after another; the same list when it can't be. */
export function moved(list: readonly Item[], { item, after }: Step): Item[] {
  const moving = list.find((it) => it.id === item);
  const rest = list.filter((it) => it.id !== item);
  const at = rest.findIndex((it) => it.id === after);
  if (moving === undefined || at < 0) return [...list];
  return [...rest.slice(0, at + 1), moving, ...rest.slice(at + 1)];
}

/** Where one step up or down leads: the item to stand after, or undefined at either end. */
export function stepTo(list: readonly Item[], id: string, by: "up" | "down"): string | undefined {
  const at = list.findIndex((it) => it.id === id);
  if (at < 1) return undefined; // the current item doesn't step; it has the books
  return by === "up" ? list[at - 2]?.id : list[at + 1]?.id;
}

export interface Book {
  key: string;
  label: string;
  volume?: number;
  /** Undefined when nothing planned stands there. */
  after: string | undefined;
  /** The place it has now. */
  here: boolean;
}

/** The books of "Move to…": next, after each volume's last story, the end. */
export function booksFor(view: QueueView, id: string): Book[] {
  const list = flat(view);
  const at = list.findIndex((it) => it.id === id);
  const before = list[at - 1]?.id;
  const rest = list.filter((it) => it.id !== id);
  const out: Book[] = [];
  const add = (key: string, label: string, after: string | undefined, volume?: number) => {
    out.push({
      key,
      label,
      after,
      here: after === before,
      ...(volume !== undefined && { volume }),
    });
  };
  const current = at === 0;
  if (!current) add("next", "Next", list[0]?.id);
  // The first group: everything before the first volume that is still to come.
  const from = current && list[0]?.kind === "volume" ? undefined : view.start?.volume;
  const start: Item[] = [];
  for (const it of rest) {
    if (it.kind === "volume" && it.id !== list[0]?.id) break;
    start.push(it);
  }
  if (from !== undefined) add("start", `With ${String(from)}`, start.at(-1)?.id, from);
  for (let i = start.length; i < rest.length; i++) {
    const volume = rest[i];
    if (volume?.kind !== "volume") continue;
    let last = i;
    while (rest[last + 1] !== undefined && rest[last + 1]?.kind !== "volume") last++;
    add(volume.id, `With ${String(volume.volume)}`, rest[last]?.id, volume.volume);
  }
  add("end", "The end", rest.at(-1)?.id);
  return out;
}

/** "2 stories to go", or "nothing planned". */
export function toGo(items: readonly Item[]): string {
  if (items.length === 0) return "nothing planned";
  return items.every((it) => it.kind === "story")
    ? `${formatCount(items.length, "story", "stories")} to go`
    : `${formatCount(items.length, "item")} to go`;
}

/**
 * The queue as it will be once the moves on their way are made. The server works out the dates:
 * `dateless` (offline) leaves out every date a move would change, otherwise the old ones stay
 * until its answer comes.
 */
export function withMoves(view: QueueView, steps: readonly Step[], dateless: boolean): QueueView {
  if (steps.length === 0 || view.current === undefined) return view;
  const was = flat(view);
  let list = was;
  for (const step of steps) list = moved(list, step);
  const first = list[0];
  if (first === undefined) return view;
  // An item's date depends on what stands before it, and on nothing else.
  const before = (all: readonly Item[], i: number) =>
    all
      .slice(0, i)
      .map((it) => it.id)
      .sort()
      .join();
  const items = list.map((item, i) => {
    const plain = { ...item, mark: undefined };
    const old = was.findIndex((it) => it.id === item.id);
    if (!dateless || before(list, i) === before(was, old)) return plain;
    return { ...plain, date: undefined, dates: undefined };
  });
  const [current, ...planned] = items;
  if (current === undefined) return view;
  if (current.id === view.current.item.id) return { ...view, items: planned };
  // Another item is first now: its card says what is known of it.
  return {
    ...view,
    current: {
      item: current,
      state: current.started ? "Reading now" : "Next up",
      reading: current.started,
      ...(current.pages !== undefined && { line: current.pages }),
    },
    ...(current.volume !== undefined && {
      start: {
        title: `After ${current.name}`,
        add: `Add after ${current.name}`,
        volume: current.volume,
        ...(current.cover !== undefined && { cover: current.cover }),
      },
    }),
    items: planned,
  };
}
