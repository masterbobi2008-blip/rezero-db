import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropAllViews } from "../../api/kept";
import { snackbar } from "../../components/Snackbar";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import {
  after6,
  readingVolumes,
  sampleVolumes,
  volume4,
  volume5,
  volume6,
  volume6Reading,
  volume7,
  volume8,
} from "./fixture";
import { forgetVisit } from "./visit";

// The Volumes pages on a made-up stand-in for the server (phase 45), as Bobi's picks describe
// them: the shelf, the arcs, one volume in each of its states, the chapters, moving and adding a
// story, the form, the way there and back, and what shows when something is missing.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

type Replies = Parameters<typeof fakeServer>[0];

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
  serve();
});
afterEach(async () => {
  cleanup();
  snackbar.clear();
  forgetVisit();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  await dropAllViews();
});

function serve(more: Replies = {}) {
  return fakeServer({
    "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
    "GET /api/v1/views/volumes": { status: 200, body: sampleVolumes },
    ...Object.fromEntries(
      [volume4, volume5, volume6, volume7, volume8].map((v) => [
        `GET /api/v1/views/volumes/${String(v.number)}`,
        { status: 200, body: v },
      ]),
    ),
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

function open(address: string) {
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

const heading = (name: string, level = 1) => screen.findByRole("heading", { level, name });
/** The page has its answer: only then is there a shelf. */
const drawn = () => screen.findByRole("navigation", { name: "The shelf" });
const saved = (message: string, body: object = {}) => ({
  status: 200,
  body: { message, volume: volume6, ...body },
});
const undo = {
  story: after6[1]?.id,
  now: { volume: 5, none: false, queueKey: null },
  back: { volume: null, none: false, queueKey: null },
};

describe("the overview", () => {
  it("stands every volume on one shelf, each a link named with its state", async () => {
    open("/volumes");
    await heading("6 of 30 volumes read");
    expect(screen.getByText("Volume 7 is next · 1,370 mainline pages read")).toBeTruthy();
    expect(document.title).toBe("Volumes · Re:Zero DB");
    const shelf = within(screen.getByRole("navigation", { name: "The shelf" }));
    const names = shelf.getAllByRole("link").map((a) => a.getAttribute("aria-label"));
    expect(names).toHaveLength(30);
    expect(names.slice(5, 8)).toEqual([
      "Volume 6, finished",
      "Volume 7, next",
      "Volume 8, not reached yet",
    ]);
    expect(shelf.queryByRole("link", { current: "page" })).toBeNull();
  });

  it("opens only your arc, and folds everything ahead into one line of numbers", async () => {
    const { user } = open("/volumes");
    await heading("6 of 30 volumes read");
    const arcs = within(screen.getByRole("main")).getAllByRole("button", { expanded: false });
    expect(arcs.map((b) => b.textContent)).toEqual([
      "Arc 11 of 1 read · 198 pages · 9 days",
      "Arc 22 of 2 read · 460 pages · 21 days",
      "Arcs 4 to 7Volumes 10 to 30 · not reached yet",
    ]);
    const rows = document.querySelectorAll(".vl-row");
    expect([...rows].map((r) => r.textContent)).toEqual([
      "Volume 4Finished · 212 pages",
      "Volume 5Finished · 250 pages",
      "Volume 6Finished · 256 pages",
      "Volume 7Next · 250 pages",
      "Volume 8Not reached yet",
      "Volume 9Not reached yet",
    ]);
    await user.click(screen.getByRole("button", { name: /^Arcs 4 to 7/ }));
    const five = within(screen.getAllByRole("list", { name: "Arc 5" })[1] ?? document.body);
    expect(five.getAllByRole("link").map((a) => a.getAttribute("aria-label"))).toEqual([
      "Volume 16",
      "Volume 17",
      "Volume 18",
      "Volume 19",
      "Volume 20",
    ]);
    await user.click(screen.getByRole("button", { name: /^Arc 3/ }));
    expect(document.querySelector(".vl-row")).toBeNull();
  });

  it("shows the ribbon only on the volume being read", async () => {
    serve({ "GET /api/v1/views/volumes": { status: 200, body: readingVolumes } });
    open("/volumes");
    expect(await screen.findByText(/^Reading Volume 7 ·/)).toBeTruthy();
    const tracks = document.querySelectorAll(".vl-row-track");
    expect(tracks).toHaveLength(1);
    expect(tracks[0]?.closest("a")?.textContent).toBe("Volume 7Reading now · 40 of 250 pages");
    expect(screen.getByRole("link", { name: "Volume 7, reading now" })).toBeTruthy();
  });

  it("comes back from a volume with its open arcs, and from book to book is one step", async () => {
    const { user, router } = open("/volumes");
    await heading("6 of 30 volumes read");
    await user.click(screen.getByRole("button", { name: /^Arc 1/ }));
    await user.click(screen.getByRole("button", { name: /^Arc 3/ }));
    await user.click(screen.getByRole("link", { name: "Volume 6, finished" }));
    await heading("Volume 6");
    await drawn();
    await user.click(screen.getByRole("button", { name: "Volume 5" }));
    await heading("Volume 5");
    await drawn();
    expect(router.state.location.pathname).toBe("/volumes/5");
    await user.click(screen.getByRole("button", { name: "All volumes" }));
    await heading("6 of 30 volumes read");
    expect(screen.getByRole("button", { name: /^Arc 1/ }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    expect(screen.getByRole("button", { name: /^Arc 3/ }).getAttribute("aria-expanded")).toBe(
      "false",
    );
  });

  it("has its heading while loading, says so when it can't load, and keeps a copy", async () => {
    serve({ "GET /api/v1/views/volumes": "never" });
    open("/volumes");
    await heading("Volumes");
    expect(screen.getByText("Loading…")).toBeTruthy();
    cleanup();
    serve({
      "GET /api/v1/views/volumes": {
        status: 500,
        body: { title: "x", status: 500, errorId: "E-4F9RTA" },
      },
    });
    open("/volumes");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load your volumes");
    expect(alert.textContent).toContain("Error ID: E-4F9RTA");
    await heading("Volumes");
    cleanup();
    serve();
    open("/volumes");
    await heading("6 of 30 volumes read");
    cleanup();
    serve({ "GET /api/v1/views/volumes": "offline" });
    open("/volumes");
    await heading("6 of 30 volumes read");
    expect(screen.getByText(/^As of /)).toBeTruthy();
    expect(screen.getByText(/This is the copy saved on this device/)).toBeTruthy();
  });
});

describe("a volume read or being read", () => {
  it("is a fact sheet under the shelf, with the open book marked", async () => {
    open("/volumes/6");
    await heading("Volume 6");
    await drawn();
    expect(document.title).toBe("Volume 6 · Re:Zero DB");
    expect(
      within(await drawn())
        .getByRole("link", { current: "page" })
        .getAttribute("aria-label"),
    ).toBe("Volume 6, finished");
    const facts = [...document.querySelectorAll(".vl-facts > div")].map((d) => d.textContent);
    expect(facts).toEqual([
      "StateFinished",
      "Read3 Oct – 28 Oct 2026",
      "Pages256",
      "Days read14",
      "Pages a day18.3",
    ]);
    expect(screen.queryByRole("button", { name: "Log reading" })).toBeNull();
  });

  it("always has one chapter open, with its days, and a tick on the last one", async () => {
    const { user } = open("/volumes/6");
    await heading("Low Tide", 3);
    await user.click(screen.getByRole("button", { name: /^Chapter 3/ }));
    await heading("What the Lamps Remember", 3);
    expect(screen.queryByRole("heading", { level: 3, name: "Low Tide" })).toBeNull();
    expect(screen.getByText("58 pages in 3.2 days · 18.1 a day")).toBeTruthy();
    const days = within(screen.getByRole("list", { name: "Days read" })).getAllByRole("listitem");
    expect(days.map((d) => d.querySelector(".sr-only")?.textContent)).toEqual([
      "14 October",
      "15 October",
      "19 October, finished",
    ]);
    await user.click(screen.getByRole("button", { name: /^Chapter 3/ }));
    await heading("What the Lamps Remember", 3);
    expect(screen.getByText("Total: 256 pages in 14 days · 18.3 a day")).toBeTruthy();
  });

  it("opens the chapter being read, and Log reading opens with the volume", async () => {
    serve({ "GET /api/v1/views/volumes/6": { status: 200, body: volume6Reading } });
    const { user, router } = open("/volumes/6");
    expect(await screen.findByText("Reading now · 142 of 256 pages")).toBeTruthy();
    await heading("What the Lamps Remember", 3);
    expect(screen.getByText("24 of 58 pages · 34 pages to its end")).toBeTruthy();
    // A part not started has no title anywhere.
    await user.click(screen.getByRole("button", { name: /^Chapter 4/ }));
    expect(screen.getByText("Not read yet")).toBeTruthy();
    expect(screen.queryByText("The Long Way Home")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Log reading" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/log");
    });
    expect(router.state.location.search).toMatchObject({ volume: "6" });
  });

  it("says when the chapters have no pages, or there are none, and Fill in pages opens them", async () => {
    const { user, router } = open("/volumes/5");
    await heading("Volume 5");
    await drawn();
    expect(screen.getAllByText("page to fill in")).toHaveLength(3);
    // The editor (phase 47); with pages to fill in, the quiet Edit pages would say it twice.
    expect(screen.queryByRole("button", { name: "Edit pages" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Fill in pages" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/volumes/5/chapters");
    });
    cleanup();
    open("/volumes/4");
    await heading("Volume 4");
    await drawn();
    expect(screen.getByText("No chapters yet")).toBeTruthy();
    expect(screen.getByText("No side stories after it.")).toBeTruthy();
  });

  it("puts what came after it on one line of time, and only a story is a link", async () => {
    open("/volumes/6");
    await heading("After Volume 6", 2);
    const items = [...document.querySelectorAll(".vl-item")].map((i) => i.textContent);
    expect(items).toEqual([
      "The Tabby's Sunny TricksFinished · 11 pages",
      "The Glass OrchardFinished · 11 pages",
      "The Lantern Keeper's Long NightReading · 142 of 156 pages · done by 18 Dec 2026",
      "A Quiet Night Before the VoyageIn the queue · 8 pages · 2 Jan 2027",
      "The author's afterwordIn the queue · 6 pages · 3 Jan 2027",
    ]);
    expect(document.querySelectorAll("a.vl-item")).toHaveLength(4);
  });
});

describe("moving and adding", () => {
  it("moves a story from its menu, says so with Undo, and puts it back", async () => {
    const without = {
      ...volume6,
      stories: { ...volume6.stories, items: after6.filter((_, i) => i !== 1) },
    };
    const sent = serve({
      "POST /api/v1/volumes/6/stories": saved("Moved after Volume 5", { undo, volume: without }),
      "POST /api/v1/volumes/6/stories/undo": saved("Put back"),
    });
    const { user } = open("/volumes/6");
    await user.click(await screen.findByRole("button", { name: "More for The Glass Orchard" }));
    expect(screen.queryByRole("button", { name: /Open the queue/ })).toBeNull();
    await user.click(await screen.findByRole("button", { name: "Move" }));
    expect(screen.getByText("Move The Glass Orchard after volume…")).toBeTruthy();
    expect(document.activeElement?.getAttribute("aria-label")).toBe("After Volume 1");
    const here = screen.getByRole("button", { name: "After Volume 6, where it is now" });
    expect(here.getAttribute("aria-disabled")).toBe("true");
    await user.click(screen.getByRole("button", { name: "After Volume 5" }));
    expect(await screen.findByText("Moved after Volume 5")).toBeTruthy();
    const move = sent.find((s) => s.method === "POST");
    expect(move?.body).toMatchObject({ story: after6[1]?.id, from: 6, to: 5 });
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText("Put back")).toBeTruthy();
    expect(sent.find((s) => s.path.endsWith("/undo"))?.body).toMatchObject({ undo });
  });

  it("moves to no volume, but not a story that waits in the queue", async () => {
    const sent = serve({
      "POST /api/v1/volumes/6/stories": saved("Moved to no volume", { undo }),
    });
    const { user } = open("/volumes/6");
    await user.click(
      await screen.findByRole("button", { name: "More for A Quiet Night Before the Voyage" }),
    );
    expect(
      screen.getByRole("button", { name: "Open the queue" }).getAttribute("aria-disabled"),
    ).toBeNull();
    await user.click(await screen.findByRole("button", { name: "Move" }));
    expect(screen.queryByRole("button", { name: "No volume" })).toBeNull();
    expect(screen.getByRole("button", { name: "After Volume 7" })).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "After Volume 7" })).toBeNull();
    });
    await user.click(screen.getByRole("button", { name: "More for The Glass Orchard" }));
    await user.click(await screen.findByRole("button", { name: "Move" }));
    await user.click(screen.getByRole("button", { name: "No volume" }));
    expect(await screen.findByText("Moved to no volume")).toBeTruthy();
    expect(sent.find((s) => s.method === "POST")?.body).toMatchObject({ from: 6, to: null });
  });

  it("says what another device did, without Undo, and shows the list as it is now", async () => {
    const words = "The Glass Orchard was moved to Volume 5 on another device.";
    const sent = serve({
      "POST /api/v1/volumes/6/stories": { status: 409, body: { title: words, status: 409 } },
    });
    const { user } = open("/volumes/6");
    await user.click(await screen.findByRole("button", { name: "More for The Glass Orchard" }));
    await user.click(await screen.findByRole("button", { name: "Move" }));
    await user.click(screen.getByRole("button", { name: "After Volume 4" }));
    expect(await screen.findByText(words)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(sent.filter((s) => s.path === "/api/v1/views/volumes/6").length).toBeGreaterThan(1);
  });

  it("finds a story to add, four at a time, with where it is now", async () => {
    const sent = serve({
      "POST /api/v1/volumes/6/stories": saved("Added after Volume 6", { undo }),
    });
    const { user } = open("/volumes/6");
    await user.click(await screen.findByRole("button", { name: "Add a story" }));
    const box = screen.getByRole("searchbox", { name: "Search your stories" });
    expect(document.activeElement).toBe(box);
    const found = () =>
      [...document.querySelectorAll(".vl-found")].map((f) => f.textContent).join(" | ");
    expect(document.querySelectorAll(".vl-found")).toHaveLength(4);
    await user.type(box, "zzz");
    expect(screen.getByText('No story matches "zzz".')).toBeTruthy();
    await user.clear(box);
    await user.type(box, "WINTER");
    expect(found()).toBe("Harbour in Winterno volume");
    await user.click(screen.getByRole("button", { name: "Add Harbour in Winter" }));
    expect(await screen.findByText("Added after Volume 6")).toBeTruthy();
    expect(sent.find((s) => s.method === "POST")?.body).toMatchObject({ from: null, to: 6 });
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("opens the menu and the search as sheets on the phone", async () => {
    phone();
    const { user } = open("/volumes/6");
    await user.click(await screen.findByRole("button", { name: "More for The Glass Orchard" }));
    const menu = await screen.findByRole("dialog", { name: "The Glass Orchard" });
    await user.click(within(menu).getByRole("button", { name: "Move" }));
    expect(within(menu).getByText("Move it after volume…")).toBeTruthy();
    await user.click(within(menu).getByRole("button", { name: "Close the sheet" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await user.click(screen.getByRole("button", { name: "Add a story" }));
    expect(await screen.findByRole("dialog", { name: "Add a story after Volume 6" })).toBeTruthy();
  });
});

describe("a volume's cover", () => {
  const more = async (user: ReturnType<typeof userEvent.setup>, name = "Volume 6") => {
    await user.click(await screen.findByRole("button", { name: `More for ${name}` }));
    await user.click(await screen.findByRole("button", { name: "Change cover" }));
  };
  const picture = { shown: true, image: "/api/v1/media/files/f1" };
  const link = "https://pictures.test/a.jpg";

  it("comes off, with Undo that puts the old one back", async () => {
    const sent = serve({
      "GET /api/v1/views/volumes/6": { status: 200, body: { ...volume6, cover: picture } },
      "PUT /api/v1/volumes/6/cover": saved("Cover removed", { coverBefore: { file: "f1" } }),
    });
    const { user } = open("/volumes/6");
    await more(user);
    await user.click(screen.getByRole("button", { name: "Remove cover" }));
    await screen.findByText("Cover removed");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(sent.filter((s) => s.method === "PUT").map((s) => s.body)).toMatchObject([
        { file: null },
        { file: "f1" },
      ]);
    });
  });

  it.each([
    ["the laptop", false],
    ["the phone", true],
  ])("is set from a link, on %s, with what is wrong beside the field", async (_, small) => {
    if (small) phone();
    const words = "That link doesn't open a JPEG, PNG or WebP picture.";
    const replies: Replies = {
      "POST /api/v1/media/links": { status: 422, body: { detail: words } },
      "PUT /api/v1/volumes/6/cover": saved("Cover set", { coverBefore: { file: null } }),
    };
    const sent = serve(replies);
    const { user } = open("/volumes/6");
    await more(user);
    expect(screen.queryByRole("button", { name: "Remove cover" })).toBeNull(); // it has none
    await user.click(screen.getByRole("button", { name: "From a link" }));
    const form = within(await screen.findByRole("dialog", { name: "Cover from a link" }));
    await user.type(form.getByRole("textbox", { name: "Link to a picture" }), link);
    await user.click(form.getByRole("button", { name: "Set cover" }));
    await form.findByText(words);
    expect(sent.some((s) => s.method === "PUT")).toBe(false);
    vi.unstubAllGlobals();
    if (small) phone();
    const again = serve({
      ...replies,
      "POST /api/v1/media/links": { status: 200, body: { file: "f9" } },
    });
    await user.click(form.getByRole("button", { name: "Set cover" }));
    await screen.findByText("Cover set");
    expect(again.find((s) => s.method === "PUT")?.body).toMatchObject({ file: "f9" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("says why a picture from the device is refused, and changes nothing", async () => {
    const sent = serve({
      "POST /api/v1/media/uploads": { status: 422, body: { detail: "That picture is too big." } },
    });
    const { user } = open("/volumes/6");
    await more(user);
    await user.click(screen.getByRole("button", { name: "Set cover" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.upload(
      screen.getByTestId("cover-picker"),
      new File(["x"], "cover.png", { type: "image/png" }),
    );
    await screen.findByText("That picture is too big.");
    expect(sent.some((s) => s.method === "PUT")).toBe(false);
  });

  it("is there for the next volume, and for none whose cover is hidden", async () => {
    serve({
      "GET /api/v1/views/volumes/8": {
        status: 200,
        body: { ...volume8, cover: { shown: false, placeholder: "Vol. 8" } },
      },
    });
    const { router, user } = open("/volumes/7");
    await more(user, "Volume 7");
    await router.navigate({ to: "/volumes/$number", params: { number: "8" } });
    await heading("Volume 8");
    expect(screen.queryByRole("button", { name: "More for Volume 8" })).toBeNull();
  });
});

describe("a volume's own values", () => {
  it("saves only what changed, with what the form opened with", async () => {
    const sent = serve({ "PATCH /api/v1/volumes/6": saved("Volume 6 saved") });
    const { user } = open("/volumes/6");
    await user.click(await screen.findByRole("button", { name: /^More details/ }));
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const edition = await screen.findByRole("textbox", { name: "Edition" });
    await user.clear(edition);
    await user.type(edition, "Hardback");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Volume 6 saved")).toBeTruthy();
    expect(sent.find((s) => s.method === "PATCH")?.body).toMatchObject({
      start: { edition: "Paperback, 2nd printing" },
      values: { edition: "Hardback" },
    });
    expect(
      Object.keys((sent.find((s) => s.method === "PATCH")?.body as { values: object }).values),
    ).toEqual(["edition"]);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("keeps the form open with the server's reason beside the field", async () => {
    const message =
      "You finished Volume 6 on page 256. With more pages it would be unfinished again.";
    serve({
      "PATCH /api/v1/volumes/6": {
        status: 422,
        body: {
          title: "x",
          status: 422,
          errors: [{ field: "pages", code: "out_of_range", message }],
        },
      },
    });
    const { user } = open("/volumes/6");
    await user.click(await screen.findByRole("button", { name: /^More details/ }));
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const pages = await screen.findByRole("textbox", { name: "Pages" });
    await user.clear(pages);
    await user.type(pages, "300");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(pages.getAttribute("aria-invalid")).toBe("true");
  });
});

describe("the next volume, and one not reached", () => {
  it("is an invitation with its place in the queue and a field for the pages", async () => {
    const known = { ...volume7, pages: "250 pages", edit: { ...volume7.edit, pages: "250" } };
    const sent = serve({
      "PATCH /api/v1/volumes/7": { status: 200, body: { message: "Saved", volume: known } },
    });
    const { user } = open("/volumes/7");
    await heading("Volume 7 is next");
    expect(screen.getByText("#4 in your Reading Queue")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Chapters" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add a story" })).toBeNull();
    expect(document.querySelector(".vl-page .vl-cover")).toBeNull();
    await user.type(screen.getByRole("textbox", { name: "Pages" }), "250{Enter}");
    expect(await screen.findByText("Saved")).toBeTruthy();
    expect(sent.find((s) => s.method === "PATCH")?.body).toMatchObject({
      start: { pages: "" },
      values: { pages: "250" },
    });
    cleanup();
    serve({ "GET /api/v1/views/volumes/7": { status: 200, body: known } });
    const again = open("/volumes/7");
    expect(await screen.findByText("250 pages")).toBeTruthy();
    await again.user.click(screen.getByRole("button", { name: "Change" }));
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Pages" }).value).toBe("250");
  });

  it("says only its number, and can be added to the queue with Undo", async () => {
    const queued = { ...volume8, queue: { words: "#12 in your Reading Queue" } };
    const sent = serve({
      "PUT /api/v1/volumes/8/queue": {
        status: 200,
        body: { message: "Added to your queue", volume: queued },
      },
    });
    const { user } = open("/volumes/8");
    await heading("Volume 8");
    await drawn();
    expect(screen.getByText("Not reached yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Log reading" })).toBeNull();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Add to queue" }));
    expect(await screen.findByText("Added to your queue")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(sent.filter((s) => s.method === "PUT")).toHaveLength(2);
    });
    expect(
      sent.filter((s) => s.method === "PUT").map((s) => (s.body as { queued: boolean }).queued),
    ).toEqual([true, false]);
  });

  it("is the app's Page not found for a volume that isn't there", async () => {
    open("/volumes/31");
    await heading("Page not found");
    cleanup();
    const sent = serve();
    open("/volumes/last");
    await heading("Page not found");
    expect(sent.some((s) => s.path.includes("/views/volumes"))).toBe(false);
  });

  it("offline, opens the kept copy with every change unavailable", async () => {
    open("/volumes/6");
    await heading("Volume 6");
    await drawn();
    cleanup();
    serve({ "GET /api/v1/views/volumes/6": "offline", "GET /api/v1/views/volumes/5": "offline" });
    const { user } = open("/volumes/6");
    await heading("Volume 6");
    await drawn();
    expect(screen.getAllByText(/^As of /).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Add a story" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    await user.click(screen.getByRole("button", { name: "More for The Glass Orchard" }));
    expect(
      (await screen.findByRole("button", { name: /^Move/ })).getAttribute("aria-disabled"),
    ).toBe("true");
    cleanup();
    open("/volumes/5");
    expect((await screen.findByRole("alert")).textContent).toContain(
      "This volume isn’t saved on this device",
    );
  });
});
