import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, fireEvent, render, screen, within } from "@testing-library/react";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import { sceneFrom, sceneKeys, scenes, sceneName } from "./scenes";

// The first page load brings in the Motion module's chunk and the scene's own,
// which can take over a second while the other test files run: wait up to five.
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

const spineLinks = () => screen.queryAllByRole("link", { name: /^Volume \d, finished in/ });

describe("design concept 3: spirit lights through the year", () => {
  it("shows Home's parts under the scene, under one level-1 heading", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    open("/concept/3");
    expect(await screen.findByRole("heading", { level: 1, name: "Day 165" })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText("of your journey · Saturday, 12 Dec 2026")).toBeTruthy();
    // What's being read (the thread is its progress bar), what's next, when
    // the queue finishes.
    expect(screen.getByRole("heading", { name: "The Lantern Road" })).toBeTruthy();
    expect(screen.getByText("40 / 180 pages")).toBeTruthy();
    const thread = screen.getByRole("progressbar", { name: "Pages read" });
    expect(thread.getAttribute("aria-valuenow")).toBe("40");
    expect(thread.getAttribute("aria-valuemax")).toBe("180");
    expect(screen.getByText("Chapter 3 of 6 · 12 pages to its end")).toBeTruthy();
    expect(screen.getByText("Volume 5")).toBeTruthy();
    expect(screen.getByText("21 Dec 2026")).toBeTruthy();
    // The week says each day in words for a screen reader.
    expect(screen.getByText("Saturday, today: 9 pages")).toBeTruthy();
    expect(screen.getByText("Sunday: not yet")).toBeTruthy();
    expect(screen.getByText("Tuesday: no pages")).toBeTruthy();
    expect(screen.getByText("9 pages today")).toBeTruthy();
  });

  it("shows the summer evening when the address names no scene, and the scene is decoration", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    const { container } = renderAt("/concept/3");
    expect(await screen.findByText("Good evening, Bobi")).toBeTruthy();
    expect(screen.getByText("Summer evening · fireflies at the riverbank")).toBeTruthy();
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: /Scene/ }).value).toBe(
      "summer-evening",
    );
    // The painting is hidden from screen readers.
    const stage = container.querySelector(".sp-stage");
    expect(stage?.getAttribute("aria-hidden")).toBe("true");
  });

  it("chooses the scene from the header, keeps it in the address, and the greeting follows its time", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    const router = open("/concept/3");
    const picker = await screen.findByRole("combobox", { name: /Scene/ });

    fireEvent.change(picker, { target: { value: "spring-morning" } });
    expect(await screen.findByText("Good morning, Bobi")).toBeTruthy();
    expect(screen.getByText("Spring morning · an orchard in blossom")).toBeTruthy();
    expect(router.state.location.search).toEqual({ scene: "spring-morning" });

    fireEvent.change(picker, { target: { value: "winter-night" } });
    expect(await screen.findByText("Up late, Bobi?")).toBeTruthy();
    fireEvent.change(picker, { target: { value: "autumn-day" } });
    expect(await screen.findByText("Good afternoon, Bobi")).toBeTruthy();

    // The default scene leaves the address clean again.
    fireEvent.change(picker, { target: { value: "summer-evening" } });
    expect(await screen.findByText("Good evening, Bobi")).toBeTruthy();
    expect(router.state.location.search).toEqual({});
  });

  it("falls back to the summer evening for a scene it doesn't know", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    const router = open("/concept/3?scene=nonsense");
    expect(await screen.findByText("Summer evening · fireflies at the riverbank")).toBeTruthy();
    expect(router.state.location.search).toEqual({});
    expect(sceneFrom(undefined)).toBe("summer-evening");
  });

  it("lists twelve scenes in the picker, by season", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    open("/concept/3");
    const picker = within(await screen.findByRole("combobox", { name: /Scene/ }));
    expect(picker.getAllByRole("option")).toHaveLength(12);
    expect(picker.getAllByRole("group").map((g) => g.getAttribute("label"))).toEqual([
      "Spring",
      "Summer",
      "Autumn",
      "Winter",
    ]);
  });

  it.each(sceneKeys)("draws the scene %s as one decorative picture", async (key) => {
    const { Scene } = scenes[key];
    const { container } = render(
      <Suspense fallback={null}>
        <Scene />
      </Suspense>,
    );
    await vi.waitFor(() => {
      expect(container.querySelector("svg")).not.toBeNull();
    });
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("viewBox")).toBe("0 0 1600 1000");
    // Every scene has something that moves, and a name for the picker.
    expect(container.querySelector("[class^='sc-'], [class*=' sc-']")).not.toBeNull();
    expect(sceneName(key).length).toBeGreaterThan(5);
  });

  it("shows the shelf: spines for finished volumes, nothing for those not reached", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    open("/concept/3");
    await screen.findByRole("heading", { level: 1, name: "Day 165" });
    expect(spineLinks()).toHaveLength(4);
    expect(screen.getByRole("link", { name: "Volume 2, finished in 12 days" })).toBeTruthy();
    // A side story is being read: a small light, not a volume's spine.
    expect(screen.getByText("The Lantern Road", { selector: "strong" })).toBeTruthy();
    expect(screen.queryByRole("img", { name: /reading now/ })).toBeNull();
    // No spine, no gap, no count for Volume 5 or 6 on the shelf.
    const shelf = within(screen.getByRole("region", { name: "Your shelf" }));
    expect(shelf.getAllByRole("listitem")).toHaveLength(5);
    expect(shelf.queryByText("5")).toBeNull();
    expect(screen.getByText("4 volumes finished ·", { exact: false })).toBeTruthy();
  });

  it("outlines the volume being read in the 'In a volume' sample, and switches samples in the address", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    const router = open("/concept/3?scene=autumn-day");
    await screen.findByRole("heading", { level: 1, name: "Day 165" });

    fireEvent.click(screen.getByRole("radio", { name: "In a volume" }));
    expect(await screen.findByRole("img", { name: "Volume 5, reading now" })).toBeTruthy();
    expect(screen.getByText("Reading now")).toBeTruthy();
    expect(spineLinks()).toHaveLength(4);
    expect(
      screen.getByRole("progressbar", { name: "Pages read" }).getAttribute("aria-valuenow"),
    ).toBe("96");
    expect(router.state.location.search).toEqual({ sample: "volume", scene: "autumn-day" });

    fireEvent.click(screen.getByRole("radio", { name: "Fresh start" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Day 1" })).toBeTruthy();
    expect(spineLinks()).toHaveLength(0);
    expect(screen.getByText("The very start")).toBeTruthy();
    expect(screen.getByText("Nothing started yet. The first page is waiting.")).toBeTruthy();
    expect(screen.getByText("No pages logged yet")).toBeTruthy();
    expect(router.state.location.search).toEqual({ sample: "fresh", scene: "autumn-day" });

    fireEvent.click(screen.getByRole("radio", { name: "Well along" }));
    expect(await screen.findByRole("heading", { name: "The Glass Orchard" })).toBeTruthy();
    expect(spineLinks()).toHaveLength(5);
    fireEvent.click(screen.getByRole("radio", { name: "Quiet spell" }));
    expect(await screen.findByText("No pages since 3 Dec, 9 days ago")).toBeTruthy();
  });

  it("says the Log reading button is a stand-in", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    open("/concept/3");
    fireEvent.click(await screen.findByRole("button", { name: "Log reading" }));
    expect((await screen.findByRole("status")).textContent).toContain("stand-in");
  });

  it("opens a volume's spine and returns to the shelf, keeping the scene", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    const router = open("/concept/3?scene=winter-day");
    fireEvent.click(await screen.findByRole("link", { name: /^Volume 3, finished in/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "Volume 3" })).toBeTruthy();
    expect(screen.getByText("10 days")).toBeTruthy();
    expect(screen.getByText("231 pages")).toBeTruthy();
    expect(router.state.location.search).toEqual({ scene: "winter-day" });
    const others = within(screen.getByRole("navigation", { name: "The spines either side" }));
    expect(others.getByRole("link", { name: "← Volume 2" })).toBeTruthy();
    expect(others.getByRole("link", { name: "Volume 4 →" })).toBeTruthy();

    // The scene picker works here too, and stays on the volume's page.
    fireEvent.change(screen.getByRole("combobox", { name: /Scene/ }), {
      target: { value: "spring-day" },
    });
    await vi.waitFor(() => {
      expect(router.state.location.search).toEqual({ scene: "spring-day" });
    });
    expect(router.state.location.pathname).toBe("/concept/3/volume/3");

    // The page re-renders after the address changes; wait for the link to follow.
    await vi.waitFor(() => {
      const back = screen.getAllByRole("link", { name: "← Back to the shelf" })[0];
      expect(back?.getAttribute("href")).toContain("spring-day");
    });
    const [back] = screen.getAllByRole("link", { name: "← Back to the shelf" });
    if (back === undefined) throw new Error("no Back link");
    fireEvent.click(back);
    expect(await screen.findByRole("heading", { level: 1, name: "Day 165" })).toBeTruthy();
    expect(router.state.location.search).toEqual({ scene: "spring-day" });
  });

  it("says so for a volume the sample doesn't have", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    open("/concept/3/volume/6");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Not on this shelf" }),
    ).toBeTruthy();
  });

  it("is locked: signed out, it goes to sign-in", async () => {
    fakeServer({ "GET /api/v1/session": signedOut });
    const router = open("/concept/3");
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/sign-in");
  });

  it("links to the other two concepts", async () => {
    fakeServer({ "GET /api/v1/session": signedIn });
    open("/concept/3");
    expect((await screen.findByRole("link", { name: "see concept 1" })).getAttribute("href")).toBe(
      "/concept/1",
    );
    expect(screen.getByRole("link", { name: "see concept 2" }).getAttribute("href")).toBe(
      "/concept/2",
    );
  });
});

function renderAt(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}
