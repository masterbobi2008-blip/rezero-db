import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NamesView } from "../../api/client";
import { dropAllViews } from "../../api/kept";
import { snackbar } from "../../components/Snackbar";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import { openingTimes } from "../names/find";
import { placesDayOne, placesView } from "../names/fixture";
import { forgetVisit } from "../names/visit";
import { placeWords } from "./words";

// Locations on a made-up stand-in for the server (phase 56): what differs from Characters. The rest
// is the same page and is tested there.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

const base = {
  "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
};
const serve = (view: NamesView, more: Parameters<typeof fakeServer>[0] = {}) =>
  fakeServer({ ...base, "GET /api/v1/views/locations": { status: 200, body: view }, ...more });

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
  serve(placesView());
});
afterEach(async () => {
  cleanup();
  snackbar.clear();
  forgetVisit();
  localStorage.clear();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  await dropAllViews();
});

function open(address = "/locations") {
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
  return {
    user: userEvent.setup(),
    address: () => decodeURIComponent(router.state.location.href),
  };
}

const title = () => screen.findByRole("heading", { level: 1, name: "19 places seen so far" });
const plate = (name: string | RegExp) => screen.getByRole("button", { name });
const names = (selector: string) =>
  [...document.querySelectorAll(selector)].map((b) => b.textContent);
const sorted = async (user: ReturnType<typeof open>["user"], by: string) => {
  await user.click(screen.getByRole("button", { name: /^Sorted by/ }));
  await user.click(await screen.findByRole("menuitemradio", { name: by }));
};

describe("the plates", () => {
  it("has one wide plate with its best story still to read, and medium ones for the rest", async () => {
    open();
    await title();
    expect(document.title).toBe("Locations · Re:Zero DB");
    const rows = [...document.querySelectorAll(".nm-grid")].map((row) => row.children.length);
    expect(rows).toEqual([1, 16, 2]);
    const wide = plate(
      /^Harbour Town, 41 stories, \d+ still to read, average \d\.\d, Best still to read, 10\.00, The Lantern Keeper’s Long Night, the average in band [\d–.]+, the best in band 9–10$/,
    );
    expect(wide.className).toContain("nm-wide");
    expect(document.querySelectorAll(".nm-wide")).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "In no side story",
    ]);
    // A pin on every plate, and no number on the ones in no story.
    expect(document.querySelectorAll(".nm-plate .nm-pin")).toHaveLength(19);
    expect(plate("The Salt Flats, no side story").querySelector(".nm-small-value")).toBeNull();
  });

  it("leaves the best one out where nothing is left to read there", async () => {
    const view = placesView();
    serve({
      ...view,
      names: view.names.map((c) => ({ ...c, nextBest: undefined, left: "nothing left" })),
    });
    open();
    await title();
    expect(document.querySelector(".nm-wide-best")).toBeNull();
    expect(plate(/^Harbour Town, 41 stories, nothing left/)).toBeTruthy();
  });

  it("has no wide plate on the first day", async () => {
    serve(placesView(placesDayOne));
    open();
    await screen.findByRole("heading", { level: 1, name: "2 places seen so far" });
    expect(document.querySelector(".nm-wide")).toBeNull();
    expect(document.querySelectorAll(".nm-lead")).toHaveLength(1);
  });

  it("says so where no place is seen yet", async () => {
    serve(placesView([]));
    open();
    expect(await screen.findByRole("heading", { name: "Nowhere yet" })).toBeTruthy();
  });

  it("skips The by name, and adds the volume by first seen", async () => {
    const { user, address } = open();
    await title();
    await sorted(user, "Name");
    await waitFor(() => {
      expect(address()).toBe("/locations?sort=name");
    });
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Everywhere else",
      "In no side story",
    ]);
    expect(names(".nm-lead b").slice(0, 4)).toEqual([
      "Harbour Town",
      "The Archive",
      "Bellmaker’s Square",
      "The Boat Sheds",
    ]);
    await sorted(user, "First seen");
    await screen.findByText("in the order you saw them");
    expect(plate(/^The Ferry Landing, 6 stories, Volume 1, /)).toBeTruthy();
    expect(plate(/^The Dry Fountain, 1 story, Side stories, /)).toBeTruthy();
    // The wide one stays as it was.
    expect(document.querySelector(".nm-wide .nm-plate-count")?.textContent).toBe("41 stories");
  });

  it("finds a place by its other name, all as small plates", async () => {
    open("/locations?q=old");
    expect(await screen.findByRole("heading", { level: 2, name: "2 places" })).toBeTruthy();
    expect(names(".nm-small-name")).toEqual([
      "The Archive also the Old Archive",
      "The Old Lighthouse ",
    ]);
  });
});

