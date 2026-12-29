import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropAllViews } from "../../api/kept";
import { snackbar } from "../../components/Snackbar";
import { noteNetworkSuccess } from "../../outbox/connection";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import {
  almostRead,
  emptyQueue,
  found,
  map,
  movedQueue,
  nothingFound,
  places,
  sampleQueue,
  saved,
  triedPace,
  unknownPages,
} from "./fixture";
import { forgetMoves } from "./moves";
import { forgetOpening } from "./visit";

// The Reading Queue on a made-up stand-in for the server (phase 43), as Bobi's picks describe it:
// the forecast, the current item, the groups, an opened row, every way to move, pages, the pace,
// adding, removing, the shelf, and what shows when something is missing or the device is offline.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

type Replies = Parameters<typeof fakeServer>[0];
const api = "/api/v1";
const ok = (body: unknown) => ({ status: 200, body });
const lantern = "The Lantern Keeper's Long Night";
const movedAfter = saved(movedQueue, `Moved after ${lantern}`);

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(async () => {
  cleanup();
  snackbar.clear();
  forgetMoves();
  forgetOpening();
  noteNetworkSuccess();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  await dropAllViews();
});

function serve(more: Replies = {}) {
  return fakeServer({
    [`GET ${api}/session`]: ok({ name: "Reader", devices: [] }),
    [`GET ${api}/views/queue`]: ok(sampleQueue),
    [`GET ${api}/views/queue/map/places`]: ok(places),
    [`GET ${api}/views/queue/ashes/places`]: ok(places),
    [`PUT ${api}/queue/items/map/place`]: ok(movedAfter),
    [`POST ${api}/queue/undo`]: ok(saved(sampleQueue, "Put back", { canUndo: false })),
    [`POST ${api}/previews/queue-search`]: ok(found),
    [`POST ${api}/previews/queue-pace`]: ok(triedPace),
    ...more,
  });
}

const phone = () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(max-width: 700px)",
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
};

function open(address = "/queue") {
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

const title = (name = "575 pages left · done by 30 Jan 2027") =>
  screen.findByRole("heading", { level: 1, name });
const press = (name: string | RegExp) => screen.getByRole("button", { name });
const names = () =>
  [...document.querySelectorAll<HTMLElement>("[data-name]")].map((e) => e.dataset.name);
const entry = (id: string) =>
  within(document.querySelector<HTMLElement>(`[data-place="${id}"]`) ?? document.body);
const lastSent = (sent: ReturnType<typeof serve>, method: string, path: string) =>
  sent.filter((s) => s.method === method && s.path === `${api}${path}`).at(-1)?.body;

describe("the page", () => {
  it("leads with the forecast, then the current item, the groups and what is read", async () => {
    serve();
    open();
    await title();
    expect(document.title).toBe("Done by 30 Jan 2027 · Reading Queue · Re:Zero DB");
    expect(press("at 13.0 pages a day (measured)")).toBeTruthy();
    expect(screen.getByText("142 of 156 pages · about 2 reading days")).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Ashes on the Northern Road",
      "After Volume 6",
      "Volume 7",
      "Read so far",
    ]);
    expect(screen.getByText("2 stories to go")).toBeTruthy();
    expect(entry("volume-7").getByText("2 Jan – 21 Jan 2027")).toBeTruthy();
    expect(entry("lantern").getByText("1 Jan 2027")).toBeTruthy();
    // The road says nothing the list doesn't.
    expect(document.querySelector(".rq-road")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("opens one row at a time, kept in the address", async () => {
    serve();
    const { user, router } = open();
    await title();
    await user.click(press("A Map Without Names"));
    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({ open: "map" });
    });
    expect(press("A Map Without Names").getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(map.line)).toBeTruthy();
    await user.click(press("Autumn Fair programme"));
    await waitFor(() => {
      expect(press("A Map Without Names").getAttribute("aria-expanded")).toBe("false");
    });
    // Something typed by hand has no page of its own.
    expect(screen.queryByRole("button", { name: "Open story" })).toBeNull();
    expect(press("Remove")).toBeTruthy();
  });

  it("shows a book's items from the shelf, with the words for what wasn't read", async () => {
    serve();
    const { user } = open();
    await title();
    await user.click(press("Volume 3, 3 items"));
    const items = within(screen.getByRole("list", { name: "Volume 3" }));
    expect(items.getAllByRole("listitem")).toHaveLength(3);
    await user.click(press("Volume 3, 3 items"));
    expect(screen.queryByRole("list", { name: "Volume 3" })).toBeNull();
  });
});

