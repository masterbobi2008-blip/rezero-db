import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JourneyView } from "../../api/client";
import { dropAllViews } from "../../api/kept";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import { breakJourney, firstDay, longJourney, readingJourney, sampleJourney } from "./fixture";
import { forgetVisit } from "./visit";

// Journey on a made-up stand-in for the server (phase 49), as Bobi's picks describe it: the top,
// a line per arc, what is open under it with its address, the table, and the states.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

type Replies = Parameters<typeof fakeServer>[0];

const serve = (view: JourneyView, more: Replies = {}) =>
  fakeServer({
    "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
    "GET /api/v1/views/journey": { status: 200, body: view },
    ...more,
  });

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  serve(sampleJourney);
});
afterEach(async () => {
  cleanup();
  forgetVisit();
  localStorage.clear();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  await dropAllViews();
});

function open(address = "/journey") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    context: { queryClient: client },
    history: createMemoryHistory({ initialEntries: [address] }),
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, user: userEvent.setup() };
}

/** A phone or a tablet: these media queries match, no other. */
const media = (...matching: string[]) => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matching.includes(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
};
const onPhone = () => {
  media("(max-width: 700px)", "(max-width: 1000px)");
};

const heading = (name: string, level = 2) => screen.findByRole("heading", { level, name });

describe("the top and the picture", () => {
  it("says the day of the journey, and draws a line per arc, his own marked", async () => {
    open();
    expect(await heading("Day 21 of your journey", 1)).toBeTruthy();
    expect(document.title).toBe("Journey · Re:Zero DB");
    expect(screen.getByText("21 Jul 2026, started on 1 Jul 2026")).toBeTruthy();
    const arcs = within(screen.getByRole("list", { name: "Your arcs" }));
    const names = arcs.getAllByRole("button").map((b) => b.getAttribute("aria-label"));
    expect(names).toEqual([
      "Arc 1, 6 days",
      "Volume 1, 3 reading days",
      "Side stories after Volume 1, 1 reading days",
      "Arc 2, 15 days so far",
      "Volume 2, 5 reading days",
      "Side stories after Volume 2, 2 reading days",
      "Volume 3, 3 reading days",
      "Side stories after Volume 3, 4 reading days",
    ]);
    expect(arcs.getByRole("button", { current: true }).textContent).toBe("Arc 2");
    expect(document.querySelectorAll(".jn-spine")).toHaveLength(3);
    expect(document.querySelectorAll(".jn-booklet")).toHaveLength(3);
  });

  it("draws a volume's days tall, side stories' half as tall, both together, and the rest flat", async () => {
    open();
    await heading("Day 21 of your journey", 1);
    const line = document.querySelectorAll(".jn-line")[1];
    const days = (name: string) => line?.querySelectorAll(name).length;
    expect([days(".jn-tall"), days(".jn-half"), days(".jn-flat")]).toEqual([7, 4, 5]);
    expect(days(".jn-light")).toBe(3);
  });

  it("ends with the next book, and with today's ring only while nothing is logged", async () => {
    open();
    await heading("Day 21 of your journey", 1);
    expect(screen.getByText(/Volume 4/).textContent).toBe("Volume 4is next");
    expect(document.querySelector(".jn-ring")).toBeNull();
    cleanup();
    serve(breakJourney);
    open();
    await heading("Day 30 of your journey", 1);
    expect(document.querySelector(".jn-ring")).not.toBeNull();
    expect(document.querySelector(".jn-break")?.textContent).toBe("9 days so far9");
  });

  it("shows how long an arc has run while its volume is being read, instead of a next book", async () => {
    serve(readingJourney);
    open();
    await heading("Day 21 of your journey", 1);
    expect(document.querySelector(".jn-next")).toBeNull();
    expect(screen.getByText("2 days so far")).toBeTruthy();
    expect(document.querySelectorAll(".ss-reading")).toHaveLength(1);
  });

  it("draws every line lower from five arcs on", async () => {
    serve(longJourney);
    open();
    await heading("Day 600 of your journey", 1);
    expect(document.querySelector(".jn-low")).not.toBeNull();
  });
});

