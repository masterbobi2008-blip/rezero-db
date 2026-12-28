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
import { readNames } from "../names/address";
import { find, inOrder, openingTimes } from "../names/find";
import { dayOne, everyone, namesView, withMistake } from "../names/fixture";
import { forgetVisit } from "../names/visit";

// Characters on a made-up stand-in for the server (phase 54), as Bobi's picks describe it: the
// plates, the opened one with its switch, the search, the orders, what tidies up, and the states.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

const base = {
  "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
};
const serve = (view: NamesView, more: Parameters<typeof fakeServer>[0] = {}) =>
  fakeServer({ ...base, "GET /api/v1/views/characters": { status: 200, body: view }, ...more });

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  // jsdom has no scrollIntoView.
  Element.prototype.scrollIntoView = () => undefined;
  serve(namesView());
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

function open(address = "/characters") {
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
    back: () => {
      router.history.back();
    },
  };
}

const onPhone = () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: ["(max-width: 700px)", "(max-width: 1000px)"].includes(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
};

const title = () => screen.findByRole("heading", { level: 1, name: "82 characters met so far" });
const plate = (name: string | RegExp) => screen.getByRole("button", { name });
const alder = /^Alder, 48 stories/;
const panel = (name: string) => screen.findByRole("region", { name });
const menu = async (
  user: ReturnType<typeof open>["user"],
  button: string,
  item: string | RegExp,
) => {
  await user.click(screen.getByRole("button", { name: button }));
  await user.click(await screen.findByRole("menuitem", { name: item }));
};

describe("the plates", () => {
  it("has the number, three large and four medium leads, and everyone else in groups", async () => {
    open();
    await title();
    expect(document.title).toBe("Characters · Re:Zero DB");
    const rows = [...document.querySelectorAll(".nm-grid")].map((row) => row.children.length);
    expect(rows).toEqual([3, 4, 45, 21, 9]);
    expect(
      plate(/^Alder, 48 stories, \d+ still to read, average \d\.\d, Score band [\d–.]+$/),
    ).toBeTruthy();
    const heads = screen.getAllByRole("heading", { level: 2 }).map((h) => h.parentElement);
    expect(heads.map((h) => h?.textContent)).toEqual([
      "In several stories45 characters",
      "In one story21 characters",
      "In no side story9 characters",
    ]);
    // Nobody is open, and nobody's plate says how many aren't met.
    expect(plate("Maren, no side story").querySelector(".nm-small-value")).toBeNull();
    expect(document.querySelector("[aria-expanded=true]")).toBeNull();
  });

  it("has one large lead and two columns on the phone", async () => {
    onPhone();
    open();
    await title();
    const rows = [...document.querySelectorAll(".nm-grid")].map((row) => row.children.length);
    expect(rows).toEqual([1, 6, 45, 21, 9]);
  });

  it("has no large plates on the first day", async () => {
    serve(namesView(dayOne));
    open();
    await screen.findByRole("heading", { level: 1, name: "3 characters met so far" });
    expect(document.querySelector(".nm-lead")).toBeNull();
  });

  it("says so where nobody is met yet", async () => {
    serve(namesView([]));
    open();
    expect(await screen.findByRole("heading", { name: "Nobody yet" })).toBeTruthy();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Tidy up" })).toBeTruthy();
  });

  it("keeps the leads on top in another order, and shows what it is sorted by", async () => {
    const { user, address } = open();
    await title();
    await user.click(screen.getByRole("button", { name: "Sorted by: Most stories" }));
    expect((await screen.findAllByRole("menuitemradio")).map((i) => i.textContent)).toEqual([
      "Most stories",
      "Name",
      "First met",
      "Average",
    ]);
    await user.click(screen.getByRole("menuitemradio", { name: "First met" }));
    await waitFor(() => {
      expect(address()).toBe("/characters?sort=met");
    });
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Everyone else");
    expect([...document.querySelectorAll(".nm-lead b")].map((b) => b.textContent)[0]).toBe("Alder");
    const isolde = plate("Isolde, Vol. 5");
    expect(isolde.querySelector(".nm-small-value")?.textContent).toBe("Vol. 5");
  });
});

