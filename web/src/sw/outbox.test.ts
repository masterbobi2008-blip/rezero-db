import { describe, expect, it, vi } from "vitest";
import {
  add,
  inOrder,
  type Fetcher,
  postTo,
  savePath,
  sendAll,
  type Entry,
  type Poster,
  type Saved,
} from "./outbox";
import { memoryStore } from "./store";

// The outbox's core (phase 26, D15 N1): saves wait on the device and go out oldest first, one at a
// time, once each.

const answer: Saved = { message: "Session logged", askCompleted: false };

function entry(opId: string, createdAt: string, over: Partial<Entry> = {}): Entry {
  return {
    opId,
    body: JSON.stringify({ opId, work: "w", from: "1", to: "2" }),
    shown: { work: "w", title: "A made-up book", from: "1", to: "2", date: "2026-12-19" },
    createdAt,
    status: "waiting",
    ...over,
  };
}

describe("adding to the outbox", () => {
  it("a second save with the same operation ID adds nothing", async () => {
    const store = memoryStore();
    expect(await add(store, entry("a", "2026-12-19T10:00:00Z"))).toBe(true);
    expect(await add(store, entry("a", "2026-12-19T11:00:00Z", { body: "{}" }))).toBe(false);
    const all = await store.list();
    expect(all).toHaveLength(1);
    expect(all[0]?.createdAt).toBe("2026-12-19T10:00:00Z"); // the first one stands
  });

  it("lists oldest first, the ID breaking a tie", () => {
    const order = inOrder([
      entry("c", "2026-12-19T10:00:02Z"),
      entry("b", "2026-12-19T10:00:00Z"),
      entry("a", "2026-12-19T10:00:00Z"),
    ]).map((e) => e.opId);
    expect(order).toEqual(["a", "b", "c"]);
  });
});

describe("sending", () => {
  async function filled(...entries: Entry[]) {
    const store = memoryStore();
    for (const e of entries) await store.put(e);
    return store;
  }
  const saved: Poster = () => Promise.resolve({ kind: "saved", answer });

  it("sends oldest first, one at a time, and keeps the answer until the app has told the person", async () => {
    const store = await filled(
      entry("late", "2026-12-19T10:05:00Z"),
      entry("early", "2026-12-19T10:00:00Z"),
    );
    const order: string[] = [];
    let running = 0;
    let most = 0;
    const post: Poster = async (e) => {
      running += 1;
      most = Math.max(most, running);
      await Promise.resolve();
      order.push(e.opId);
      running -= 1;
      return { kind: "saved", answer };
    };
    const changed = vi.fn();
    const outcome = await sendAll(store, post, changed);
    expect(order).toEqual(["early", "late"]);
    expect(most).toBe(1);
    expect(outcome).toEqual({ sent: 2, refused: 0 });
    expect(changed).toHaveBeenCalledTimes(2);
    const left = await store.list();
    expect(left.map((e) => e.status)).toEqual(["sent", "sent"]);
    expect(left[0]?.answer).toEqual(answer);
  });

  it("sends nothing twice: an entry already sent is left alone", async () => {
    const store = await filled(entry("a", "2026-12-19T10:00:00Z", { status: "sent", answer }));
    const post = vi.fn(saved);
    expect((await sendAll(store, post)).sent).toBe(0);
    expect(post).not.toHaveBeenCalled();
  });

  it("a refusal is kept with its reason, and the ones behind it still go", async () => {
    const store = await filled(
      entry("a", "2026-12-19T10:00:00Z"),
      entry("b", "2026-12-19T10:01:00Z"),
    );
    const post: Poster = (e) =>
      Promise.resolve(
        e.opId === "a"
          ? {
              kind: "refused",
              problem: { status: 422, fields: [{ field: "to", message: "Past the last page." }] },
            }
          : { kind: "saved", answer },
      );
    expect(await sendAll(store, post)).toEqual({ sent: 1, refused: 1 });
    const [a, b] = await store.list();
    expect(a?.status).toBe("refused");
    expect(a?.problem?.fields[0]?.message).toBe("Past the last page.");
    expect(b?.status).toBe("sent");
  });

  it("stops at a lost connection and keeps everything, in order", async () => {
    const store = await filled(
      entry("a", "2026-12-19T10:00:00Z"),
      entry("b", "2026-12-19T10:01:00Z"),
    );
    const post = vi.fn<Poster>(() => Promise.reject(new TypeError("Failed to fetch")));
    const outcome = await sendAll(store, post);
    expect(outcome).toEqual({ sent: 0, refused: 0, stopped: "later" });
    expect(post).toHaveBeenCalledTimes(1); // it didn't go on to the next
    expect((await store.list()).map((e) => e.status)).toEqual(["waiting", "waiting"]);
  });

  it("stops when signed out and keeps everything for after the next sign-in", async () => {
    const store = await filled(entry("a", "2026-12-19T10:00:00Z"));
    const outcome = await sendAll(store, () => Promise.resolve({ kind: "signed-out" }));
    expect(outcome.stopped).toBe("signed-out");
    expect((await store.list())[0]?.status).toBe("waiting");
  });

  it("sends up to and including one entry when asked, never ahead of an older one", async () => {
    const store = await filled(
      entry("a", "2026-12-19T10:00:00Z"),
      entry("b", "2026-12-19T10:01:00Z"),
      entry("c", "2026-12-19T10:02:00Z"),
    );
    const order: string[] = [];
    const post: Poster = (e) => {
      order.push(e.opId);
      return Promise.resolve({ kind: "saved", answer });
    };
    await sendAll(store, post, () => undefined, "b");
    expect(order).toEqual(["a", "b"]);
    expect((await store.list()).map((e) => e.status)).toEqual(["sent", "sent", "waiting"]);
  });
});