describe("what is open", () => {
  it("is his own arc on arrival, with how its days were spent", async () => {
    open();
    const part = (await heading("Arc 2")).closest("section");
    expect(part?.textContent).toContain("7 Jul – 21 Jul 2026, so far");
    expect(part?.textContent).toContain("15 days, 200 pages");
    const words = within(part as HTMLElement).getAllByRole("listitem");
    expect(words.map((w) => w.textContent)).toEqual([
      "6 with a volume",
      "3 with side stories",
      "1 with both",
      "5 not read",
    ]);
  });

  it("goes into the address, so Back returns; the same press and Escape bring his arc back", async () => {
    const { router, user } = open();
    await heading("Arc 2");
    const first = screen.getByRole("button", { name: "Arc 1, 6 days" });
    await user.click(first);
    expect(await heading("Arc 1")).toBeTruthy();
    expect(router.state.location.search).toEqual({ open: "arc-1" });
    expect(screen.getByRole("status").textContent).toBe("Arc 1");
    router.history.back();
    expect(await heading("Arc 2")).toBeTruthy();
    await user.click(first);
    await heading("Arc 1");
    await user.click(first);
    await heading("Arc 2");
    await user.click(first);
    await heading("Arc 1");
    await user.keyboard("{Escape}");
    expect(await heading("Arc 2")).toBeTruthy();
    expect(router.state.location.search).toEqual({});
  });

  it("opens from an address, and an unknown one shows his arc", async () => {
    open("/journey?open=arc-1");
    expect(await heading("Arc 1")).toBeTruthy();
    cleanup();
    open("/journey?open=arc-44");
    expect(await heading("Arc 2")).toBeTruthy();
    cleanup();
    open("/journey?open=<b>");
    expect(await heading("Arc 2")).toBeTruthy();
  });
});

describe("a volume and side stories (phase 50)", () => {
  it("opens a volume by its spine: its numbers, a link, and its days enlarged", async () => {
    const { router, user } = open();
    await heading("Arc 2");
    await user.click(screen.getByRole("button", { name: "Volume 2, 5 reading days" }));
    const part = (await heading("Volume 2")).closest("section") as HTMLElement;
    expect(router.state.location.search).toEqual({ open: "volume-2" });
    const facts = within(part).getAllByRole("definition");
    expect(facts.map((f) => f.textContent)).toEqual(["6", "4", "2", "80", "20.0"]);
    const link = within(part).getByRole("link", { name: "Open Volume 2" });
    expect(link.getAttribute("href")).toBe("/volumes/2");
    const days = within(within(part).getByRole("group", { name: "Days of Volume 2" }));
    expect(days.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "7 Jul: 20 pages",
      "8 Jul: 20 pages, finished Chapter 4 and Epilogue",
      "9 Jul: not read",
      "10 Jul: 20 pages",
      "11 Jul: 20 pages",
    ]);
    expect(document.querySelectorAll(".jn-outline")).toHaveLength(1);
    // A short volume keeps room for twelve days.
    expect(
      part.querySelector<HTMLElement>(".jn-big-days")?.style.getPropertyValue("--jn-columns"),
    ).toBe("12");
  });

  it("walks the enlarged days with the arrow keys, as one stop", async () => {
    const { user } = open("/journey?open=volume-2");
    await heading("Volume 2");
    const day = (name: string) => screen.getByRole("button", { name });
    expect(document.querySelectorAll(".jn-big-day[tabindex='0']")).toHaveLength(1);
    day("7 Jul: 20 pages").focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(document.activeElement).toBe(day("9 Jul: not read"));
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(day("11 Jul: 20 pages"));
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("dialog", { name: "11 Jul 2026" })).toBeTruthy();
  });

  it("opens side stories as a list: the first eight, then all of them", async () => {
    const { user } = open("/journey?open=after-3");
    const part = (await heading("Side stories after Volume 3")).closest("section") as HTMLElement;
    const stories = () => within(part).getAllByRole("link");
    expect(stories()).toHaveLength(8);
    expect(stories()[0]?.textContent).toBe("Sample 018 Jul – 19 Jul2 days read26 pages");
    expect(stories()[0]?.getAttribute("href")).toMatch(/^\/side-content\/0000/);
    // On a wide screen the days are pressed in the picture.
    expect(within(part).queryByRole("group")).toBeNull();
    await user.click(within(part).getByRole("button", { name: "Show all 9 stories" }));
    expect(stories()).toHaveLength(9);
    await waitFor(() => {
      expect(document.activeElement).toBe(stories()[8]);
    });
    expect(stories()[8]?.textContent).toContain("Reading now, since 20 Jul");
  });

  it("with a finger the whole stretch is a button, and side stories show their days too", async () => {
    onPhone();
    const { user } = open();
    await heading("Arc 2");
    expect(screen.queryByRole("slider")).toBeNull();
    await user.click(screen.getByRole("button", { name: /^Side stories after Volume 3/ }));
    const part = (await heading("Side stories after Volume 3")).closest("section") as HTMLElement;
    expect(within(part).getByRole("group", { name: /^Days of Side stories/ })).toBeTruthy();
    expect(document.querySelectorAll(".jn-hit-stretch")).toHaveLength(6);
  });
});

