import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { snackbar } from "../../components/Snackbar";
import { routeTree } from "../../routeTree.gen";

// The Daily Log with its made-up samples (phase 27), as Bobi's picks describe it: every state
// of the sample strip, the calendar's keyboard and labels, the table view, the day and session
// pop-ups, delete with Undo, the Trash, the folded months and the installed app's layout.
configure({ asyncUtilTimeout: 15_000 });
// Whole pages in jsdom are slow when every test file runs at once.
vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
  vi.stubGlobal("fetch", (request: Request) => {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/api/v1/session")
      return Promise.resolve(
        new Response(JSON.stringify({ name: "someone", devices: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    return Promise.resolve(new Response(null, { status: 404 }));
  });
});
afterEach(() => {
  snackbar.clear();
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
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

async function page(path = "/daily-log") {
  media([]);
  const router = open(path);
  await screen.findByRole("heading", { name: "Daily Log", level: 1 });
  return router;
}

const cell = (name: string) => screen.getByRole("button", { name });
const strip = () => screen.getByRole("list", { name: "Your reading in numbers" });

describe("the page (state 1, normal)", () => {
  it("shows the header, the strip and the streak lights' label", async () => {
    await page();
    expect(screen.getByText("118 reading days out of 172")).toBeTruthy();
    const log = screen.getByRole("link", { name: "Log reading" });
    expect(log.getAttribute("href")).toBe("/log?from=%2Fdaily-log");
    const numbers = within(strip());
    for (const words of [
      "Day 172",
      "Last 7 days: 10.7 pages a day",
      "Longest: 21 days",
      "Today counts once you log",
      "54 rest days",
      "of 172 days counted",
      "2,214",
      "18.8 per reading day",
      "Best day: 65 · 10 Aug 2026",
    ])
      expect(numbers.getByText(words)).toBeTruthy();
    expect(
      numbers.getByRole("img", { name: "Last 14 days: 10 reading days, today not logged yet" }),
    ).toBeTruthy();
  });

  it("keeps the headings in order: the page, its sections, then the days", async () => {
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

  it("marks Reading as the current section", async () => {
    await page();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Reading" }).getAttribute("aria-current")).toBe(
      "page",
    );
  });

  it("says the sample saves nothing, and keeps the state in the address", async () => {
    const router = await page();
    const sample = screen.getByRole("region", { name: "Sample data" });
    expect(within(sample).getByText(/nothing is saved/)).toBeTruthy();
    await userEvent.click(within(sample).getByRole("button", { name: /State/ }));
    await userEvent.click(await screen.findByRole("option", { name: "2. Today logged" }));
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ state: "logged" });
    });
    expect(await within(strip()).findByText("Today is counted")).toBeTruthy();
  });
});

describe("the calendar", () => {
  it("labels every cell, and the days still to come are not buttons", async () => {
    await page();
    expect(cell("17 Dec 2026: 22 pages")).toBeTruthy();
    expect(cell("13 Dec 2026: rest day")).toBeTruthy();
    expect(cell("19 Dec 2026, today: no pages yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /20 Dec 2026/ })).toBeNull();
    expect(screen.getByRole("img", { name: "20 Dec 2026: still to come" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "December" })).toBeTruthy();
  });

  it("is one Tab stop that lands on today, with the arrows and Page keys moving the focus", async () => {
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

  it("shows a day in the diary: the focus goes to its heading", async () => {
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
  });

  it("opens a folded month to show one of its days", async () => {
    await page();
    await userEvent.click(cell("10 Aug 2026: 65 pages"));
    const dialog = await screen.findByRole("dialog", { name: "10 Aug" });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Show this day in the diary" }),
    );
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("dl-day-2026-08-10");
    });
    expect(screen.getByRole("button", { name: /August 2026/ }).getAttribute("aria-expanded")).toBe(
      "true",
    );
  });

  it("has a table view: a caption, Date row headers and the month chips", async () => {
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
  it("shows the rows, the marks and the rest-day lines", async () => {
    await page();
    expect(screen.getByText("2 rest days · 13–14 Dec")).toBeTruthy();
    const row = screen.getByRole("button", { name: /A Quiet Week at the Mill/ });
    expect(row.textContent).toContain("Re-read");
    expect(screen.getByRole("button", { name: /Short essay collection/ }).textContent).toContain(
      "Estimated",
    );
  });

  it("opens a session; Escape gives the focus back to its row", async () => {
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

  it("deletes a session with Undo for 10 s; the numbers and the Trash follow", async () => {
    await page();
    await userEvent.click(
      screen.getByRole("button", { name: /Ashes on the Northern Road.*133–142/ }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Ashes on the Northern Road" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete session" }));
    expect(await screen.findByText("Session deleted")).toBeTruthy();
    expect(within(strip()).getByText("2,204")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /Ashes on the Northern Road.*133–142/ }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "Recently deleted (3)" })).toBeTruthy();
    // The day keeps its other session, and the focus goes to its heading.
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("dl-day-2026-12-17");
    });
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await within(strip()).findByText("2,214")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Recently deleted (2)" })).toBeTruthy();
  });

  it("opens a folded month and shows its other days (state 10)", async () => {
    await page("/daily-log?state=older-month");
    const november = screen.getByRole("button", { name: /November 2026/ });
    expect(november.getAttribute("aria-expanded")).toBe("true");
    expect(november.textContent).toContain("21 reading days · 386 pages");
    expect(screen.queryByRole("heading", { name: /^1 Nov/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Show the other day" }));
    expect(screen.getByRole("heading", { name: /^2 Nov/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Show the other day" })).toBeNull();
    await userEvent.click(november);
    expect(november.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByRole("button", { name: /October 2026/ }).getAttribute("aria-expanded")).toBe(
      "false",
    );
  });
});

describe("the other states", () => {
  it("2. counts today once logged", async () => {
    await page("/daily-log?state=logged");
    expect(screen.getByText("119 reading days out of 172")).toBeTruthy();
    expect(within(strip()).getByText("5")).toBeTruthy();
    expect(cell("19 Dec 2026, today: 8 pages")).toBeTruthy();
    expect(
      within(strip()).getByRole("img", { name: "Last 14 days: 11 reading days, including today" }),
    ).toBeTruthy();
  });

  it("3. lists what waits on this device, with Fix it and Discard for the refused one", async () => {
    await page("/daily-log?state=device");
    const device = screen.getByRole("region", { name: "On this device" });
    expect(within(device).getByText("Not in your numbers yet.")).toBeTruthy();
    expect(within(device).getByText("Waiting to send")).toBeTruthy();
    expect(within(device).getByText("Couldn’t send")).toBeTruthy();
    expect(within(device).getByText("Pages to can’t be past the last page (156).")).toBeTruthy();
    await userEvent.click(within(device).getByRole("button", { name: "Discard" }));
    expect(within(device).getByText("This session won’t be saved. Discard it?")).toBeTruthy();
    await userEvent.click(within(device).getByRole("button", { name: "Cancel" }));
    await userEvent.click(within(device).getByRole("button", { name: "Discard" }));
    await userEvent.click(within(device).getByRole("button", { name: "Yes, discard it" }));
    expect(within(device).queryByText("Couldn’t send")).toBeNull();
    expect(within(device).getByText("Waiting to send")).toBeTruthy();
  });

  it("4. offline: the kept copy's time, and Edit, Delete and Restore unavailable with why", async () => {
    await page("/daily-log?state=offline");
    expect(screen.getByText("As of 19 Dec 2026, 14:05")).toBeTruthy();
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
    await userEvent.click(screen.getByRole("button", { name: "Recently deleted (2)" }));
    const restore = screen.getAllByRole("button", { name: /^Restore / });
    expect(restore.every((b) => b.getAttribute("aria-disabled") === "true")).toBe(true);
    expect(screen.getByText("You can restore sessions when you’re back online.")).toBeTruthy();
  });

  it("5. opens just after a delete, with the Undo snackbar", async () => {
    await page("/daily-log?state=deleted");
    expect(await screen.findByText("Session deleted")).toBeTruthy();
    expect(within(strip()).getByText("2,204")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await within(strip()).findByText("2,214")).toBeTruthy();
  });

  it("6. the Trash, open: Restore brings a session back, and the link goes when it's empty", async () => {
    await page("/daily-log?state=trash");
    const link = screen.getByRole("button", { name: "Recently deleted (2)" });
    expect(link.getAttribute("aria-expanded")).toBe("true");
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
    expect(screen.getByRole("button", { name: "Recently deleted (1)" })).toBeTruthy();
    await userEvent.click(within(panel).getByRole("button", { name: /^Restore Volume 5/ }));
    expect(screen.queryByRole("button", { name: /Recently deleted/ })).toBeNull();
  });

  it("7. loading: blocks shaped like the page, and Loading… said once", async () => {
    await page("/daily-log?state=loading");
    expect(screen.getAllByText("Loading…")).toHaveLength(1);
    expect(screen.queryByRole("list", { name: "Your reading in numbers" })).toBeNull();
  });

  it("8. day 1: the strip and an empty calendar, no header button and no Trash", async () => {
    await page("/daily-log?state=first-day");
    expect(screen.getAllByText("No reading days yet").length).toBeGreaterThan(0);
    expect(within(strip()).getByText("1 rest day")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "No sessions yet", level: 3 })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Log reading" })).toBeNull();
    expect(screen.getByRole("button", { name: "Log reading" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Recently deleted/ })).toBeNull();
    expect(screen.getByRole("img", { name: "2 Jul 2026: still to come" })).toBeTruthy();
    expect(cell("1 Jul 2026, today: no pages yet").tabIndex).toBe(0);
  });

  it("9. failed to load: the error, its ID and Try again", async () => {
    const router = await page("/daily-log?state=failed");
    expect(screen.getByText("Couldn’t load the Daily Log")).toBeTruthy();
    expect(screen.getByText("Error ID: E-7K2QXM")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Log reading" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
    expect(await screen.findByText("118 reading days out of 172")).toBeTruthy();
  });

  it("11. after January: the newest half-year row comes first", async () => {
    await page("/daily-log?state=after-january");
    const names = [...document.querySelectorAll(".dl-month-name")].map((n) => n.textContent);
    expect(names[0]).toBe("January");
    expect(names.slice(1)).toEqual([
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ]);
    expect(screen.getByRole("heading", { name: /^19 Jan/, level: 3 })).toBeTruthy();
  });
});

describe("on a phone", () => {
  it("opens a day and a session as sheets with their own Close", async () => {
    media([phoneQuery]);
    open("/daily-log");
    await screen.findByRole("heading", { name: "Daily Log", level: 1 });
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
    media([phoneQuery]);
    open("/daily-log");
    await screen.findByRole("heading", { name: "Daily Log", level: 1 });
    const names = [...document.querySelectorAll(".dl-month-name")].map((n) => n.textContent);
    expect(names).toEqual(["December", "November", "October", "September", "August", "July"]);
  });

  it("keeps the bottom bar in the installed app, with no top bar", async () => {
    media([phoneQuery]);
    localStorage.setItem("rezero.installed-preview", "1");
    open("/daily-log");
    await screen.findByRole("heading", { name: "Daily Log", level: 1 });
    const bar = screen.getByRole("navigation", { name: "Sections" });
    expect(within(bar).getByRole("link", { name: "Reading" }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
    expect(document.querySelector(".dl-page.lg-installed")).not.toBeNull();
  });
});
