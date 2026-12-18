import { describe, expect, it } from "vitest";
import { sampleContext, sampleItems, stateStart } from "./sample";
import { findItem, itemList, previewSession, savedAnswer } from "./stand-in";

// The sums the stand-in does from made-up samples, in the shapes phase 25's API will send.

function preview(state: Parameters<typeof stateStart>[0], tried = false) {
  const start = stateStart(state);
  return previewSession(sampleItems, start.form, sampleContext(start.offline, tried));
}

describe("the log page's stand-in answers", () => {
  it("opening: next page 121, Chapter 3 with 21 pages to its end", () => {
    const p = preview("opening");
    expect(p.complete).toBe(false);
    expect(p.errors).toEqual({});
    expect(p.saveAllowed).toBe(false);
    const filled = previewSession(
      sampleItems,
      { ...stateStart("opening").form, to: "130" },
      sampleContext(false, false),
    );
    expect(filled.complete).toBe(true);
    expect(filled.liveLine).toContain("10");
    expect(filled.chapterLine).toContain("Chapter 3");
  });

  it("opening: the ribbon and chapter lines name 110 of 248 and the chapter", () => {
    const p = preview("opening");
    expect(p.item.ribbon).toContain("110");
    expect(p.item.ribbon).toContain("248");
    expect(p.item.chapter).toContain("Chapter 3");
    expect(p.item.chapter).toContain("21");
  });

  it("overlap: 115 to 130 overlaps what is logged", () => {
    const p = preview("overlap");
    expect(p.warning?.kind).toBe("overlap");
    expect(p.warning?.changeFrom).toBe(121);
    expect(p.saveLabel).toBe("Save anyway");
    expect(p.thread?.overlap).not.toBeNull();
  });

  it("last: 143 to 156 reaches the end and may ask Set completed", () => {
    const p = preview("last");
    expect(p.reachesEnd).toBe(true);
    expect(p.saveAllowed).toBe(true);
    expect(savedAnswer(p, null, false).ask).toBe(true);
    expect(savedAnswer(p, true, false).message).toBe(
      "Session logged. Ashes on the Northern Road is now Completed.",
    );
    expect(savedAnswer(p, false, false).message).toBe("Session logged");
  });

  it("first session: Save moves the item to Reading", () => {
    const p = preview("first");
    expect(p.autoReading).toBe(true);
    expect(savedAnswer(p, null, false)).toEqual({
      ask: false,
      message: "Session logged. The Lantern Keeper's Wager is now Reading.",
    });
  });

  it("problems: both fields get a message and Save is not allowed", () => {
    const p = preview("problems");
    expect(p.problemCount).toBeGreaterThan(0);
    expect(p.problemLine).not.toBeNull();
    expect(p.saveAllowed).toBe(false);
    expect(p.errors.to).toBeTruthy();
  });

  it("unknown last page: no thread, an open-ended line, To the end is off", () => {
    const p = preview("unknown");
    expect(p.thread).toBeNull();
    expect(p.openEnded).not.toBeNull();
    expect(p.endReason).not.toBe("");
  });

  it("offline: the saved answer says the session waits", () => {
    const p = preview("offline");
    const answer = savedAnswer(p, null, true);
    expect(answer.message).toMatch(/waits|waiting|device/i);
  });

  it("a re-read never reaches the end", () => {
    const p = preview("reread");
    expect(p.reachesEnd).toBe(false);
  });

  it("the picker's groups come in order and a search that matches nothing is empty", () => {
    const groups = itemList(sampleItems, "");
    expect(groups.map((g) => g.name)).toEqual([
      "Being read",
      "Not finished",
      "Finished",
      "Something else",
    ]);
    expect(itemList(sampleItems, "zzzz")).toEqual([]);
    expect(itemList(sampleItems, "mill").flatMap((g) => g.entries)).toHaveLength(1);
  });

  it("finds an item by its id", () => {
    expect(findItem(sampleItems, "v5").title).toBe("Volume 5");
  });
});