describe("a day's window (phase 50)", () => {
  const slider = () => screen.getByRole("slider", { name: "Days of Arc 2" });

  it("opens from the picture with the keyboard, steps from day to day, and Back closes it", async () => {
    const { router, user } = open();
    await heading("Arc 2");
    expect(slider().getAttribute("aria-valuetext")).toBe("21 Jul, 20 pages");
    slider().focus();
    await user.keyboard("{ArrowUp}");
    expect(slider().getAttribute("aria-valuetext")).toBe("14 Jul, not read");
    await user.keyboard("{Enter}");
    const day = await screen.findByRole("dialog", { name: "14 Jul 2026" });
    expect(day.textContent).toContain("Not read on this day.");
    expect(within(day).queryByRole("link")).toBeNull();
    expect(router.state.location.search).toEqual({ day: 14 });
    expect(document.querySelector(".jn-mark")?.getAttribute("data-mark")).toBe("14");
    await user.click(within(day).getByRole("button", { name: "Day before, 13 Jul" }));
    const before = await screen.findByRole("dialog", { name: "13 Jul 2026" });
    expect(within(before).getByText("p. 1–20, 20 pages, finished Chapter 1")).toBeTruthy();
    expect(
      within(before)
        .getByRole("link", { name: "Show this day in the Daily Log" })
        .getAttribute("href"),
    ).toBe("/daily-log?day=2026-07-13");
    router.history.back();
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(router.state.location.search).toEqual({});
  });

  it("Escape closes the window first, and only then brings his arc back", async () => {
    const { router, user } = open("/journey?open=volume-2");
    await heading("Volume 2");
    await user.click(screen.getByRole("button", { name: "7 Jul: 20 pages" }));
    await screen.findByRole("dialog", { name: "7 Jul 2026" });
    expect(router.state.location.search).toEqual({ open: "volume-2", day: 7 });
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(router.state.location.search).toEqual({ open: "volume-2" });
    expect(document.activeElement?.getAttribute("aria-label")).toBe("7 Jul: 20 pages");
    await user.keyboard("{Escape}");
    expect(await heading("Arc 2")).toBeTruthy();
  });

  it("the same day again, a press outside and Close all close it", async () => {
    const { user } = open("/journey?open=volume-2");
    await heading("Volume 2");
    const closed = () =>
      waitFor(() => {
        expect(screen.queryByRole("dialog")).toBeNull();
      });
    const day = () => screen.getByRole("button", { name: "7 Jul: 20 pages" });
    await user.click(day());
    await screen.findByRole("dialog");
    await user.click(day());
    await closed();
    await user.click(day());
    await screen.findByRole("dialog");
    await user.click(await heading("Day 21 of your journey", 1));
    await closed();
    await user.click(day());
    await user.click(await screen.findByRole("button", { name: "Close the day" }));
    await closed();
  });

  it("opens from an address, has no day before the first, and leaves out a day that isn't there", async () => {
    open("/journey?day=1");
    const day = await screen.findByRole("dialog", { name: "1 Jul 2026" });
    expect(within(day).queryByRole("button", { name: /^Day before/ })).toBeNull();
    expect(within(day).getByRole("button", { name: "Day after, 2 Jul" })).toBeTruthy();
    cleanup();
    open("/journey?day=4000");
    await heading("Arc 2");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is a sheet with a finger", async () => {
    onPhone();
    const { user } = open("/journey?open=volume-2");
    await heading("Volume 2");
    await user.click(screen.getByRole("button", { name: "7 Jul: 20 pages" }));
    const sheet = await screen.findByRole("dialog", { name: "7 Jul 2026" });
    expect(sheet.closest(".lg-sheet")).not.toBeNull();
    await user.click(within(sheet).getByRole("button", { name: "Day after, 8 Jul" }));
    expect(await screen.findByRole("dialog", { name: "8 Jul 2026" })).toBeTruthy();
  });
});