describe("the request to the API", () => {
  const e = entry("a", "2026-12-19T10:00:00Z");
  function reply(status: number, body?: unknown) {
    const fetcher = vi.fn<Fetcher>(() =>
      Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status })),
    );
    return { fetcher, post: postTo(fetcher) };
  }

  it("sends the entry's own text, byte for byte, to the one address", async () => {
    const { fetcher, post } = reply(201, { ...answer });
    await post(e);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe(savePath);
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(e.body);
    expect(init?.credentials).toBe("same-origin");
  });

  it("reads 201 as saved, with the words and the story to complete", async () => {
    const { post } = reply(201, {
      message: "Session logged",
      askCompleted: true,
      completedMessage: "Session logged. It is now Completed.",
      story: { id: "s", version: 4, status: "reading" },
    });
    expect(await post(e)).toEqual({
      kind: "saved",
      answer: {
        message: "Session logged",
        askCompleted: true,
        completedMessage: "Session logged. It is now Completed.",
        story: { id: "s", version: 4, status: "reading" },
      },
    });
  });

  it.each([404, 409, 422])("reads %i as the server's no, with its reasons", async (status) => {
    const { post } = reply(status, {
      title: "Not good",
      errors: [{ field: "to", code: "invalid", message: "Past the last page." }, { nope: 1 }],
    });
    expect(await post(e)).toEqual({
      kind: "refused",
      problem: {
        status,
        title: "Not good",
        fields: [{ field: "to", message: "Past the last page." }],
      },
    });
  });

  it("reads a plain 404 with no body as a refusal too", async () => {
    expect(await reply(404).post(e)).toEqual({
      kind: "refused",
      problem: { status: 404, fields: [] },
    });
  });

  it("reads 401 as signed out and anything else as later", async () => {
    expect((await reply(401).post(e)).kind).toBe("signed-out");
    for (const status of [403, 500, 502, 503]) {
      expect((await reply(status).post(e)).kind).toBe("later");
    }
  });

  it("treats a 201 it can't read as later (it is sent again, and the server answers from what it kept)", async () => {
    expect((await reply(201, { nothing: true }).post(e)).kind).toBe("later");
  });

  it("gives up waiting after the time-out, as a failed connection", async () => {
    const post = postTo(() => new Promise<Response>(() => undefined), 20);
    await expect(post(e)).rejects.toMatchObject({ name: "TimeoutError" });
  });
});
