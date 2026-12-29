import { describe, expect, it } from "vitest";
import { cut, find } from "./find";
import { guideView } from "./fixture";

const topics = guideView.topics;
const text = (pieces: readonly { text: string }[]) => pieces.map((p) => p.text).join("");

describe("the search over the topics", () => {
  it("finds words in a name and in a sentence, in the page's order", () => {
    const found = find(topics, "rest day");
    expect(found.map((r) => r.id)).toEqual(["journey-day", "pace", "streaks"]);
    for (const result of found) {
      expect([...result.name, ...result.sentence].some((p) => p.found)).toBe(true);
    }
  });

  it("cuts a long sentence around the words, at whole words", () => {
    const [result] = find(topics, "never move");
    const shown = text(result?.sentence ?? []);
    expect(shown).toMatch(/^… .*never move/);
    expect(shown.length).toBeLessThan(66);
    const whole = topics.find((t) => t.id === "pages-read")?.sentences[2];
    expect(whole).toContain(shown.replace(/^… | …$/g, ""));
  });

  it("holds the words even when they are at the sentence's end or longer than the room", () => {
    const sentence = topics[1]?.sentences[1] ?? "";
    for (const words of [sentence.slice(-14), sentence.slice(0, 68)]) {
      expect(text(find(topics, words)[0]?.sentence ?? [])).toContain(words);
    }
  });

  it("doesn't mind capitals, spaces around it or the kind of apostrophe", () => {
    expect(find(topics, "  DIDN'T read ").map((r) => r.id)).toEqual(["started-finished-days"]);
    expect(find(topics, "dragon fruit")).toEqual([]);
    expect(find(topics, "   ")).toEqual([]);
  });

  it("cuts a text without losing a letter", () => {
    expect(cut("Rest days, rest days", "rest")).toEqual([
      { text: "Rest", found: true },
      { text: " days, ", found: false },
      { text: "rest", found: true },
      { text: " days", found: false },
    ]);
  });
});
