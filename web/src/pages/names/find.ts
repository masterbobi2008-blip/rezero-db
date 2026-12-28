import type { Schemas } from "../../api/client";
import type { NamesView } from "../../api/client";
import type { Sort } from "./address";

export type Card = Schemas["NameCard"];

/** Case and apostrophes don't matter when typing a name. */
const plain = (text: string) =>
  text
    .toLocaleLowerCase("en")
    .replace(/['’‘ʼ]/g, "")
    .trim();

export interface Found {
  card: Card;
  /** The other name that matched, where the name itself didn't. */
  also?: string;
}

/** Everyone in the order that is chosen: the leads first, then the groups. */
export function inOrder(view: NamesView, sort: Sort): Card[] {
  const byId = new Map(view.names.map((c) => [c.id, c]));
  const groups = view.sorts.find((s) => s.key === sort)?.groups ?? [];
  return [...view.leads, ...groups.flatMap((g) => g.names)].flatMap((id) => byId.get(id) ?? []);
}

/** Who matches what is typed, in names and other names. */
export function find(cards: readonly Card[], typed: string): Found[] {
  const wanted = plain(typed);
  return cards.flatMap((card): Found[] => {
    if (plain(card.name).includes(wanted)) return [{ card }];
    const also = card.also.find((name) => plain(name).includes(wanted));
    return also === undefined ? [] : [{ card, also }];
  });
}

/** The one of exactly this name, by any of its names. */
export function exactly(cards: readonly Card[], typed: string): Card | undefined {
  const wanted = plain(typed);
  return cards.find((c) => [c.name, ...c.also].some((name) => plain(name) === wanted));
}

/**
 * When each plate comes in the first opening of a visit, in milliseconds: in the order they were
 * met, a volume at a time, and the ones of one volume a moment apart. With many volumes the steps
 * get shorter, so it never lasts longer.
 */
export function openingTimes(
  cards: readonly Card[],
  steps: number,
  { gap, last }: { gap: number; last: number },
): ReadonlyMap<string, number> {
  const start = 250;
  const spread = 150;
  const between = steps < 2 ? 0 : Math.min(gap, (last - start) / (steps - 1));
  const at = new Map<string, number>();
  for (let step = 0; step < steps; step++) {
    const together = cards.filter((c) => c.step === step);
    together.forEach((card, i) => {
      at.set(card.id, start + step * between + (spread * i) / together.length);
    });
  }
  return at;
}
