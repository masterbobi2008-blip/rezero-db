import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropAllViews } from "../api/kept";
import { sheets } from "../pages/settings/fixture";
import { fakeServer } from "../test-server";
import { startKeepUp } from "./keep-up";

// The app asks for the sheet's push again only while there is a reason (phase 71).

const minute = 60_000;
let client: QueryClient;
let stop: (() => void) | undefined;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  client = new QueryClient();
  client.setQueryData(["views", "home"], {});
});
afterEach(async () => {
  stop?.();
  stop = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  await dropAllViews();
});

function start(first: object, afterPush: object = first) {
  const replies: Parameters<typeof fakeServer>[0] = {
    "GET /api/v1/sheet": { status: 200, body: first },
    "POST /api/v1/sheet/push": { status: 200, body: afterPush },
  };
  const sent = fakeServer(replies);
  stop = startKeepUp(client);
  return { replies, asked: () => sent.map((s) => s.method) };
}
const save = () => client.invalidateQueries({ queryKey: ["views"] });

describe("keeping up", () => {
  it("asks once on opening and then stays quiet", async () => {
    const { asked } = start(sheets.good);
    await vi.advanceTimersByTimeAsync(5 * minute);
    expect(asked()).toEqual(["GET"]);
  });

  it("asks for the push again every minute while the server says so", async () => {
    const { asked, replies } = start(sheets.behind);
    await vi.advanceTimersByTimeAsync(minute / 2);
    expect(asked()).toEqual(["GET", "POST"]);
    await vi.advanceTimersByTimeAsync(minute);
    expect(asked()).toEqual(["GET", "POST", "GET", "POST"]);
    replies["GET /api/v1/sheet"] = { status: 200, body: sheets.good };
    await vi.advanceTimersByTimeAsync(5 * minute);
    expect(asked()).toEqual(["GET", "POST", "GET", "POST", "GET"]);
  });

  it("looks once a minute after a save", async () => {
    const { asked } = start(sheets.good);
    await vi.advanceTimersByTimeAsync(minute);
    await save();
    await vi.advanceTimersByTimeAsync(minute / 2);
    expect(asked()).toEqual(["GET"]);
    await vi.advanceTimersByTimeAsync(5 * minute);
    expect(asked()).toEqual(["GET", "GET"]);
  });

  it.each([
    ["no sheet is linked", sheets.none],
    ["the push after each save is off", { ...sheets.good, pushAfterSave: false }],
  ])("doesn't look after a save when %s", async (_, view) => {
    const { asked } = start(view);
    await vi.advanceTimersByTimeAsync(1000);
    await save();
    await vi.advanceTimersByTimeAsync(5 * minute);
    expect(asked()).toEqual(["GET"]);
  });

  it("waits while the tab is hidden, and looks when it is back", async () => {
    const hidden = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    const { asked } = start(sheets.behind, sheets.pushing);
    await vi.advanceTimersByTimeAsync(5 * minute);
    expect(asked()).toEqual([]);
    hidden.mockRestore();
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(asked()).toEqual(["GET", "POST"]);
  });

  it("looks again when the tab is back after a while, for the dot on the gear", async () => {
    let now = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const { asked } = start(sheets.good);
    await vi.advanceTimersByTimeAsync(1000);
    now += 9 * minute;
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(asked()).toEqual(["GET"]);
    now += 2 * minute;
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(asked()).toEqual(["GET", "GET"]);
    expect(client.getQueryData(["sheet"])).toMatchObject({ state: "good" });
    vi.mocked(Date.now).mockRestore();
  });

  it("stops with the session", async () => {
    const { asked } = start(sheets.behind);
    await vi.advanceTimersByTimeAsync(1000);
    stop?.();
    await vi.advanceTimersByTimeAsync(5 * minute);
    expect(asked()).toEqual(["GET", "POST"]);
  });
});
