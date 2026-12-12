import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import { samples, sampleKeys, sampleFrom } from "./sample";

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

describe("design concept 1: the sample data", () => {
  it("is shaped like Home's view and uses no volume above 6", () => {
    for (const key of sampleKeys) {
      const view = samples[key];
      const numbers = [
        view.readingPosition,
        view.shelf.nextVolume ?? 0,
        view.current?.volume ?? 0,
        view.current?.placement ?? 0,
        view.upNext?.volume ?? 0,
        ...view.shelf.volumes.map((v) => v.number),
      ];
      expect(Math.max(...numbers)).toBeLessThanOrEqual(6);
      expect(view.week.days).toHaveLength(7);
    }
  });

  it("falls back to the first sample for an address it doesn't know", () => {
    expect(sampleFrom("nonsense")).toBe("mid");
    expect(sampleFrom(undefined)).toBe("mid");
    expect(sampleFrom("fresh")).toBe("fresh");
  });
});

describe("design concept 1: the pages", () => {
  it("shows Home's parts with the sample, under one level-1 heading", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    open("/concept/1");
    expect(await screen.findByRole("heading", { level: 1, name: "Day 165" })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText("Good afternoon, Bobi")).toBeTruthy();
    expect(screen.getByText("of your journey · Saturday, 12 Dec 2026")).toBeTruthy();
    // What's being read, what's next, when the queue finishes.
    expect(screen.getByRole("heading", { name: "The Lantern Road" })).toBeTruthy();
    expect(screen.getByText("40 / 180 pages")).toBeTruthy();
    expect(
      screen.getByRole("progressbar", { name: "Pages read" }).getAttribute("aria-valuenow"),
    ).toBe("40");
    expect(screen.getByText("Chapter 3 of 6 · 12 pages to its end")).toBeTruthy();
    expect(screen.getByText("Volume 5")).toBeTruthy();
    expect(screen.getByText("21 Dec 2026")).toBeTruthy();
    // The trail: four finished volumes you can open.
    expect(screen.getAllByRole("link", { name: /^Volume \d, finished in/ })).toHaveLength(4);
    expect(screen.getByText("4 volumes finished ·", { exact: false })).toBeTruthy();
    // The week says each day in words for a screen reader.
    expect(screen.getByText("Saturday, today: 9 pages")).toBeTruthy();
    expect(screen.getByText("Sunday: not yet")).toBeTruthy();
    expect(screen.getByText("Tuesday: no pages")).toBeTruthy();
    expect(screen.getByText("9 pages today")).toBeTruthy();
  });

  it("switches sample from the page and keeps it in the address", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    const router = open("/concept/1");
    await screen.findByRole("heading", { level: 1, name: "Day 165" });
    fireEvent.click(screen.getByRole("radio", { name: "Fresh start" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Day 1" })).toBeTruthy();
    expect(screen.getByText("Good morning, Bobi")).toBeTruthy();
    expect(screen.getByText("Nothing started yet. The first page is waiting.")).toBeTruthy();
    expect(screen.getByText("No pages logged yet")).toBeTruthy();
    expect(router.state.location.search).toEqual({ sample: "fresh" });

    fireEvent.click(screen.getByRole("radio", { name: "Quiet spell" }));
    expect(await screen.findByText("No pages since 3 Dec, 9 days ago")).toBeTruthy();
  });

  it("opens a volume's stop and returns to the trail", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    open("/concept/1");
    fireEvent.click(await screen.findByRole("link", { name: /^Volume 3, finished in/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "Volume 3" })).toBeTruthy();
    expect(screen.getByText("10 days")).toBeTruthy();
    expect(screen.getByText("231 pages")).toBeTruthy();
    const others = within(screen.getByRole("navigation", { name: "Other stops" }));
    expect(others.getByRole("link", { name: "← Volume 2" })).toBeTruthy();
    expect(others.getByRole("link", { name: "Volume 4 →" })).toBeTruthy();

    fireEvent.click(screen.getByRole("link", { name: "← Back to the trail" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Day 165" })).toBeTruthy();
  });

  it("says so for a volume the sample doesn't have", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    open("/concept/1/volume/6");
    expect(await screen.findByRole("heading", { level: 1, name: "Not on this map" })).toBeTruthy();
  });

  it("is locked: signed out, it goes to sign-in", async () => {
    fakeServer({ "GET /api/v1/session": signedOut });
    const router = open("/concept/1");
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/sign-in");
  });
});