describe("Day numbers (phase 50)", () => {
  it("are folded, in one numbering or the other, and the choice holds for what opens next", async () => {
    const { user } = open();
    await heading("Arc 2");
    const fold = screen.getByRole("button", { name: "Day numbers" });
    expect(fold.getAttribute("aria-expanded")).toBe("false");
    await user.click(fold);
    const lists = () => screen.getAllByRole("definition").map((d) => d.textContent);
    expect(lists()).toEqual(["7–8, 11–12", "9–10"]);
    expect(screen.getByRole("button", { name: "Whole journey", pressed: true })).toBeTruthy();
    const own = screen
      .getAllByRole("button", { name: "Arc 2" })
      .find((b) => b.hasAttribute("aria-pressed"));
    await user.click(own as HTMLElement);
    expect(lists()).toEqual(["1–2, 5–6", "3–4"]);
    cleanup();
    open("/journey?open=after-3");
    await heading("Side stories after Volume 3");
    await user.click(screen.getByRole("button", { name: "Day numbers" }));
    expect(lists()).toEqual(["1–2, 5–6", "3–4"]);
  });
});

describe("Everything in numbers", () => {
  it("is folded, and holds the picture as a table whose arcs open", async () => {
    const { user } = open();
    const fold = await screen.findByRole("button", { name: "Everything in numbers" });
    expect(fold.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("table")).toBeNull();
    await user.click(fold);
    const table = within(screen.getByRole("table", { name: /^Every volume and every stretch/ }));
    expect(table.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "What",
      "Dates",
      "Days",
      "Read",
      "Not read",
      "Pages",
      "Pages a day",
    ]);
    const rows = table.getAllByRole("rowheader").map((h) => h.firstChild?.textContent);
    expect(rows).toEqual([
      "Volume 1",
      "Side stories",
      "Arc 1",
      "Volume 2",
      "Side stories",
      "Volume 3",
      "Side stories",
      "Arc 2",
    ]);
    await user.click(table.getByRole("button", { name: "Arc 1" }));
    expect(await heading("Arc 1")).toBeTruthy();
    await user.click(table.getByRole("button", { name: "Volume 3" }));
    expect(await heading("Volume 3")).toBeTruthy();
  });
});

describe("the other states", () => {
  it("day 1: the ring, Volume 1 and a way to log, with no key and no table", async () => {
    serve(firstDay);
    const { router, user } = open();
    expect(await heading("Nothing read yet")).toBeTruthy();
    expect(screen.getAllByText("It starts today, 1 Jul 2026").length).toBeGreaterThan(0);
    expect(document.querySelector(".jn-ring")).not.toBeNull();
    expect(screen.queryByRole("list", { name: "What the marks mean" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Everything in numbers" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Log reading" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/log");
    });
  });

  it("says when the journey couldn't be loaded, and tries again", async () => {
    serve(sampleJourney, {
      "GET /api/v1/views/journey": {
        status: 500,
        body: { type: "about:blank", title: "Broken", status: 500, errorId: "E-MADEUP" },
      },
    });
    const { user } = open();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load your journey");
    expect(alert.textContent).toContain("Error ID: E-MADEUP");
    serve(sampleJourney);
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await heading("Day 21 of your journey", 1)).toBeTruthy();
  });

  it("offline, shows the copy kept on this device, with when it was made", async () => {
    open();
    await heading("Day 21 of your journey", 1);
    cleanup();
    vi.stubGlobal("fetch", (url: Request) =>
      url.url.includes("/session")
        ? Promise.resolve(Response.json({ name: "Reader", devices: [] }))
        : Promise.reject(new TypeError("Failed to fetch")),
    );
    open();
    expect(await heading("Day 21 of your journey", 1)).toBeTruthy();
    expect(screen.getByText(/This is the copy saved on this device/)).toBeTruthy();
    expect(screen.getByText(/^As of /)).toBeTruthy();
  });
});
