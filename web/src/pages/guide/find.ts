import type { Schemas } from "../../api/client";

// The search over the topics (3C). It runs on the device, over the names and sentences the page
// already has. It finds what is typed as it stands, wherever it stands.

export type GuideTopic = Schemas["GuideTopic"];

/** A text cut at the places where the words stand in it. */
export interface Piece {
  text: string;
  found: boolean;
}

/** About how long a result's sentence may get. */
const longest = 60;

/** Curly and straight apostrophes are the same key to the person typing. */
const same = (text: string) => text.toLowerCase().replaceAll("’", "'");

export function wordsOf(typed: string): string {
  return same(typed).trim().replaceAll(/\s+/g, " ");
}

/** The text in pieces; one piece, not found, when the words aren't in it. */
export function cut(text: string, words: string): Piece[] {
  if (words === "") return [{ text, found: false }];
  const pieces: Piece[] = [];
  const plain = same(text);
  let from = 0;
  for (let at = plain.indexOf(words); at !== -1; at = plain.indexOf(words, from)) {
    if (at > from) pieces.push({ text: text.slice(from, at), found: false });
    from = at + words.length;
    pieces.push({ text: text.slice(at, from), found: true });
  }
  if (from < text.length) pieces.push({ text: text.slice(from), found: false });
  return pieces;
}

/** The sentence around the words, cut at whole words. */
function around(sentence: string, words: string): string {
  if (sentence.length <= longest) return sentence;
  const at = words === "" ? -1 : same(sentence).indexOf(words);
  const list = sentence.split(" ");
  // The first word that holds what was found, then words after it and before it, in turn.
  let first = 0;
  for (let end = 0; first < list.length - 1; first += 1) {
    end += (list[first] ?? "").length + 1;
    if (end > at) break;
  }
  let last = first;
  const held = () => list.slice(first, last + 1).join(" ");
  while (!same(held()).includes(words) && last < list.length - 1) last += 1;
  for (;;) {
    const before = first > 0 ? (list[first - 1] ?? "").length : undefined;
    const after = last < list.length - 1 ? (list[last + 1] ?? "").length : undefined;
    const room = longest - held().length - 1;
    if (after !== undefined && after <= room) last += 1;
    else if (before !== undefined && before <= room) first -= 1;
    else break;
  }
  return `${first > 0 ? "… " : ""}${held()}${last < list.length - 1 ? " …" : ""}`;
}

export interface Result {
  id: string;
  name: Piece[];
  sentence: Piece[];
}

/** The topics that hold the words, in the page's order. */
export function find(topics: readonly GuideTopic[], typed: string): Result[] {
  const words = wordsOf(typed);
  if (words === "") return [];
  const results: Result[] = [];
  for (const topic of topics) {
    const sentence = topic.sentences.find((s) => same(s).includes(words));
    if (sentence === undefined && !same(topic.name).includes(words)) continue;
    results.push({
      id: topic.id,
      name: cut(topic.name, words),
      sentence: cut(around(sentence ?? topic.sentences[0] ?? "", words), words),
    });
  }
  return results;
}
