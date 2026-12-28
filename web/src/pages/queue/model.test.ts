import { describe, expect, it } from "vitest";
import {
  almostRead,
  ashes,
  festival,
  lantern,
  map,
  programme,
  quietNight,
  sampleQueue,
  volume7,
} from "./fixture";
import { booksFor, flat, groupsOf, moved, stepTo, toGo, withMoves } from "./model";

const ids = (items: readonly { id: string }[]) => items.map((it) => it.id);
const all = flat(sampleQueue);

describe("the queue as one list", () => {
  it("groups what is planned by the volume it follows", () => {
    const groups = groupsOf(ashes, sampleQueue.items);
    expect(groups.map((g) => [g.key, ids(g.items), g.last])).toEqual([
      ["start", ["lantern", "quiet-night"], "quiet-night"],
      ["volume-7", ["festival", "map", "programme"], "programme"],
    ]);
    // With nothing planned a new one stands right after the current item.
    expect(groupsOf(ashes, [])).toEqual([{ key: "start", items: [], last: "ashes" }]);
  });

  it("moving a volume moves only the book", () => {
    const list = moved(all, { item: "volume-7", after: "festival" });
    expect(ids(list)).toEqual([
      "ashes",
      "lantern",
      "quiet-night",
      "festival",
      "volume-7",
      "map",
      "programme",
    ]);
    expect(ids(moved(all, { item: "map", after: "gone" }))).toEqual(ids(all));
    expect(ids(moved(all, { item: "map", after: "map" }))).toEqual(ids(all));
  });

  it("steps stop right under the current item and at the end", () => {
    expect(stepTo(all, "lantern", "up")).toBeUndefined();
    expect(stepTo(all, "lantern", "down")).toBe("quiet-night");
    expect(stepTo(all, "quiet-night", "up")).toBe("ashes");
    expect(stepTo(all, "programme", "down")).toBeUndefined();
    expect(stepTo(all, "ashes", "down")).toBeUndefined();
  });

  it("offers a book per group, and says which place it has now", () => {
    const books = (id: string) => booksFor(sampleQueue, id).map((b) => [b.label, b.after, b.here]);
    expect(books("map")).toEqual([
      ["Next", "ashes", false],
      ["With 6", "quiet-night", false],
      ["With 7", "programme", false],
      ["The end", "programme", false],
    ]);
    expect(books("lantern")[0]).toEqual(["Next", "ashes", true]);
    expect(books("programme").at(-1)).toEqual(["The end", "map", true]);
    // The current item's own list has no Next.
    expect(books("ashes").map(([label]) => label)).toEqual(["With 6", "With 7", "The end"]);
  });

  it("says how much is to go", () => {
    expect(toGo([])).toBe("nothing planned");
    expect(toGo([lantern])).toBe("1 story to go");
    expect(toGo([lantern, quietNight])).toBe("2 stories to go");
    expect(toGo([festival, map, programme])).toBe("3 items to go");
  });
});

describe("the moves on their way", () => {
  it("shows them at once with the dates the server last said", () => {
    const view = withMoves(sampleQueue, [{ item: "map", after: "lantern" }], false);
    expect(ids(view.items).slice(0, 3)).toEqual(["lantern", "map", "quiet-night"]);
    expect(view.items[1]?.date).toBe("28 Jan");
  });

  it("offline leaves out exactly the dates a move changes", () => {
    const view = withMoves(sampleQueue, [{ item: "map", after: "lantern" }], true);
    expect(view.items.map((it) => [it.id, it.date])).toEqual([
      ["lantern", lantern.date],
      ["map", undefined],
      ["quiet-night", undefined],
      ["volume-7", undefined],
      ["festival", undefined],
      ["programme", programme.date], // the same six stand before it
    ]);
    expect(view.items[3]?.dates).toBeUndefined();
    expect(view.title).toBe(sampleQueue.title);
  });

  it("another item can become the current one, a volume with its own group", () => {
    const next = withMoves(sampleQueue, [{ item: "ashes", after: "lantern" }], false);
    expect(next.current?.item.id).toBe("lantern");
    expect(next.current?.state).toBe("Next up");
    const book = withMoves(
      { ...sampleQueue, items: [volume7, map] },
      [{ item: "ashes", after: "volume-7" }],
      false,
    );
    expect(book.start?.title).toBe("After Volume 7");
    expect(ids(book.items)).toEqual(["ashes", "map"]);
  });

  it("changes nothing when there are none, or when the item is gone", () => {
    expect(withMoves(sampleQueue, [], true)).toBe(sampleQueue);
    const view = withMoves(almostRead, [{ item: "map", after: "ashes" }], false);
    expect(view.items).toEqual([]);
  });
});
