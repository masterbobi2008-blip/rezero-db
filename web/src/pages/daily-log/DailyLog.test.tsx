import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropAllViews, resetKeptForTests } from "../../api/kept";
import { snackbar } from "../../components/Snackbar";
import { resetConnectionForTests } from "../../outbox/connection";
import { routeTree } from "../../routeTree.gen";
import type { Entry } from "../../sw/outbox";
import { openStore } from "../../sw/store";
import { FakeLog } from "./fixture";

// The Daily Log on a made-up stand-in for the API (phase 28), as Bobi's picks describe it: the
// strip, the calendar's keyboard and labels, the table view, the day and session pop-ups,
// delete with Undo, the Trash, paging and folded months, "On this device", offline, and the
// states. The page shows what the server sends and works nothing out.
configure({ asyncUtilTimeout: 15_000 });
// Whole pages in jsdom are slow when every test file runs at once.
vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(async () => {
  snackbar.clear();
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  await dropAllViews();
  resetKeptForTests();
  resetConnectionForTests();
  await (await openStore()).clear();
});

const phoneQuery = "(max-width: 700px)";

/** A browser whose media queries say what the test says (the rest are false). */
function media(matching: string[]) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matching.includes(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

interface Sent {
  method: string;
  path: string;
  query: URLSearchParams;
  body: Record<string, unknown> | undefined;
}

type Reply = { status: number; body?: unknown } | "offline" | "never";
type Handler = (sent: Sent, count: number) => Reply | undefined;

const daily = "/api/v1/views/daily-log";
const problem = (status: number, errorId?: string) => ({
  status,
  body: { type: "about:blank", title: "Problem", status, errorId },
});

/** The API, made up: the session, the Daily Log's view and diary pages, delete and restore. */
function serve(log: FakeLog, extra: Handler = () => undefined): Sent[] {
  const sent: Sent[] = [];
  const counts = new Map<string, number>();
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url);
    const text = await request.text();
    const s: Sent = {
      method: request.method,
      path: url.pathname,
      query: url.searchParams,
      body: text === "" ? undefined : (JSON.parse(text) as Record<string, unknown>),
    };
    sent.push(s);
    const key = `${s.method} ${s.path}`;
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    const reply = extra(s, count) ?? standard(log, s);
    if (reply === "offline") throw new TypeError("Failed to fetch");
    if (reply === "never") return new Promise<Response>(() => undefined);
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: {
        "Content-Type": reply.status >= 400 ? "application/problem+json" : "application/json",
      },
    });
  });
  return sent;
}

function standard(log: FakeLog, s: Sent): Reply {
  if (s.method === "GET" && s.path === "/api/v1/session")
    return { status: 200, body: { name: "someone", devices: [] } };
  if (s.method === "GET" && s.path === daily) return { status: 200, body: log.view() };
  if (s.method === "GET" && s.path === `${daily}/diary`) {
    const month = s.query.get("month") ?? "";
    if (!log.months.includes(month)) return { status: 404 };
    return {
      status: 200,
      body: log.page(month, {
        before: s.query.get("before") ?? undefined,
        through: s.query.get("through") ?? undefined,
      }),
    };
  }
  const id = /^\/api\/v1\/reading-sessions\/([^/]+)(\/restore)?$/.exec(s.path);
  if (id?.[1] !== undefined && s.method === "DELETE") {
    const done = log.remove(id[1], Number(s.query.get("baseVersion")));
    return done === undefined ? problem(409, "E-CHG123") : { status: 200, body: done };
  }
  if (id?.[1] !== undefined && id[2] !== undefined && s.method === "POST") {
    const done = log.restore(id[1], Number(s.body?.baseVersion));
    return done === undefined ? problem(409, "E-CHG123") : { status: 200, body: done };
  }
  return { status: 404 };
}