describe("the opened one", () => {
  it("opens beside the plates as a step, swaps in place, and Back closes", async () => {
    const { user, address, back } = open();
    await title();
    await user.click(plate(alder));
    const region = await panel("Alder");
    expect(address()).toBe("/characters?open=alder");
    expect(document.title).toBe("Characters · Re:Zero DB");
    expect(plate(alder).getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(plate(alder));
    expect(region.textContent).toContain("also Alder Wren");
    expect(region.textContent).toContain("First met in Volume 1");
    const parts = within(within(region).getByRole("group", { name: "Which stories" }));
    expect(parts.getAllByRole("button", { pressed: true }).map((b) => b.textContent)).toEqual([
      expect.stringMatching(/^To read \d+$/),
    ]);
    expect(within(region).getAllByRole("listitem")).toHaveLength(6);

    await user.click(plate(/^Cassia,/));
    await panel("Cassia");
    expect(address()).toBe("/characters?open=cassia");
    back();
    await waitFor(() => {
      expect(address()).toBe("/characters");
      expect(document.querySelector(".nm-panel")).toBeNull();
    });
  });

  it("closes with the X, with Escape and with the same plate, back on the plate", async () => {
    const { user } = open("/characters?open=alder");
    await panel("Alder");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Alder" })).toBeNull();
      expect(document.activeElement).toBe(plate(alder));
    });
    await user.click(plate(alder));
    await panel("Alder");
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Alder" })).toBeNull();
    });
    await user.click(plate(alder));
    await panel("Alder");
    await user.click(plate(alder));
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Alder" })).toBeNull();
    });
  });

  it("switches between to read, read and all, and shows the rest with the focus on it", async () => {
    const { user, address } = open("/characters?open=alder");
    const region = await panel("Alder");
    await user.click(within(region).getByRole("button", { name: "All 48" }));
    await waitFor(() => {
      expect(address()).toBe("/characters?open=alder&stories=all");
    });
    // Everything says its status under "All"; to read, only the one being read does.
    expect(within(region).getAllByRole("listitem")[1]?.textContent).toContain("Completed");
    await user.click(within(region).getByRole("button", { name: "Show all 48" }));
    const links = within(region).getAllByRole("listitem");
    expect(links).toHaveLength(48);
    expect(document.activeElement).toBe(links[6]?.querySelector("a"));
    expect(links.at(-1)?.textContent).toMatch(/Bypassed|Dropped/);
    expect(links[0]?.querySelector("a")?.getAttribute("href")).toMatch(/^\/side-content\/story-/);
    expect(
      within(region).getByRole("link", { name: "See them on Side content" }).getAttribute("href"),
    ).toBe("/side-content?character=alder");
  });

  it("says each role in words beside its mark", async () => {
    open("/characters?open=alder");
    const region = await panel("Alder");
    const [first, second] = within(region).getAllByRole("listitem");
    expect(first?.textContent).toContain("Supporting");
    expect(first?.textContent).toContain("Reading now");
    expect(second?.textContent).toContain("Main character");
    expect(second?.textContent).not.toContain("Upcoming");
  });

  it("says little about somebody in no side story", async () => {
    open("/characters?open=maren");
    const region = await panel("Maren");
    expect(region.textContent).toContain("First met in Volume 6In no side story so far");
    expect(within(region).queryByRole("group")).toBeNull();
    expect(within(region).queryByRole("link")).toBeNull();
  });

  it("opens the last one looked at on arrival, without writing the address", async () => {
    localStorage.setItem("rezero.character.last", "gideon");
    const { address } = open();
    await panel("Gideon");
    expect(address()).toBe("/characters");
  });

  it("opens nobody where the last one is gone, and nobody on the phone", async () => {
    localStorage.setItem("rezero.character.last", "somebody-merged");
    open();
    await title();
    expect(document.querySelector(".nm-panel")).toBeNull();
    cleanup();
    localStorage.setItem("rezero.character.last", "gideon");
    onPhone();
    open();
    await title();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is a sheet on the phone; closing it takes the step back", async () => {
    onPhone();
    const { user, address } = open();
    await title();
    await user.click(plate(alder));
    const sheet = await screen.findByRole("dialog", { name: "Alder" });
    expect(address()).toBe("/characters?open=alder");
    await user.click(within(sheet).getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(address()).toBe("/characters");
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });
});

