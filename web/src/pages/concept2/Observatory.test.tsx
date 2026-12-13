import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";

// The first page load brings in the Motion module's chunk, which can take over
// a second while the other test files run: wait up to five.
configure({ asyncUtilTimeout: 5000 });

// jsdom has no scrolling; the router asks for it when a page opens.
beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
});
afterEach(cleanup);

const signedIn = {
  status: 200,
  body: { name: "someone", devices: [] },
};
const signedOut = { status: 401, body: { type: "urn:x", title: "Sign in first.", status: 401 } };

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

const starLinks = () => screen.getAllByRole("link", { name: /^Volume \d, finished in/ });

describe("design concept 2: the observatory", () => {
  it("shows Home's parts under the sky, under one level-1 heading", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    open("/concept/2");
    expect(await screen.findByRole("heading", { level: 1, name: "Day 165" })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText("Good afternoon, Bobi")).toBeTruthy();
    expect(screen.getByText("of your journey · Saturday, 12 Dec 2026")).toBeTruthy();
    // What's being read (the orbit is its progress bar), what's next, when
    // the queue finishes.
    expect(screen.getByRole("heading", { name: "The Lantern Road" })).toBeTruthy();
    expect(screen.getByText("40 / 180 pages")).toBeTruthy();
    const orbit = screen.getByRole("progressbar", { name: "Pages read" });
    expect(orbit.getAttribute("aria-valuenow")).toBe("40");
    expect(orbit.getAttribute("aria-valuemax")).toBe("180");
    expect(screen.getByText("Chapter 3 of 6 · 12 pages to its end")).toBeTruthy();
    expect(screen.getByText("Volume 5")).toBeTruthy();
    expect(screen.getByText("21 Dec 2026")).toBeTruthy();
    // The week says each day in words for a screen reader.
    expect(screen.getByText("Saturday, today: 9 pages")).toBeTruthy();
    expect(screen.getByText("Sunday: not yet")).toBeTruthy();
    expect(screen.getByText("Tuesday: no pages")).toBeTruthy();
    expect(screen.getByText("9 pages today")).toBeTruthy();
  });

  it("draws the journey as a constellation: volumes, you, and the one ahead", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    open("/concept/2");
    await screen.findByRole("heading", { level: 1, name: "Day 165" });
    const sky = within(screen.getByRole("region", { name: "Your sky" }));
    expect(sky.getAllByRole("link", { name: /^Volume \d, finished in/ })).toHaveLength(4);
    expect(sky.getByRole("link", { name: "Volume 2, finished in 12 days" })).toBeTruthy();
    expect(sky.getByText("You are here")).toBeTruthy();
    expect(sky.getByText("The Lantern Road")).toBeTruthy();
    expect(sky.getByText("Vol. 5")).toBeTruthy();
    expect(sky.getByText("still ahead")).toBeTruthy();
    expect(screen.getByText("4 volumes finished ·", { exact: false })).toBeTruthy();
  });

  it("switches sample from the page and keeps it in the address", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    const router = open("/concept/2");
    await screen.findByRole("heading", { level: 1, name: "Day 165" });

    fireEvent.click(screen.getByRole("radio", { name: "Well along" }));
    expect(await screen.findByRole("heading", { name: "The Glass Orchard" })).toBeTruthy();
    expect(starLinks()).toHaveLength(5);
    expect(
      within(screen.getByRole("region", { name: "Your sky" })).getByText("Vol. 6"),
    ).toBeTruthy();
    expect(
      screen.getByRole("progressbar", { name: "Pages read" }).getAttribute("aria-valuenow"),
    ).toBe("126");
    expect(router.state.location.search).toEqual({ sample: "well" });

    fireEvent.click(screen.getByRole("radio", { name: "Fresh start" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Day 1" })).toBeTruthy();
    expect(screen.queryAllByRole("link", { name: /^Volume \d, finished in/ })).toHaveLength(0);
    expect(screen.getByText("The very start")).toBeTruthy();
    expect(screen.getByText("Nothing started yet. The first page is waiting.")).toBeTruthy();
    expect(screen.getByText("No pages logged yet")).toBeTruthy();
    expect(router.state.location.search).toEqual({ sample: "fresh" });

    fireEvent.click(screen.getByRole("radio", { name: "Quiet spell" }));
    expect(await screen.findByText("No pages since 3 Dec, 9 days ago")).toBeTruthy();
  });

  it("opens a volume's star and returns to the sky", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    open("/concept/2");
    fireEvent.click(await screen.findByRole("link", { name: /^Volume 3, finished in/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "Volume 3" })).toBeTruthy();
    expect(screen.getByText("10 days")).toBeTruthy();
    expect(screen.getByText("231 pages")).toBeTruthy();
    const others = within(screen.getByRole("navigation", { name: "The stars either side" }));
    expect(others.getByRole("link", { name: "← Volume 2" })).toBeTruthy();
    expect(others.getByRole("link", { name: "Volume 4 →" })).toBeTruthy();

    fireEvent.click(screen.getByRole("link", { name: "← Back to the sky" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Day 165" })).toBeTruthy();
  });

  it("says so for a volume the sample doesn't have", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    open("/concept/2/volume/6");
    expect(await screen.findByRole("heading", { level: 1, name: "Not in this sky" })).toBeTruthy();
  });

  it("is locked: signed out, it goes to sign-in", async () => {
    fakeServer({ "GET /api/v1/session": signedOut });
    const router = open("/concept/2");
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/sign-in");
  });
});