function open(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

/** Opens the page and waits until the server's answer is drawn. */
async function page(path = "/daily-log") {
  media([]);
  const router = open(path);
  await screen.findByRole("list", { name: "Your reading in numbers" });
  return router;
}

const cell = (name: string) => screen.getByRole("button", { name });
const strip = () => screen.getByRole("list", { name: "Your reading in numbers" });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("the page", () => {
  it("shows the header, the strip and the streak lights' label", async () => {
    serve(new FakeLog());
    await page();
    expect(screen.getByText("8 reading days out of 172")).toBeTruthy();
    const log = screen.getByRole("link", { name: "Log reading" });
    expect(log.getAttribute("href")).toBe("/log?from=%2Fdaily-log");
    const numbers = within(strip());
    for (const words of [
      "Day 172",
      "Last 7 days: 10.7 pages a day",
      "Longest: 21 days",
      "Today counts once you log",
      "164 rest days",
      "of 172 days counted",
      "94",
      "18.8 per reading day",
      "Best day: 65 · 10 Aug 2026",
    ])
      expect(numbers.getByText(words)).toBeTruthy();
    expect(
      numbers.getByRole("img", { name: "Last 14 days: 5 reading days, today not logged yet" }),
    ).toBeTruthy();
  });

  it("keeps the headings in order: the page, its sections, then the days", async () => {
    serve(new FakeLog());
    await page();
    const headings = screen
      .getAllByRole("heading")
      .map((h) => `${h.tagName} ${h.textContent}`)
      .slice(0, 4);
    expect(headings).toEqual([
      "H1 Daily Log",
      "H2 Calendar",
      "H2 Sessions",
      "H3 18 DecFriday · day 171 · 14 pages",
    ]);
  });

  it("marks Reading as the current section and has no sample strip", async () => {
    serve(new FakeLog());
    await page();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("button", { name: "Reading, current section" })).toBeTruthy();
    const tabs = screen.getByRole("navigation", { name: "Reading" });
    expect(within(tabs).getByRole("link", { name: "Daily Log" }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(screen.queryByRole("region", { name: "Sample data" })).toBeNull();
    expect(screen.queryByText(/Sample data/)).toBeNull();
  });
});

describe("the calendar", () => {
  it("labels every cell, and the days still to come are not buttons", async () => {
    serve(new FakeLog());
    await page();
    expect(cell("17 Dec 2026: 22 pages")).toBeTruthy();
    expect(cell("13 Dec 2026: rest day")).toBeTruthy();
    expect(cell("19 Dec 2026, today: no pages yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /20 Dec 2026/ })).toBeNull();
    expect(screen.getByRole("img", { name: "20 Dec 2026: still to come" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "December" })).toBeTruthy();
  });

  it("is one Tab stop that lands on today, with the arrows and Page keys moving the focus", async () => {
    serve(new FakeLog());
    await page();
    const grid = screen.getByRole("group", { name: "Pages read each day" });
    const stops = within(grid)
      .getAllByRole("button")
      .filter((b) => b.tabIndex === 0);
    expect(stops.map((b) => b.getAttribute("aria-label"))).toEqual([
      "19 Dec 2026, today: no pages yet",
    ]);
    // Tab from the table switch, which comes just before it.
    screen.getByRole("button", { name: "View as table" }).focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(cell("19 Dec 2026, today: no pages yet"));
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(cell("18 Dec 2026: 14 pages"));
    await userEvent.keyboard("{ArrowUp}");
    expect(document.activeElement?.getAttribute("aria-label")).toMatch(/^11 Dec 2026/);
    await userEvent.keyboard("{PageUp}");
    expect(document.activeElement?.getAttribute("aria-label")).toMatch(/^11 Nov 2026/);
    await userEvent.keyboard("{PageDown}{ArrowRight}");
    expect(document.activeElement?.getAttribute("aria-label")).toMatch(/^12 Dec 2026/);
    // Still one Tab stop: the one with the focus.
    expect(
      within(grid)
        .getAllByRole("button")
        .filter((b) => b.tabIndex === 0),
    ).toHaveLength(1);
    // Past today there is nowhere to go.
    cell("19 Dec 2026, today: no pages yet").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(cell("19 Dec 2026, today: no pages yet"));
  });

  it("opens a day with Enter, and Escape gives the focus back to its cell", async () => {
    serve(new FakeLog());
    await page();
    const day = cell("17 Dec 2026: 22 pages");
    day.focus();
    await userEvent.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog", { name: "17 Dec" });
    expect(day.getAttribute("aria-expanded")).toBe("true");
    expect(within(dialog).getByText("Thursday · day 170 · 22 pages")).toBeTruthy();
    expect(within(dialog).getByText("Volume · Chapter 2–3 · finishes Chapter 2")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(day);
    });
  });

  it("says why a rest day and today have no sessions, with no diary link", async () => {
    serve(new FakeLog());
    await page();
    await userEvent.click(cell("14 Dec 2026: rest day"));
    let dialog = await screen.findByRole("dialog", { name: "14 Dec" });
    expect(within(dialog).getByText("No sessions on this day.")).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Show this day in the diary" })).toBeNull();
    // A press on another day switches the day (the open pop-up hides the page from the
    // accessibility tree, so the cell is found with `hidden`).
    await userEvent.click(
      screen.getByRole("button", { name: "19 Dec 2026, today: no pages yet", hidden: true }),
    );
    dialog = await screen.findByRole("dialog", { name: "19 Dec" });
    expect(within(dialog).getByText("Nothing logged yet today.")).toBeTruthy();
  });

  it("shows a day in the diary: it asks down to that day, and the focus goes to its heading", async () => {
    const sent = serve(new FakeLog());
    await page();
    await userEvent.click(cell("17 Dec 2026: 22 pages"));
    const dialog = await screen.findByRole("dialog", { name: "17 Dec" });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Show this day in the diary" }),
    );
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("dl-day-2026-12-17");
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    const asked = sent.filter((s) => s.path === `${daily}/diary`);
    expect(asked.map((s) => s.query.toString())).toEqual(["month=2026-12&through=2026-12-17"]);
  });

  it("opens a folded month to show one of its days", async () => {
    const sent = serve(new FakeLog());
    await page();
    await userEvent.click(cell("20 Nov 2026: 12 pages"));
    const dialog = await screen.findByRole("dialog", { name: "20 Nov" });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Show this day in the diary" }),
    );
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("dl-day-2026-11-20");
    });
    expect(
      screen.getByRole("button", { name: /November 2026/ }).getAttribute("aria-expanded"),
    ).toBe("true");
    expect(sent.some((s) => s.query.get("through") === "2026-11-20")).toBe(true);
  });

  it("has a table view: a caption, Date row headers and the month chips", async () => {
    serve(new FakeLog());
    await page();
    const toggle = screen.getByRole("button", { name: "View as table" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    await userEvent.click(toggle);
    const back = screen.getByRole("button", { name: "View as calendar" });
    expect(back.getAttribute("aria-pressed")).toBe("true");
    const table = screen.getByRole("table", { name: "Pages read each day, December 2026" });
    expect(within(table).getByRole("columnheader", { name: "Date" })).toBeTruthy();
    const today = within(table).getByRole("rowheader", { name: "19 Dec (today)" });
    expect(today.closest("tr")?.textContent).toContain("Not logged yet");
    expect(
      within(table).getByRole("rowheader", { name: "2 Dec" }).closest("tr")?.textContent,
    ).toContain("Rest day");
    const months = screen.getByRole("group", { name: "Month" });
    await userEvent.click(within(months).getByRole("button", { name: "November" }));
    expect(screen.getByRole("table", { name: "Pages read each day, November 2026" })).toBeTruthy();
    await userEvent.click(back);
    expect(cell("17 Dec 2026: 22 pages")).toBeTruthy();
  });
});

describe("the diary", () => {
  it("opens at the day the address asks for, with the days before it, and the focus on it", async () => {
    const sent = serve(new FakeLog());
    await page("/daily-log?day=2026-12-12");
    await waitFor(() => {
      expect(document.activeElement?.closest("[data-day], li, section")?.textContent).toContain(
        "12 Dec",
      );
    });
    const asked = sent.filter((s) => s.path === `${daily}/diary`);
    expect(asked.map((s) => s.query.get("through"))).toContain("2026-12-12");
    cleanup();
    await page("/daily-log?day=nonsense");
    expect(document.activeElement).toBe(document.body);
  });

  it("shows the rows and the marks, and the next days come from the server after a cursor", async () => {
    const sent = serve(new FakeLog());
    await page();
    const row = screen.getByRole("button", { name: /A Quiet Week at the Mill/ });
    expect(row.textContent).toContain("Re-read");
    expect(screen.queryByText("2 rest days · 13–14 Dec")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Show the other 2 days" }));
    expect(await screen.findByText("2 rest days · 13–14 Dec")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Short essay collection/ }).textContent).toContain(
      "Estimated",
    );
    expect(screen.queryByRole("button", { name: /Show the other/ })).toBeNull();
    const asked = sent.filter((s) => s.path === `${daily}/diary`);
    expect(asked.map((s) => s.query.toString())).toEqual(["month=2026-12&before=2026-12-16"]);
  });

  it("opens a session; Escape gives the focus back to its row", async () => {
    serve(new FakeLog());
    await page();
    const row = screen.getByRole("button", { name: /Volume 5.*p\. 107–120/ });
    await userEvent.click(row);
    const dialog = await screen.findByRole("dialog", { name: "Volume 5" });
    expect(row.getAttribute("aria-expanded")).toBe("true");
    expect(within(dialog).getByText("Volume · 18 Dec 2026 · day 171")).toBeTruthy();
    expect(within(dialog).getByText("p. 107–120 · 14 pages")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Edit session" })).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(row);
    });
  });

  it("Edit session opens the session's edit page", async () => {
    serve(new FakeLog());
    const router = await page();
    await userEvent.click(screen.getByRole("button", { name: /Volume 5.*p\. 107–120/ }));
    const dialog = await screen.findByRole("dialog", { name: "Volume 5" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Edit session" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/log/s-dec-18/edit");
    });
    expect(router.state.location.search).toEqual({ from: "/daily-log" });
  });

  it("deletes a session with Undo for 10 s; the numbers and the Trash follow the server", async () => {
    const log = new FakeLog();
    const sent = serve(log);
    await page();
    await userEvent.click(
      screen.getByRole("button", { name: /Ashes on the Northern Road.*133–142/ }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Ashes on the Northern Road" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete session" }));
    expect(await screen.findByText("Session deleted")).toBeTruthy();
    const del = sent.find((s) => s.method === "DELETE");
    expect(del?.path).toBe("/api/v1/reading-sessions/s-dec-17b");
    expect(del?.query.get("baseVersion")).toBe("2");
    expect(del?.query.get("opId")).toMatch(uuid);
    expect(await within(strip()).findByText("84")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /Ashes on the Northern Road.*133–142/ }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "Recently deleted (2)" })).toBeTruthy();
    // The day keeps its other session, and the focus goes to its heading.
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("dl-day-2026-12-17");
    });
    // Undo brings it back with the version the delete answered.
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText("Session restored")).toBeTruthy();
    const post = sent.find((s) => s.method === "POST" && s.path.endsWith("/restore"));
    expect(post?.body?.baseVersion).toBe(3);
    expect(String(post?.body?.opId)).toMatch(uuid);
    expect(await within(strip()).findByText("94")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Recently deleted (1)" })).toBeTruthy();
  });

  it("says so when the session changed somewhere else, and changes nothing", async () => {
    const log = new FakeLog();
    serve(log);
    await page();
    const s = log.sessions.find((x) => x.id === "s-dec-18");
    if (s !== undefined) s.version = 5; // another device saved it
    await userEvent.click(screen.getByRole("button", { name: /Volume 5.*p\. 107–120/ }));
    const dialog = await screen.findByRole("dialog", { name: "Volume 5" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete session" }));
    expect(
      await screen.findByText(
        "This session was changed somewhere else. Reload the page to see it.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Session deleted")).toBeNull();
  });

  it("says when a delete couldn't be made", async () => {
    serve(new FakeLog(), (s) => (s.method === "DELETE" ? "offline" : undefined));
    await page();
    await userEvent.click(screen.getByRole("button", { name: /Volume 5.*p\. 107–120/ }));
    const dialog = await screen.findByRole("dialog", { name: "Volume 5" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete session" }));
    expect(
      await screen.findByText("Couldn’t delete the session. Check your connection and try again."),
    ).toBeTruthy();
  });

  it("opens a folded month, asking the server for its days", async () => {
    const sent = serve(new FakeLog());
    await page();
    const november = screen.getByRole("button", { name: /November 2026/ });
    expect(november.getAttribute("aria-expanded")).toBe("false");
    expect(november.textContent).toContain("3 reading days · 30 pages");
    expect(sent.some((s) => s.path === `${daily}/diary`)).toBe(false);
    await userEvent.click(november);
    expect(await screen.findByRole("heading", { name: /^30 Nov/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /^2 Nov/ })).toBeTruthy();
    expect(sent.filter((s) => s.path === `${daily}/diary`)).toHaveLength(1);
    await userEvent.click(november);
    expect(november.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("the Trash", () => {
  it("lists what was deleted, and Restore brings a session back and says so", async () => {
    const sent = serve(new FakeLog());
    await page();
    const link = screen.getByRole("button", { name: "Recently deleted (1)" });
    expect(link.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(link);
    const panel = screen.getByRole("region", { name: "Recently deleted" });
    expect(
      within(panel).getByText(
        "Deleted sessions stay here for 30 days, then they’re gone for good.",
      ),
    ).toBeTruthy();
    await userEvent.click(
      within(panel).getByRole("button", {
        name: "Restore The Lantern Keeper’s Wager, p. 1–5 · deleted 18 Dec",
      }),
    );
    expect(await screen.findByText("Session restored")).toBeTruthy();
    const post = sent.find((s) => s.method === "POST");
    expect(post?.path).toBe("/api/v1/reading-sessions/s-trash/restore");
    expect(post?.body?.baseVersion).toBe(3);
    // The Trash is empty now, so its link goes; the numbers include the session again.
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /Recently deleted/ })).toBeNull();
    });
    expect(await within(strip()).findByText("99")).toBeTruthy();
  });

  it("shows the server's warning when the restored pages now count twice", async () => {
    serve(new FakeLog(), (s) =>
      s.method === "POST"
        ? {
            status: 200,
            body: {
              id: "s-trash",
              version: 4,
              message: "Session restored. Pages 1–5 of The Lantern Keeper’s Wager now count twice.",
              overlaps: true,
            },
          }
        : undefined,
    );
    await page();
    await userEvent.click(screen.getByRole("button", { name: "Recently deleted (1)" }));
    await userEvent.click(screen.getByRole("button", { name: /^Restore The Lantern/ }));
    expect(
      await screen.findByText(
        "Session restored. Pages 1–5 of The Lantern Keeper’s Wager now count twice.",
      ),
    ).toBeTruthy();
  });
});

/** The device can't send what waits (the outbox would otherwise send it as the page opens). */
const keepWaiting: Handler = (s) =>
  s.method === "POST" && s.path === "/api/v1/reading-sessions" ? "offline" : undefined;

describe("On this device", () => {
  const entry = (opId: string, status: "waiting" | "refused"): Entry => ({
    opId,
    body: "{}",
    shown: { work: "work-v5", title: "Volume 5", from: "121", to: "128", date: "2026-12-19" },
    createdAt: "2026-12-19T10:00:00.000Z",
    status,
    problem:
      status === "refused"
        ? {
            status: 422,
            fields: [{ field: "to", message: "Pages to can’t be past the last page (156)." }],
          }
        : undefined,
  });

  it("lists what waits and what was refused, with Discard and Fix it for the refused one", async () => {
    const store = await openStore();
    await store.put(entry("0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c01", "refused"));
    await store.put(entry("0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c02", "waiting"));
    serve(new FakeLog(), keepWaiting);
    const router = await page();
    const device = await screen.findByRole("region", { name: "On this device" });
    expect(within(device).getByText("Not in your numbers yet.")).toBeTruthy();
    expect(within(device).getByText("Waiting to send")).toBeTruthy();
    expect(within(device).getByText("Couldn’t send")).toBeTruthy();
    expect(within(device).getAllByText("Pages 121–128")).toHaveLength(2);
    expect(within(device).getByText("Pages to can’t be past the last page (156).")).toBeTruthy();
    await userEvent.click(within(device).getByRole("button", { name: "Fix it" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/log");
    });
    expect(router.state.location.search).toMatchObject({
      fix: "0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c01",
    });
  });

  it("asks before discarding, and the row goes", async () => {
    await (await openStore()).put(entry("0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c01", "refused"));
    await (await openStore()).put(entry("0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c02", "waiting"));
    serve(new FakeLog(), keepWaiting);
    await page();
    const device = await screen.findByRole("region", { name: "On this device" });
    await userEvent.click(within(device).getByRole("button", { name: "Discard" }));
    expect(within(device).getByText("This session won’t be saved. Discard it?")).toBeTruthy();
    await userEvent.click(within(device).getByRole("button", { name: "Cancel" }));
    await userEvent.click(within(device).getByRole("button", { name: "Discard" }));
    await userEvent.click(within(device).getByRole("button", { name: "Yes, discard it" }));
    await waitFor(() => {
      expect(within(device).queryByText("Couldn’t send")).toBeNull();
    });
    expect(within(device).getByText("Waiting to send")).toBeTruthy();
  });

  it("is not there when nothing waits", async () => {
    serve(new FakeLog());
    await page();
    expect(screen.queryByRole("region", { name: "On this device" })).toBeNull();
  });
});

describe("the other states", () => {
  it("offline: the kept copy with its time, and Edit, Delete and Restore unavailable with why", async () => {
    serve(new FakeLog());
    await page();
    cleanup();
    serve(new FakeLog(), () => "offline");
    await page();
    expect(await screen.findByText(/^As of \d+ \w+ \d{4}, \d\d:\d\d$/)).toBeTruthy();
    expect(screen.getByText(/You’re offline/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /Volume 5.*p\. 107–120/ }));
    const dialog = await screen.findByRole("dialog", { name: "Volume 5" });
    const edit = within(dialog).getByRole("button", { name: "Edit session" });
    const remove = within(dialog).getByRole("button", { name: "Delete session" });
    expect(edit.getAttribute("aria-disabled")).toBe("true");
    expect(remove.getAttribute("aria-disabled")).toBe("true");
    await userEvent.click(remove);
    expect(screen.queryByText("Session deleted")).toBeNull();
    expect(
      within(dialog).getByText("You can edit and delete sessions when you’re back online."),
    ).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Recently deleted (1)" }));
    const restore = screen.getAllByRole("button", { name: /^Restore / });
    expect(restore.every((b) => b.getAttribute("aria-disabled") === "true")).toBe(true);
    expect(screen.getByText("You can restore sessions when you’re back online.")).toBeTruthy();
  });

  it("offline: a month that was never opened says its days aren't on this device", async () => {
    serve(new FakeLog());
    await page();
    cleanup();
    serve(new FakeLog(), () => "offline");
    await page();
    await userEvent.click(screen.getByRole("button", { name: /November 2026/ }));
    expect(await screen.findByText(/These days aren’t on this device\./)).toBeTruthy();
  });

  it("loading: blocks shaped like the page, and Loading… said once", async () => {
    serve(new FakeLog(), (s) => (s.path === daily ? "never" : undefined));
    media([]);
    open("/daily-log");
    await screen.findByRole("heading", { name: "Daily Log", level: 1 });
    await waitFor(() => {
      expect(screen.getAllByText("Loading…")).toHaveLength(1);
    });
    expect(screen.queryByRole("list", { name: "Your reading in numbers" })).toBeNull();
  });

  it("day 1: the strip and an empty calendar, no header button and no Trash", async () => {
    serve(new FakeLog({ today: "2026-07-01", sessions: [], months: ["2026-07"] }));
    await page();
    expect(screen.getAllByText("No reading days yet").length).toBeGreaterThan(0);
    expect(within(strip()).getByText("1 rest day")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "No sessions yet", level: 3 })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Log reading" })).toBeNull();
    expect(screen.getByRole("button", { name: "Log reading" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Recently deleted/ })).toBeNull();
    expect(screen.getByRole("img", { name: "2 Jul 2026: still to come" })).toBeTruthy();
    expect(cell("1 Jul 2026, today: no pages yet").tabIndex).toBe(0);
  });

  it("failed to load: the error, its ID and Try again", async () => {
    serve(new FakeLog(), (s, count) =>
      s.path === daily && count === 1 ? problem(500, "E-7K2QXM") : undefined,
    );
    media([]);
    open("/daily-log");
    expect(await screen.findByText("Couldn’t load the Daily Log")).toBeTruthy();
    expect(screen.getByText("Error ID: E-7K2QXM")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Log reading" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("8 reading days out of 172")).toBeTruthy();
  });

  it("today logged: the strip and the cell count it", async () => {
    const log = new FakeLog();
    log.sessions.push({
      id: "s-today",
      version: 1,
      date: "2026-12-19",
      title: "Volume 5",
      kind: "Volume",
      from: 121,
      to: 128,
    });
    serve(log);
    await page();
    expect(screen.getByText("9 reading days out of 172")).toBeTruthy();
    expect(within(strip()).getByText("Today is counted")).toBeTruthy();
    expect(cell("19 Dec 2026, today: 8 pages")).toBeTruthy();
  });
});

describe("on a phone", () => {
  it("opens a day and a session as sheets with their own Close", async () => {
    serve(new FakeLog());
    media([phoneQuery]);
    open("/daily-log");
    await screen.findByRole("list", { name: "Your reading in numbers" });
    await userEvent.click(cell("17 Dec 2026: 22 pages"));
    expect(await screen.findByRole("button", { name: "Close the day" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Close the day" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await userEvent.click(screen.getByRole("button", { name: /Volume 5.*p\. 107–120/ }));
    expect(await screen.findByRole("button", { name: "Close the session" })).toBeTruthy();
  });

  it("puts the newest month first", async () => {
    serve(new FakeLog());
    media([phoneQuery]);
    open("/daily-log");
    await screen.findByRole("list", { name: "Your reading in numbers" });
    const names = [...document.querySelectorAll(".dl-month-name")].map((n) => n.textContent);
    expect(names).toEqual(["December", "November"]);
  });

  it("keeps the bottom bar in the installed app, with no top bar", async () => {
    serve(new FakeLog());
    media([phoneQuery]);
    localStorage.setItem("rezero.installed-preview", "1");
    open("/daily-log");
    await screen.findByRole("list", { name: "Your reading in numbers" });
    const bar = await screen.findByRole("navigation", { name: "Sections" });
    expect(within(bar).getByRole("button", { name: /^Reading\s*current section$/ })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
    expect(document.querySelector(".dl-page.lg-installed")).not.toBeNull();
  });
});