describe("the search", () => {
  it("finds other names too, all as small plates, and says who matched", async () => {
    const { user, address } = open();
    await title();
    await user.type(screen.getByRole("searchbox", { name: "Search characters" }), "WREN");
    expect(await screen.findByRole("heading", { level: 2, name: "1 character" })).toBeTruthy();
    expect(plate("Alder, also Alder Wren, 48 stories")).toBeTruthy();
    expect(document.querySelector(".nm-lead")).toBeNull();
    expect(address()).toBe("/characters?q=WREN");
    await screen.findByText("1 character for “WREN”");
  });

  it("answers a name that isn't on the page with nothing at all", async () => {
    const { user, address } = open("/characters?q=zzz");
    expect(await screen.findByRole("heading", { name: "No characters match" })).toBeTruthy();
    expect(screen.getByText("Nothing matches “zzz”.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear the search" }));
    await waitFor(() => {
      expect(address()).toBe("/characters");
    });
    expect(plate(alder)).toBeTruthy();
  });

  it("matches without case and apostrophes", () => {
    const cards = inOrder(namesView(), "stories");
    expect(cards).toHaveLength(82);
    expect(find(cards, " ELL ").map((f) => f.also ?? f.card.name)).toEqual([
      "Ellie",
      "Wendell",
      "Bramwell",
    ]);
  });
});