describe("the opened place", () => {
  it("says where each story belongs, and nothing about roles", async () => {
    open("/locations?open=harbour-town&stories=all");
    const region = await screen.findByRole("region", { name: "Harbour Town" });
    expect(region.textContent).toContain("First seen in Volume 1");
    expect(region.textContent).not.toMatch(/Main|Supporting/);
    const [first] = within(region).getAllByRole("listitem");
    expect(first?.textContent).toContain("After Volume 1");
    expect(first?.textContent).toContain("Reading now");
    expect(
      within(region).getByRole("link", { name: "See them on Side content" }).getAttribute("href"),
    ).toBe("/side-content?place=harbour-town");
  });

  it("remembers its own last one, apart from the characters'", async () => {
    localStorage.setItem("rezero.character.last", "heron-pond");
    open();
    await title();
    expect(document.querySelector(".nm-panel")).toBeNull();
    cleanup();
    localStorage.setItem("rezero.location.last", "heron-pond");
    open();
    await screen.findByRole("region", { name: "Heron Pond" });
  });
});

describe("tidying up", () => {
  it("adds a place", async () => {
    const sent = serve(placesView(), {
      "POST /api/v1/names": {
        status: 200,
        body: { id: "the-reed-bank", stamp: "new", message: "The Reed Bank added" },
      },
    });
    const { user } = open();
    await title();
    await user.click(plate("Tidy up"));
    await user.click(await screen.findByRole("menuitem", { name: "Add place" }));
    const dialog = await screen.findByRole("dialog", { name: "Add a place" });
    await user.type(within(dialog).getByRole("textbox", { name: "Name" }), "The Reed Bank");
    expect(within(dialog).getByText("First seen in")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Add place" }));
    await screen.findByText("The Reed Bank added");
    expect(sent.find((s) => s.method === "POST")?.body).toMatchObject({
      kind: "location",
      name: "The Reed Bank",
      first: "6",
    });
  });

  it("asks which place it really is", async () => {
    const { user } = open("/locations?open=heron-pond");
    await screen.findByRole("region", { name: "Heron Pond" });
    await user.click(plate("Tidy up Heron Pond"));
    await user.click(await screen.findByRole("menuitem", { name: "Merge with another place" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Merge Heron Pond with another place",
    });
    expect(
      within(dialog).getByRole("searchbox", { name: "Which place is it really?" }),
    ).toBeTruthy();
  });
});

describe("the states and the opening", () => {
  it("says what went wrong", async () => {
    fakeServer({
      ...base,
      "GET /api/v1/views/locations": {
        status: 400,
        body: { type: "about:blank", title: "x", status: 400, errorId: "E-8C3VKN" },
      },
    });
    open();
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load your places");
    expect(screen.getByText("Error ID: E-8C3VKN")).toBeTruthy();
  });

  it("opens faster than Characters: every plate has started after a second and a bit", () => {
    const view = placesView();
    const times = openingTimes(view.names, view.steps, placeWords.opening);
    expect(times.size).toBe(19);
    expect(Math.max(...times.values())).toBeLessThan(1150);
  });
});
