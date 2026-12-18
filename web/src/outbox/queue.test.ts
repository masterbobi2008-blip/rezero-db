import { afterEach, describe, expect, it, vi } from "vitest";
import { openStore } from "../sw/store";
import type { LogForm } from "../pages/log/model";
import { queueSave, saveRequest, saveSession, sendWaiting } from "./queue";

// Saving through the outbox (phase 26, D15 N1): the day is fixed on the device when the person
// taps Save, and the request that is kept is the request that is sent, every time.

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const form: LogForm = {
  work: "work-v5",
  from: "121",
  to: "130",
  dateMode: "today",
  otherDate: "",
  reread: false,
  estimated: false,
  notes: "",
  otherTitle: "",
  otherPages: "",
};
const opId = "0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c57";
const tap = new Date("2026-12-19T21:50:03.512Z"); // 23:50 in Sofia

describe("the request a save is kept as", () => {
  it("fixes Today and Yesterday as plain dates in Sofia's time, and the moment of the tap", () => {
    const today = saveRequest({ form, title: "A", opId, now: tap });
    expect(today.save).toMatchObject({
      opId,
      work: "work-v5",
      from: "121",
      to: "130",
      dateMode: "other",
      otherDate: "2026-12-19",
      loggedAt: "2026-12-19T21:50:03.512Z",
      notes: null,
    });
    const yesterday = saveRequest({
      form: { ...form, dateMode: "yesterday" },
      title: "A",
      opId,
      now: tap,
    });
    expect(yesterday.save.otherDate).toBe("2026-12-18");
  });

  it("keeps a date the person picked as it is", () => {
    const other = saveRequest({
      form: { ...form, dateMode: "other", otherDate: "2026-12-01", notes: "A note" },
      title: "A",
      opId,
      now: tap,
    });
    expect(other.save).toMatchObject({
      dateMode: "other",
      otherDate: "2026-12-01",
      notes: "A note",
    });
  });

  it("a session logged at 23:50 and sent at 00:10 keeps the earlier day", async () => {
    const entry = await queueSave({ form, title: "A made-up book", opId, now: tap });
    expect(entry.shown.date).toBe("2026-12-19");
    const sentBodies: string[] = [];
    vi.stubGlobal("fetch", (request: Request) => {
      void request.text().then((t) => sentBodies.push(t));
      return Promise.resolve(
        new Response(JSON.stringify({ message: "Session logged", askCompleted: false }), {
          status: 201,
        }),
      );
    });
    // Twenty minutes later, past midnight in Sofia: what goes out is what was kept.
    vi.setSystemTime(new Date("2026-12-19T22:10:00Z"));
    await sendWaiting();
    vi.useRealTimers();
    await vi.waitFor(() => {
      expect(sentBodies).toHaveLength(1);
    });
    expect(sentBodies[0]).toBe(entry.body);
    expect(JSON.parse(sentBodies[0] ?? "{}")).toMatchObject({
      dateMode: "other",
      otherDate: "2026-12-19",
      loggedAt: "2026-12-19T21:50:03.512Z",
    });
  });
});

describe("queueing", () => {
  it("a second tap on the same details keeps the first request", async () => {
    const first = await queueSave({ form, title: "A", opId, now: tap });
    const second = await queueSave({
      form,
      title: "A",
      opId,
      now: new Date("2026-12-19T22:30:00Z"),
    });
    expect(second.body).toBe(first.body);
    expect(await (await openStore()).list()).toHaveLength(1);
  });
});

describe("saving", () => {
  it("is kept and not tried when the browser has no network at all", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(await saveSession({ form, title: "A", opId, now: tap })).toEqual({ kind: "queued" });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect((await (await openStore()).list()).map((e) => e.status)).toEqual(["waiting"]);
  });

  it("is answered by the server when it can be reached, and nothing stays", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        new Response(JSON.stringify({ message: "Session logged", askCompleted: false }), {
          status: 201,
        }),
      ),
    );
    const result = await saveSession({ form, title: "A", opId, now: tap });
    expect(result).toMatchObject({ kind: "saved", answer: { message: "Session logged" } });
    expect(await (await openStore()).list()).toHaveLength(0);
  });

  it("a refusal is shown at once and not kept", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response(JSON.stringify({ title: "x", errors: [] }), { status: 422 })),
    );
    expect(await saveSession({ form, title: "A", opId, now: tap })).toMatchObject({
      kind: "refused",
      problem: { status: 422 },
    });
    expect(await (await openStore()).list()).toHaveLength(0);
  });

  it("a server error keeps it for later", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(null, { status: 503 })));
    expect(await saveSession({ form, title: "A", opId, now: tap })).toEqual({ kind: "queued" });
    expect((await (await openStore()).list()).map((e) => e.status)).toEqual(["waiting"]);
  });
});