describe("tidying up", () => {
  const saved = (id: string, message: string) => ({
    status: 200,
    body: { id, stamp: "new", message },
  });
  const field = (name: string) => screen.findByRole("textbox", { name });

  it("renames with the stamp it read", async () => {
    const sent = serve(namesView(withMistake), {
      "PUT /api/v1/names/alder-wrenn/name": saved("alder-wrenn", "Name saved"),
    });
    const { user } = open("/characters?open=alder-wrenn");
    await panel("Alder Wrenn");
    await menu(user, "Tidy up Alder Wrenn", "Rename");
    const box = await field("Name");
    await user.clear(box);
    await user.type(box, "Orla{Enter}");
    await screen.findByText("Name saved");
    expect(sent.find((s) => s.method === "PUT")?.body).toMatchObject({
      name: "Orla",
      stamp: "stamp-alder-wrenn",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  const merge = {
    from: { id: "alder-wrenn", stamp: "f", name: "Alder Wrenn", words: "1 story" },
    into: { id: "alder", stamp: "i", name: "Alder", words: "48 stories" },
    name: "Alder",
    words: "49 stories",
    also: ["Alder Wren", "Alder Wrenn"],
    button: "Merge into Alder",
  };

  it("offers the merge where a name is taken, shows it, and opens the one that stays", async () => {
    const sent = serve(namesView(withMistake), {
      "PUT /api/v1/names/alder-wrenn/name": {
        status: 409,
        body: {
          title: "You already have Alder.",
          status: 409,
          reason: "taken",
          other: { id: "alder", stamp: "i", name: "Alder" },
        },
      },
      "POST /api/v1/previews/name-merge": { status: 200, body: merge },
      "POST /api/v1/names/alder-wrenn/merge": saved("alder", "Merged into Alder"),
    });
    const { user, address } = open("/characters?open=alder-wrenn");
    await panel("Alder Wrenn");
    await menu(user, "Tidy up Alder Wrenn", "Rename");
    const box = await field("Name");
    await user.clear(box);
    await user.type(box, "alder{Enter}");
    const dialog = await screen.findByRole("dialog", { name: "Merge the two?" });
    await within(dialog).findByText("49 stories");
    expect(dialog.textContent).toContain("also Alder Wren, Alder Wrenn");
    expect(dialog.textContent).toContain("This can’t be undone.");
    await user.click(within(dialog).getByRole("button", { name: "Merge into Alder" }));
    await screen.findByText("Merged into Alder");
    expect(sent.find((s) => s.path.endsWith("/merge"))?.body).toMatchObject({
      stamp: "f",
      into: "alder",
      intoStamp: "i",
    });
    expect(address()).toBe("/characters?open=alder");
    // The picture of a merge that is done is never asked for again: one of the two is gone.
    expect(sent.filter((s) => s.path.endsWith("/name-merge"))).toHaveLength(1);
  });

  it("asks who they really are, and knows only the names on the page", async () => {
    const sent = serve(namesView(withMistake), {
      "POST /api/v1/previews/name-merge": { status: 200, body: merge },
    });
    const { user } = open("/characters?open=alder-wrenn");
    await panel("Alder Wrenn");
    await menu(user, "Tidy up Alder Wrenn", "Merge with someone");
    const dialog = await screen.findByRole("dialog", { name: "Merge Alder Wrenn with someone" });
    const box = within(dialog).getByRole("searchbox", { name: "Who are they really?" });
    const go = within(dialog).getByRole("button", { name: "Show the merge" });
    await user.click(go);
    expect(within(dialog).getByRole("alert").textContent).toBe("Type a name first.");
    await user.type(box, "Bo");
    await user.click(go);
    expect(within(dialog).getByRole("alert").textContent).toBe(
      "There is no Bo on this page. Check the name.",
    );
    await user.clear(box);
    await user.type(box, "alder wren");
    await user.click(await within(dialog).findByRole("option", { name: "Alder" }));
    await user.click(go);
    await screen.findByRole("button", { name: "Merge into Alder" });
    expect(sent.at(-1)?.body).toEqual({ from: "alder-wrenn", into: "alder" });
  });

  it("stops a save when another device changed the name, and loads the new version", async () => {
    serve(namesView(withMistake), {
      "PUT /api/v1/names/alder-wrenn/other-names": {
        status: 409,
        body: {
          title: "Alder Wrenn was changed on another device.",
          status: 409,
          reason: "changed",
        },
      },
    });
    const { user } = open("/characters?open=alder-wrenn");
    await panel("Alder Wrenn");
    await menu(user, "Tidy up Alder Wrenn", "Other names");
    await user.type(await field("Other names"), "Al");
    await user.click(screen.getByRole("button", { name: "Save names" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Alder Wrenn was changed on another device.",
    );
    expect(screen.getByRole("button", { name: "Save names" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    await user.click(screen.getByRole("button", { name: "Load the new version" }));
    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
    expect((await field("Other names")).getAttribute("value")).toBe("");
  });

  it("adds with the latest volume chosen, and opens the new one", async () => {
    const view = namesView([...everyone, { name: "Orla", stories: 0, met: 6 }]);
    const sent = serve(view, { "POST /api/v1/names": saved("orla", "Orla added") });
    const { user, address } = open();
    await screen.findByRole("heading", { level: 1, name: "83 characters met so far" });
    await menu(user, "Tidy up", "Add character");
    await user.type(await field("Name"), "Orla");
    expect(screen.getByRole("button", { name: /First met in/ }).textContent).toContain("Volume 6");
    await user.click(screen.getByRole("button", { name: "Add character" }));
    await screen.findByText("Orla added");
    expect(sent.find((s) => s.path === "/api/v1/names")?.body).toMatchObject({
      kind: "character",
      name: "Orla",
      also: "",
      first: "6",
    });
    expect(address()).toBe("/characters?open=orla");
    await panel("Orla");
  });

  it("says a taken name at its field, and shows a hidden one again", async () => {
    const refuse = (reason: string, words: string) => ({
      status: 409,
      body: {
        title: words,
        status: 409,
        reason,
        other: { id: "barnaby", stamp: "b", name: "Barnaby" },
      },
    });
    serve(namesView(), { "POST /api/v1/names": refuse("taken", "You already have Alder.") });
    const { user } = open();
    await title();
    await menu(user, "Tidy up", "Add character");
    const box = await field("Name");
    await user.type(box, "Alder{Enter}");
    await screen.findByText("You already have Alder.");
    expect(box.getAttribute("aria-invalid")).toBe("true");

    const sent = serve(namesView(), {
      "POST /api/v1/names": refuse("hidden", "Barnaby is hidden by you."),
      "PUT /api/v1/names/barnaby/hidden": saved("barnaby", "Barnaby is back"),
    });
    await user.click(screen.getByRole("button", { name: "Add character" }));
    await user.click(await screen.findByRole("button", { name: "Show again" }));
    await screen.findByText("Barnaby is back");
    expect(sent.find((s) => s.method === "PUT")?.body).toMatchObject({ stamp: "b", hidden: false });
  });

  it("hides at once, with Undo", async () => {
    const sent = serve(namesView(), {
      "PUT /api/v1/names/elowen/hidden": saved("elowen", "Elowen hidden"),
    });
    const { user, address } = open("/characters?open=elowen");
    await panel("Elowen");
    await menu(user, "Tidy up Elowen", "Hide");
    await screen.findByText("Elowen hidden");
    expect(address()).toBe("/characters");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(sent.filter((s) => s.method === "PUT").map((s) => s.body)).toMatchObject([
        { stamp: "stamp-elowen", hidden: true },
        { stamp: "new", hidden: false },
      ]);
    });
  });

  it("lists the hidden ones and shows them again", async () => {
    serve(namesView(), { "PUT /api/v1/names/barnaby/hidden": saved("barnaby", "Barnaby is back") });
    const { user } = open();
    await title();
    await menu(user, "Tidy up", /Hidden by you/);
    const dialog = await screen.findByRole("dialog", { name: "Hidden by you" });
    expect(
      within(dialog)
        .getAllByRole("listitem")
        .map((i) => i.textContent),
    ).toEqual(["Barnaby3 storiesShow again", "Petunia1 storyShow again"]);
    await user.click(within(dialog).getByRole("button", { name: "Show again, Barnaby" }));
    await within(dialog).findByText("Barnaby is back");
  });

  it("sends a save again under the same number after the connection dropped", async () => {
    const replies: Parameters<typeof fakeServer>[0] = {
      ...base,
      "GET /api/v1/views/characters": { status: 200, body: namesView() },
      "POST /api/v1/names": "offline",
    };
    const sent = fakeServer(replies);
    const { user } = open();
    await title();
    await menu(user, "Tidy up", "Add character");
    await user.type(await field("Name"), "Orla{Enter}");
    await screen.findByText("Couldn’t save. Check your connection and try again.");
    const ids = () =>
      sent.filter((s) => s.path === "/api/v1/names").map((s) => (s.body as { opId: string }).opId);
    replies["POST /api/v1/names"] = saved("maren", "Orla added");
    await user.click(screen.getByRole("button", { name: "Add character" }));
    await screen.findByText("Orla added");
    expect(ids()).toHaveLength(2);
    expect(new Set(ids()).size).toBe(1);
  });
});

describe("the other states", () => {
  it("shows the copy offline: finding and opening work, changing waits", async () => {
    open();
    await title();
    cleanup();
    forgetVisit();
    fakeServer({ ...base, "GET /api/v1/views/characters": "offline" });
    const { user } = open();
    await title();
    expect(await screen.findByText(/You can tidy up when you’re back/)).toBeTruthy();
    expect(screen.getByText(/^As of /)).toBeTruthy();
    await user.click(plate(alder));
    await panel("Alder");
    await user.click(screen.getByRole("button", { name: "Tidy up Alder" }));
    for (const item of await screen.findAllByRole("menuitem")) {
      expect(item.getAttribute("aria-disabled")).toBe("true");
    }
  });

  it("has skeletons while it loads, under a hidden heading", async () => {
    fakeServer({ ...base, "GET /api/v1/views/characters": "never" });
    open();
    expect(await screen.findByRole("heading", { level: 1, name: "Characters" })).toBeTruthy();
    expect(screen.getByText("Loading…")).toBeTruthy();
  });

  it("says what to do where it couldn't load", async () => {
    fakeServer({
      ...base,
      "GET /api/v1/views/characters": {
        status: 400,
        body: { title: "x", status: 400, errorId: "E-5M8QTB" },
      },
    });
    open();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load your characters");
    expect(alert.textContent).toContain("Error ID: E-5M8QTB");
  });

  it("is where Explore leads", async () => {
    const { address } = open("/explore");
    await title();
    expect(address()).toBe("/characters");
    const tabs = screen.getByRole("navigation", { name: "Explore" });
    expect(within(tabs).getAllByRole("link")[0]?.getAttribute("aria-current")).toBe("page");
  });
});

describe("the address and the opening", () => {
  it("reads only what it knows", () => {
    expect(readNames({ q: 12, sort: "met", open: "alder", stories: "all" })).toEqual({
      q: "12",
      sort: "met",
      open: "alder",
      stories: "all",
    });
    expect(readNames({ q: " ", sort: "stories", open: "a".repeat(65), stories: "some" })).toEqual({
      q: undefined,
      sort: undefined,
      open: undefined,
      stories: undefined,
    });
  });

  it("brings the plates in volume by volume, and never longer with more volumes", () => {
    const view = namesView();
    const pace = { gap: 240, last: 1800 };
    const at = openingTimes(view.names, view.steps, pace);
    expect(at.get("alder")).toBe(250);
    expect(at.get("elowen")).toBe(490);
    expect(Math.max(...at.values())).toBeLessThan(1950);
    const many = openingTimes(
      view.names.map((card, i) => ({ ...card, step: i % 40 })),
      40,
      pace,
    );
    expect(Math.max(...many.values())).toBeLessThan(1950);
  });
});