describe("moving", () => {
  it("a step shows at once, is sent with the list's version, and Undo puts it back", async () => {
    const sent = serve();
    const { user } = open("/queue?open=map");
    await title();
    await user.click(press("Move A Map Without Names up"));
    expect(names().indexOf("map")).toBeLessThan(names().indexOf("festival"));
    expect(await screen.findByText("21 days earlier")).toBeTruthy();
    expect(screen.getByText(`Moved after ${lantern}`)).toBeTruthy();
    expect(lastSent(sent, "PUT", "/queue/items/map/place")).toMatchObject({
      after: "volume-7",
      version: "v1",
    });
    // A screen reader hears the rest: the date and how many others changed.
    expect(screen.getByText("Done by 7 Jan. 3 other dates changed.")).toBeTruthy();
    await user.click(press("Undo"));
    expect(await screen.findByText("Put back")).toBeTruthy();
    const move = lastSent(sent, "PUT", "/queue/items/map/place") as { opId: string };
    expect(lastSent(sent, "POST", "/queue/undo")).toMatchObject({
      first: move.opId,
      last: move.opId,
    });
    expect(names()).toEqual([
      "ashes",
      "lantern",
      "quiet-night",
      "volume-7",
      "festival",
      "map",
      "programme",
    ]);
  });

  it("Move to… offers the books with their dates; one press moves it", async () => {
    const sent = serve();
    const { user } = open("/queue?open=map");
    await title();
    await user.click(press("Move to…, A Map Without Names"));
    const books = within(screen.getByRole("group", { name: "Move A Map Without Names to" }));
    const next = await books.findByRole("button", { name: /Next.*24 Dec/ });
    expect(books.getAllByRole("button")).toHaveLength(4);
    await user.click(next);
    await screen.findByText(`Moved after ${lantern}`);
    expect(lastSent(sent, "PUT", "/queue/items/map/place")).toMatchObject({ after: "ashes" });
  });

  it("a queue another device changed isn't touched: the page says so and shows the new one", async () => {
    const sent = serve({
      [`PUT ${api}/queue/items/map/place`]: {
        status: 409,
        body: {
          type: "about:blank",
          title: "The queue changed on another device. Try again.",
          status: 409,
          errorId: "E-4F9RTA",
        },
      },
    });
    const { user } = open("/queue?open=map");
    await title();
    const gets = sent.filter((s) => s.path === `${api}/views/queue`).length;
    await user.click(press("Move A Map Without Names up"));
    expect(await screen.findByText("The queue changed on another device. Try again.")).toBeTruthy();
    expect(names().indexOf("map")).toBeGreaterThan(names().indexOf("festival"));
    expect(sent.filter((s) => s.path === `${api}/views/queue`).length).toBeGreaterThan(gets);
  });

  it("the phone has a move mode: each press moves it, Put back undoes them all, Done leaves", async () => {
    phone();
    const sent = serve();
    const { user } = open("/queue?open=map");
    await title();
    await user.click(press("Move A Map Without Names"));
    const foot = within(screen.getByRole("group", { name: /^Moving A Map Without Names/ }));
    expect(foot.getByRole("button", { name: "Put back" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    await user.click(foot.getByRole("button", { name: "Up" }));
    await screen.findByText("21 days earlier");
    expect(screen.queryByText(`Moved after ${lantern}`)).toBeNull();
    await user.click(foot.getByRole("button", { name: "Put back" }));
    await waitFor(() => {
      expect(lastSent(sent, "POST", "/queue/undo")).toBeTruthy();
    });
    await user.click(foot.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("group", { name: /^Moving/ })).toBeNull();
  });
});

describe("offline", () => {
  it("a move waits with its reason, dates it changes are left out, and it is sent once back", async () => {
    serve();
    const first = open("/queue?open=map");
    await title();
    expect(first.router.state.location.pathname).toBe("/queue");
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    window.dispatchEvent(new Event("offline"));
    expect(await screen.findByText(/You can still move things/)).toBeTruthy();
    expect(press("Remove").getAttribute("aria-disabled")).toBe("true");
    expect(press("Add after Volume 6").getAttribute("aria-disabled")).toBe("true");
    await first.user.click(press("Move A Map Without Names up"));
    expect(entry("map").getByText("Waiting to send")).toBeTruthy();
    expect(entry("map").getByText("–")).toBeTruthy();
    expect(entry("lantern").getByText("1 Jan 2027")).toBeTruthy();
    const sent = serve();
    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    await waitFor(() => {
      const body = lastSent(sent, "PUT", "/queue/items/map/place");
      expect(body).toMatchObject({ after: "volume-7" });
      expect(body).not.toHaveProperty("version");
    });
    await waitFor(() => {
      expect(screen.queryByText("Waiting to send")).toBeNull();
    });
    online.mockRestore();
  });
});

describe("what waited", () => {
  async function moveOffline() {
    serve();
    const { user } = open("/queue?open=map");
    await title();
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    window.dispatchEvent(new Event("offline"));
    await screen.findByText(/You can still move things/);
    await user.click(press("Move A Map Without Names up"));
    expect(entry("map").getByText("Waiting to send")).toBeTruthy();
    const back = () => {
      online.mockReturnValue(true);
      window.dispatchEvent(new Event("online"));
      online.mockRestore();
    };
    return { user, back };
  }

  it("is dropped with its name when it no longer fits", async () => {
    const { back } = await moveOffline();
    serve({
      [`PUT ${api}/queue/items/map/place`]: {
        status: 409,
        body: { type: "about:blank", title: "The queue changed.", status: 409 },
      },
    });
    back();
    expect(
      await screen.findByText("Couldn’t move A Map Without Names, the queue changed meanwhile."),
    ).toBeTruthy();
    expect(names().indexOf("map")).toBeGreaterThan(names().indexOf("festival"));
  });

  it("can be taken back before it is sent, and then nothing is", async () => {
    const { user, back } = await moveOffline();
    await user.click(press("Undo"));
    expect(screen.queryByText("Waiting to send")).toBeNull();
    expect(names().indexOf("map")).toBeGreaterThan(names().indexOf("festival"));
    const sent = serve();
    back();
    await waitFor(() => {
      expect(screen.queryByText(/You can still move things/)).toBeNull();
    });
    expect(sent.some((s) => s.method === "PUT")).toBe(false);
  });
});

describe("pages and the pace", () => {
  it("a page count is changed where it stands", async () => {
    const sent = serve({
      [`PUT ${api}/queue/items/lantern/pages`]: ok(saved(sampleQueue, "Saved")),
    });
    const { user } = open();
    await title();
    await user.click(press(`187 pages of ${lantern}, change`));
    const field = entry("lantern").getByRole("textbox");
    expect((field as HTMLInputElement).value).toBe("187");
    await user.clear(field);
    await user.type(field, "190{Enter}");
    expect(await screen.findByText("Saved")).toBeTruthy();
    expect(lastSent(sent, "PUT", "/queue/items/lantern/pages")).toMatchObject({
      start: "187",
      pages: "190",
    });
  });

  it("an item without pages has its field in the row and isn't counted", async () => {
    serve({
      [`GET ${api}/views/queue`]: ok(unknownPages),
      [`PUT ${api}/queue/items/ferry/pages`]: {
        status: 422,
        body: {
          type: "about:blank",
          title: "Check the form",
          status: 422,
          errors: [{ field: "pages", code: "not_decimal", message: "Type a number above 0." }],
        },
      },
    });
    const { user } = open();
    await title();
    expect(screen.getByText("1 item without pages isn’t counted")).toBeTruthy();
    const field = entry("ferry").getByRole("textbox");
    await user.type(field, "x{Enter}");
    expect(await entry("ferry").findByText("Type a number above 0.")).toBeTruthy();
    expect(press("Change the label")).toBeTruthy();
  });

  it("a tried pace shows on the whole page and is saved only by Save", async () => {
    const sent = serve({
      [`PUT ${api}/queue/pace`]: ok(
        saved(sampleQueue, "Saved. Planning with 20 pages a day", { canUndo: false }),
      ),
    });
    const { user } = open();
    await title();
    await user.click(press("at 13.0 pages a day (measured)"));
    await user.type(screen.getByRole("textbox", { name: "Pages a day" }), "20");
    await title("575 pages left · done by 14 Jan 2027");
    expect(sent.some((s) => s.method === "PUT")).toBe(false);
    await user.click(press("Back to 13.0"));
    await title();
    // The focus goes back a frame later; opened before that, the field would lose what is typed.
    await waitFor(() => {
      expect(document.activeElement).toBe(press("at 13.0 pages a day (measured)"));
    });
    await user.click(press("at 13.0 pages a day (measured)"));
    await user.type(screen.getByRole("textbox", { name: "Pages a day" }), "20");
    expect(screen.getByRole("textbox", { name: "Pages a day" })).toHaveProperty("value", "20");
    await user.click(await screen.findByRole("button", { name: "Save 20 a day" }));
    await screen.findByText("Saved. Planning with 20 pages a day");
    expect(lastSent(sent, "PUT", "/queue/pace")).toMatchObject({ pace: "20" });
  });
});

describe("adding and removing", () => {
  it("adds after the group whose line was pressed, a library story too", async () => {
    const sent = serve({
      [`POST ${api}/queue/items`]: ok(
        saved(sampleQueue, "Added after Volume 6, and to your list as Upcoming", { item: "map" }),
      ),
    });
    const { user } = open();
    await title();
    await user.click(press("Add after Volume 6"));
    const panel = within(screen.getByRole("group", { name: "Add after Volume 6" }));
    expect(await panel.findByText("also joins your list")).toBeTruthy();
    await user.click(panel.getByRole("button", { name: "Add The Lamplighter's Cat" }));
    await screen.findByText("Added after Volume 6, and to your list as Upcoming");
    expect(lastSent(sent, "POST", "/queue/items")).toMatchObject({
      after: "quiet-night",
      library: "library-1",
    });
  });

  it("offers what found no match by hand, with its name filled in", async () => {
    const sent = serve({
      [`POST ${api}/previews/queue-search`]: ok(nothingFound),
      [`POST ${api}/queue/items`]: ok(saved(sampleQueue, "Added after Volume 7")),
    });
    const { user } = open();
    await title();
    await user.click(press("Add after Volume 7"));
    await user.type(screen.getByRole("searchbox"), "Fair map");
    await user.click(await screen.findByRole("button", { name: 'Add "Fair map" by hand' }));
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Name" }).value).toBe("Fair map");
    await user.type(screen.getByRole("textbox", { name: "Pages" }), "12");
    await user.click(press("Add after Volume 7"));
    await screen.findByText("Added after Volume 7");
    expect(lastSent(sent, "POST", "/queue/items")).toMatchObject({
      after: "programme",
      typed: { name: "Fair map", pages: "12" },
    });
  });

  it("removes with Undo, and the focus goes to the next item", async () => {
    const without = { ...sampleQueue, items: sampleQueue.items.filter((it) => it.id !== "map") };
    const sent = serve({
      [`DELETE ${api}/queue/items/map`]: ok(saved(without, "Removed A Map Without Names")),
    });
    const { user } = open("/queue?open=map");
    await title();
    await user.click(press("Remove"));
    await screen.findByText("Removed A Map Without Names");
    expect(names()).not.toContain("map");
    await waitFor(() => {
      expect(document.activeElement).toBe(press("Autumn Fair programme"));
    });
    await user.click(press("Undo"));
    await waitFor(() => {
      expect(names()).toContain("map");
    });
    expect(lastSent(sent, "POST", "/queue/undo")).toBeTruthy();
  });
});

describe("the other states", () => {
  it("almost everything read: what's next, with Add on each", async () => {
    const sent = serve({
      [`GET ${api}/views/queue`]: ok(almostRead),
      [`POST ${api}/queue/items`]: ok(saved(sampleQueue, "Added after Volume 6")),
    });
    const { user } = open();
    await title(almostRead.title);
    expect(screen.getByRole("heading", { level: 2, name: /What.s next\?/ })).toBeTruthy();
    await user.click(press("Add Volume 7"));
    await screen.findByText("Added after Volume 6");
    expect(lastSent(sent, "POST", "/queue/items")).toMatchObject({ after: "ashes", volume: 7 });
    // Something is planned now, so the question goes away.
    expect(screen.queryByRole("heading", { name: /What.s next\?/ })).toBeNull();
  });

  it("empty: what to read first, with no road and no pace", async () => {
    serve({ [`GET ${api}/views/queue`]: ok(emptyQueue) });
    open();
    await title("What do you want to read first?");
    expect(document.title).toBe("Reading Queue · Re:Zero DB");
    expect(screen.getByText("Pick one, or search for something else.")).toBeTruthy();
    expect(press("Add to queue")).toBeTruthy();
    expect(document.querySelector(".rq-road")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Read so far" })).toBeNull();
  });

  it("says what another device did, without Undo", async () => {
    serve({
      [`GET ${api}/views/queue`]: ok({
        ...movedQueue,
        note: "The Quiet Festival was moved on another device.",
      }),
    });
    open();
    await title();
    expect(await screen.findByText("The Quiet Festival was moved on another device.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("couldn't load: says so with the error's ID, and tries again", async () => {
    serve({
      [`GET ${api}/views/queue`]: {
        status: 500,
        body: { type: "about:blank", title: "Error", status: 500, errorId: "E-4F9RTA" },
      },
    });
    const { user } = open();
    expect(await screen.findByText("Couldn't load your queue")).toBeTruthy();
    expect(screen.getByText("Error ID: E-4F9RTA")).toBeTruthy();
    serve();
    await user.click(press("Try again"));
    await title();
  });
});
