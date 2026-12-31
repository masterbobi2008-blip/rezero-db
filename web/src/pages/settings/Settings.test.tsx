import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropAllViews } from "../../api/kept";
import { snackbar } from "../../components/Snackbar";
import { routeTree } from "../../routeTree.gen";
import { fakeServer, type Sent } from "../../test-server";
import { sampleView } from "../side-content/fixture";
import { forgetVisit } from "../names/visit";
import { backups, oldBackupLine, pulls, sheets } from "./fixture";

// Settings (phase 68): the rooms, what the account keeps and what this device keeps, on a made-up
// server.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

const settings = {
  version: 4,
  listDensity: "comfortable",
  showAllCovers: false,
  englishVolumes: 30,
};
const rubric = { code: "v3", name: "Made-up Index", stamp: "s1", since: "2026-06-14" };
const view = { settings, englishLowest: 6, englishMost: 46, rubric };
const picture = "/api/v1/media/files/made-up/thumb";
const spines = [
  { number: 1, stored: true, reached: true, image: picture },
  { number: 2, stored: false, reached: true },
  { number: 8, stored: false, reached: false },
  { number: 9, stored: true, reached: false },
];
type Replies = Parameters<typeof fakeServer>[0];
const phone = "(max-width: 700px)";

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(async () => {
  cleanup();
  snackbar.clear();
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.style.fontSize = "";
  delete document.documentElement.dataset.motion;
  forgetVisit();
  Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  vi.unstubAllGlobals();
  await dropAllViews();
});

function open(path: string, replies: Replies = {}, { narrow = false } = {}) {
  if (narrow) {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === phone,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  }
  const all: Replies = {
    "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
    "GET /api/v1/views/settings": { status: 200, body: view },
    "GET /api/v1/views/spines": { status: 200, body: { volumes: spines } },
    "GET /api/v1/views/side-content": { status: 200, body: sampleView },
    "GET /api/v1/sheet": { status: 200, body: sheets.none },
    "GET /api/v1/backups": { status: 200, body: backups.none },
    ...replies,
  };
  const sent = fakeServer(all);
  // The store is asked with an address, not a Request like the API's client.
  const ask = globalThis.fetch;
  vi.stubGlobal("fetch", (input: Request | string, init?: RequestInit) =>
    ask(typeof input === "string" ? new Request(input, { ...init, body: '"bytes"' }) : input),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    context: { queryClient: client },
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  const patches = () => sent.filter((s) => s.method === "PATCH").map((s) => s.body);
  return { replies: all, sent, patches, router, user: userEvent.setup() };
}

/** What a save answers once the server has it. */
const stored = (change: object, version = 5) => ({
  status: 200,
  body: { ...settings, ...change, version },
});
/** What the page is told when it asks again after a save. */
const nowStored = (replies: Replies, change: object, version = 5) => {
  replies["GET /api/v1/views/settings"] = {
    status: 200,
    body: { ...view, settings: { ...settings, ...change, version } },
  };
};
const radio = (group: string, name: string) =>
  within(screen.getByRole("radiogroup", { name: group })).getByRole<HTMLInputElement>("radio", {
    name,
  });
/** The settings of the account can be changed once they are there. */
const ready = async (group: string, name: string) => {
  await screen.findByRole("radiogroup", { name: group });
  await waitFor(() => {
    expect(radio(group, name).disabled).toBe(false);
  });
};

describe("The rooms", () => {
  it("open on Display on the laptop, and every room is a step", async () => {
    const { router, user } = open("/settings");
    await screen.findByRole("heading", { name: "Settings", level: 1 });
    screen.getByRole("heading", { name: "Display", level: 2 });
    const list = screen.getByRole("navigation", { name: "Settings" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((l) => l.textContent.trim()),
    ).toEqual([
      "Display",
      "Reading",
      "Rubric",
      "Covers and spines",
      "Google Sheet",
      "Backups",
      "How the app is doing",
      "Account",
      "What’s new New",
      "About and credits",
    ]);
    // What isn't built yet can't be pressed.
    expect(within(list).getByRole("link", { name: "Display" }).getAttribute("aria-current")).toBe(
      "page",
    );
    await user.click(within(list).getByRole("link", { name: "Reading" }));
    const heading = await screen.findByRole("heading", { name: "Reading", level: 2 });
    await waitFor(() => {
      expect(document.activeElement).toBe(heading);
    });
    expect(router.state.location.pathname).toBe("/settings/reading");
    expect(document.title).toBe("Reading · Settings · Re:Zero DB");
    router.history.back();
    await screen.findByRole("heading", { name: "Display", level: 2 });
  });

  it("are pages of their own on the phone, with a way back", async () => {
    const { router, user } = open("/settings", {}, { narrow: true });
    await screen.findByRole("heading", { name: "Settings", level: 1 });
    expect(screen.queryByRole("heading", { name: "Display" })).toBeNull();
    await user.click(screen.getByRole("link", { name: "About and credits" }));
    await screen.findByRole("heading", { name: "About and credits", level: 1 });
    expect(screen.getByText(__APP_VERSION__)).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Settings" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Settings" }));
    await screen.findByRole("heading", { name: "Settings", level: 1 });
    expect(router.history.location.state.__TSR_index).toBe(0);
  });

  it("say when a room isn't there", async () => {
    open("/settings/nowhere");
    await screen.findByRole("heading", { name: "Page not found" });
  });
});

describe("What the account keeps", () => {
  it("saves the row density at once and says so", async () => {
    const { replies, patches, user } = open("/settings/display", {
      "PATCH /api/v1/settings": stored({ listDensity: "compact" }),
    });
    await ready("Row density", "Compact");
    nowStored(replies, { listDensity: "compact" });
    expect(radio("Row density", "Comfortable").checked).toBe(true);
    await user.click(radio("Row density", "Compact"));
    await screen.findByText("Saved");
    expect(radio("Row density", "Compact").checked).toBe(true);
    expect(patches()).toEqual([{ baseVersion: 4, listDensity: "compact" }]);
  });

  it("gives the stored value back when a save fails, and tries again when asked", async () => {
    const { replies, user } = open("/settings/display", {
      "PATCH /api/v1/settings": { status: 500, body: { title: "x", status: 500 } },
    });
    await ready("Row density", "Compact");
    await user.click(radio("Row density", "Compact"));
    const failed = await screen.findByRole("alert");
    expect(failed.textContent).toContain("Couldn’t save");
    expect(radio("Row density", "Comfortable").checked).toBe(true);
    replies["PATCH /api/v1/settings"] = stored({ listDensity: "compact" });
    nowStored(replies, { listDensity: "compact" });
    await user.click(within(failed).getByRole("button", { name: "Try again" }));
    await screen.findByText("Saved");
    expect(radio("Row density", "Compact").checked).toBe(true);
  });

  it("asks which value counts when another device changed the same setting", async () => {
    const { replies, patches, user } = open("/settings/reading", {
      "PATCH /api/v1/settings": {
        status: 409,
        body: { currentVersion: 9, current: { ...settings, version: 9, englishVolumes: 32 } },
      },
    });
    const more = await screen.findByRole("button", { name: "One more" });
    await waitFor(() => {
      expect(more.getAttribute("data-disabled")).toBeNull();
    });
    await user.click(more);
    await screen.findByText("This was changed on another device. It says 32 there.");
    replies["PATCH /api/v1/settings"] = stored({ englishVolumes: 31 }, 10);
    await user.click(screen.getByRole("button", { name: "Keep 31" }));
    await screen.findByText("Saved");
    expect(patches()).toEqual([
      { baseVersion: 4, englishVolumes: 31 },
      { baseVersion: 9, englishVolumes: 31 },
    ]);
    expect(screen.queryByText(/changed on another device/)).toBeNull();
  });

  it("never goes below the volume he is reading", async () => {
    const low = { ...view, settings: { ...settings, englishVolumes: 6 } };
    const { patches, user } = open("/settings/reading", {
      "GET /api/v1/views/settings": { status: 200, body: low },
    });
    const fewer = await screen.findByRole("button", { name: "One fewer" });
    await waitFor(() => {
      expect(fewer.getAttribute("aria-disabled")).toBe("true");
    });
    await user.click(fewer);
    expect(patches()).toEqual([]);
  });

  it("takes a date for the Current version, and says what is wrong with one", async () => {
    const path = "PUT /api/v1/rubric/versions/v3/since";
    const { replies, sent, user } = open("/settings/rubric", {
      [path]: {
        status: 422,
        body: {
          title: "x",
          status: 422,
          errors: [
            { field: "since", code: "after_today", message: "This date can’t be after today." },
          ],
        },
      },
    });
    const field = await screen.findByLabelText<HTMLInputElement>("v3 is Current since");
    expect(field.value).toBe("2026-06-14");
    await user.clear(field);
    await user.tab();
    await screen.findByText("Type a date, for example 28 Nov 2026.");
    expect(sent.some((s) => s.method === "PUT")).toBe(false);
    await user.type(field, "2027-01-02");
    await user.tab();
    await screen.findByText("This date can’t be after today.");
    expect(field.getAttribute("aria-invalid")).toBe("true");
    replies[path] = { status: 200, body: { code: "v3", message: "Saved" } };
    replies["GET /api/v1/views/settings"] = {
      status: 200,
      body: { ...view, rubric: { ...rubric, stamp: "s2", since: "2026-07-01" } },
    };
    await user.clear(field);
    await user.type(field, "2026-07-01{Enter}");
    await screen.findByText("Saved");
    expect(sent.filter((s) => s.method === "PUT").at(-1)?.body).toMatchObject({
      stamp: "s1",
      since: "2026-07-01",
    });
    expect(field.value).toBe("2026-07-01");
  });

  it("asks before it shows all covers, and doesn't when it hides them again", async () => {
    const { replies, patches, user } = open("/settings/covers", {
      "PATCH /api/v1/settings": stored({ showAllCovers: true }),
    });
    const covers = await screen.findByRole<HTMLInputElement>("switch", { name: "Show all covers" });
    await waitFor(() => {
      expect(covers.disabled).toBe(false);
    });
    await user.click(covers);
    let asked = await screen.findByRole("dialog", { name: "Show all covers?" });
    await user.click(within(asked).getByRole("button", { name: "Keep them hidden" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(patches()).toEqual([]);
    expect(covers.checked).toBe(false);
    await user.click(covers);
    asked = await screen.findByRole("dialog", { name: "Show all covers?" });
    nowStored(replies, { showAllCovers: true });
    await user.click(within(asked).getByRole("button", { name: "Show all covers" }));
    await screen.findByText("Saved");
    expect(covers.checked).toBe(true);
    replies["PATCH /api/v1/settings"] = stored({}, 6);
    nowStored(replies, {}, 6);
    await user.click(covers);
    await waitFor(() => {
      expect(covers.checked).toBe(false);
    });
    expect(patches()).toEqual([
      { baseVersion: 4, showAllCovers: true },
      { baseVersion: 5, showAllCovers: false },
    ]);
  });
});

describe("What this device keeps", () => {
  it("works when the server's part can't be loaded", async () => {
    const { user } = open("/settings/display", {
      "GET /api/v1/views/settings": {
        status: 500,
        body: { title: "x", status: 500, errorId: "E-7K2MQD" },
      },
    });
    await screen.findByText("Couldn’t load your settings");
    screen.getByText("Error ID: E-7K2MQD");
    expect(radio("Row density", "Compact").disabled).toBe(true);
    await user.click(radio("How much moves", "Off"));
    expect(localStorage.getItem("rezero.motion")).toBe("off");
    await user.click(radio("The app opens on", "Daily Log"));
    expect(localStorage.getItem("rezero.start")).toBe("/daily-log");
  });

  it("shows a text size in the sample first, and everywhere once Display is left", async () => {
    const { user } = open("/settings/display");
    await screen.findByRole("radiogroup", { name: "Text size" });
    await user.click(radio("Text size", "130%"));
    const sample = screen.getByText("The Borrowed Umbrella").closest("ul");
    expect(sample?.style.fontSize).toBe("130%");
    expect(document.documentElement.style.fontSize).toBe("");
    await user.click(screen.getByRole("link", { name: "About and credits" }));
    await screen.findByRole("heading", { name: "About and credits", level: 2 });
    expect(document.documentElement.style.fontSize).toBe("130%");
  });

  it("says in the bubble where a setting holds", async () => {
    const { user } = open("/settings/display");
    await user.click(await screen.findByRole("button", { name: "What Text size does" }));
    const bubble = await screen.findByRole("dialog", { name: "Text size" });
    within(bubble).getByText("Makes all words larger or smaller. Holds only on this device.");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "What Row density does" }));
    await screen.findByText(
      /same setting as the button on the lists\. Holds on all your devices\./,
    );
  });
});

describe("The shelf", () => {
  const uploads: Replies = {
    "POST /api/v1/media/uploads": {
      status: 200,
      body: { id: "ticket", url: "https://store.test/up", headers: {} },
    },
    "PUT /up": { status: 200 },
    "POST /api/v1/media/uploads/ticket/finish": { status: 200, body: { file: "the-file" } },
  };
  const choose = async (user: ReturnType<typeof userEvent.setup>) => {
    const input = document.querySelector<HTMLInputElement>("input[type=file]");
    if (input === null) throw new Error("no file picker");
    await user.upload(input, new File(["bytes"], "a.png", { type: "image/png" }));
  };

  it("adds a picture to the volume that is chosen", async () => {
    const { sent, user } = open("/settings/covers", {
      ...uploads,
      "PUT /api/v1/volumes/2/spine": { status: 204 },
    });
    // The last one reached is chosen at first.
    const book = await screen.findByRole("button", { name: "Volume 2, no picture yet" });
    expect(book.getAttribute("aria-pressed")).toBe("true");
    screen.getByRole("button", { name: "Add picture" });
    await choose(user);
    await screen.findByText("Picture of Volume 2 added");
    expect(sent.find((s) => s.path === "/api/v1/volumes/2/spine")?.body).toEqual({
      file: "the-file",
    });
  });

  it("says the server's words when a picture is refused", async () => {
    const { user } = open("/settings/covers?volume=1", {
      ...uploads,
      "POST /api/v1/media/uploads/ticket/finish": {
        status: 422,
        body: { detail: "This picture is too small. Choose a larger one." },
      },
    });
    await screen.findByRole("button", { name: "Replace picture" });
    await choose(user);
    await screen.findByText("This picture is too small. Choose a larger one.");
  });

  it("removes one at once and puts it back with Undo", async () => {
    const { sent, user } = open("/settings/covers?volume=1", {
      "DELETE /api/v1/volumes/1/spine": { status: 204 },
      "POST /api/v1/volumes/1/spine/restore": { status: 204 },
    });
    await user.click(await screen.findByRole("button", { name: "Remove" }));
    await screen.findByText("Picture of Volume 1 removed");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(sent.some((s) => s.path === "/api/v1/volumes/1/spine/restore")).toBe(true);
    });
  });

  it("is one stop for the keyboard, and the arrows move along it", async () => {
    const { router, user } = open("/settings/covers");
    const two = await screen.findByRole("button", { name: "Volume 2, no picture yet" });
    const one = screen.getByRole("button", { name: "Volume 1, with its picture" });
    expect([one.tabIndex, two.tabIndex]).toEqual([-1, 0]);
    two.focus();
    await user.keyboard("{ArrowLeft}{Enter}");
    expect(document.activeElement).toBe(one);
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ volume: 1 });
    });
  });

  it("says only that a picture is stored for a volume he hasn't reached", async () => {
    const { user } = open("/settings/covers");
    await user.click(await screen.findByRole("button", { name: "Show all 4 volumes" }));
    await user.click(screen.getByRole("button", { name: "Volume 9, picture stored" }));
    await screen.findByText("Picture stored");
    expect(document.querySelectorAll(".se-small img")).toHaveLength(0);
  });
});

describe("The Google Sheet", () => {
  const room = "/settings/sheet";
  const now = (view: object) => ({ status: 200, body: view });

  it("is linked by its address, and says why one can't be", async () => {
    const { replies, sent, user } = open(room, {
      "PUT /api/v1/sheet/link": {
        status: 422,
        body: {
          title: "x",
          status: 422,
          errors: [
            {
              field: "link",
              code: "refused",
              message: "This isn’t the address of a Google Sheet.",
            },
          ],
        },
      },
    });
    await screen.findByText("No sheet linked yet");
    expect(screen.queryByRole("switch")).toBeNull();
    expect(document.querySelector(".se-topline")).toBeNull(); // no line before there is a sheet
    await user.click(screen.getByRole("button", { name: "Link your sheet" }));
    const asked = await screen.findByRole("dialog", { name: "Link your sheet" });
    const field = within(asked).getByLabelText<HTMLInputElement>("Link to the sheet");
    within(asked).getByText("Share the sheet with this address, as Editor:");
    within(asked).getByText("made-up@example.com");
    const copy = within(asked).getByRole("button", { name: "Copy" });
    await user.click(copy);
    await within(asked).findByText("Copied");
    expect(await navigator.clipboard.readText()).toBe("made-up@example.com");
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("no"));
    await user.click(copy);
    await within(asked).findByText(/^Couldn’t copy it\./);
    const save = within(asked).getByRole("button", { name: "Link sheet" });
    await user.click(save);
    await within(asked).findByText("Paste the sheet’s address first.");
    expect(sent.some((s) => s.method === "PUT")).toBe(false);
    await user.type(field, "somewhere else");
    await user.click(save);
    await within(asked).findByText("This isn’t the address of a Google Sheet.");
    replies["PUT /api/v1/sheet/link"] = now(sheets.good);
    replies["GET /api/v1/sheet"] = now(sheets.good);
    await user.click(save);
    const title = await screen.findByText("Your sheet is up to date");
    await waitFor(() => {
      expect(document.activeElement).toBe(title);
    });
    expect(sent.filter((s) => s.method === "PUT").at(-1)?.body).toEqual({ link: "somewhere else" });
    await screen.findByRole("link", { name: /^Everything is all right/ });
  });

  it("pushes now, shows that it runs, and asks until it is done", async () => {
    const { replies, sent, user } = open(room, {
      "GET /api/v1/sheet": now(sheets.good),
      "POST /api/v1/sheet/push": now(sheets.pushing),
    });
    const push = await screen.findByRole("button", { name: "Push now" });
    replies["GET /api/v1/sheet"] = now(sheets.pushing);
    await user.click(push);
    await screen.findByText("Writing to your sheet…");
    expect(push.getAttribute("aria-disabled")).toBe("true");
    await user.click(push);
    expect(sent.filter((s) => s.method === "POST")).toHaveLength(1);
    replies["GET /api/v1/sheet"] = now(sheets.good);
    await screen.findByText("Your sheet is up to date");
    expect(push.getAttribute("aria-disabled")).toBeNull();
  });

  it("says when a push couldn't be started", async () => {
    const { user } = open(room, {
      "GET /api/v1/sheet": now(sheets.good),
      "POST /api/v1/sheet/push": { status: 500, body: { title: "x", status: 500 } },
    });
    await user.click(await screen.findByRole("button", { name: "Push now" }));
    await screen.findByText("Couldn’t start it. Check your connection and try again.");
  });

  it("turns the push after each save off", async () => {
    const { replies, patches, user } = open(room, {
      "GET /api/v1/sheet": now(sheets.good),
      "PATCH /api/v1/sheet": now({ ...sheets.good, pushAfterSave: false }),
    });
    const push = await screen.findByRole<HTMLInputElement>("switch", {
      name: "Push after each save",
    });
    expect(push.checked).toBe(true);
    replies["GET /api/v1/sheet"] = now({ ...sheets.good, pushAfterSave: false });
    await user.click(push);
    await screen.findByText("Saved");
    expect(push.checked).toBe(false);
    expect(patches()).toEqual([{ pushAfterSave: false }]);
  });

  it("says what is wrong, on top too, and leads to it from there", async () => {
    const { user } = open("/settings", { "GET /api/v1/sheet": now(sheets.behind) });
    await user.click(await screen.findByRole("link", { name: /^Your sheet is behind/ }));
    await screen.findByRole("heading", { name: "Google Sheet", level: 2 });
    await screen.findByText(sheets.behind.text);
    screen.getByText("Error ID: E-7K2M4P");
  });

  it("offers another link when the app may no longer open it", async () => {
    const { user } = open(room, { "GET /api/v1/sheet": now(sheets.lost) });
    await user.click(await screen.findByRole("button", { name: "Change the link" }));
    const asked = await screen.findByRole("dialog", { name: "Your sheet" });
    within(asked).getByText("Now linked: Made-up sheet (gen 2 test)");
    within(asked).getByRole("button", { name: "Save link" });
  });

  it("has a plate with its last push and today's failure, which leads into the log", async () => {
    const { router, user } = open("/settings/app", {
      "GET /api/v1/sheet": now(sheets.behind),
      "GET /api/v1/app-log": { status: 200, body: { days: [] } },
    });
    await screen.findByRole("heading", { name: "Push", level: 3 });
    await screen.findByText("Yesterday at 21:38");
    // Pull has its own beside it, with a failure of its own.
    const pull = screen.getByRole("region", { name: "Pull" });
    within(pull).getByText("Not pulled yet");
    within(pull).getByRole("link", { name: "20:50 failed, E-4M8RTD" });
    await user.click(screen.getByRole("link", { name: "20:52 failed, E-7K2M4P" }));
    await screen.findByRole("heading", { name: "Log", level: 1 });
    expect(router.state.location.search).toEqual({ open: "E-7K2M4P" });
  });
});

describe("Backups", () => {
  const room = "/settings/backups";
  const now = (view: object) => ({ status: 200, body: view });
  const list = () => screen.getByRole("list", { name: "Your backups" });

  it("says that they aren't set up, with nothing to press but the download", async () => {
    open(room);
    await screen.findByText("Backups aren’t set up yet");
    expect(screen.queryByRole("button", { name: "Back up now" })).toBeNull();
    expect(screen.queryByRole("list", { name: "Your backups" })).toBeNull();
    screen.getByRole("button", { name: "Download everything" });
  });

  it("makes one now, shows that it runs, and asks until it is done", async () => {
    const { replies, sent, user } = open(room, {
      "GET /api/v1/backups": now(backups.empty),
      "POST /api/v1/backups": now(backups.running),
    });
    const button = await screen.findByRole("button", { name: "Back up now" });
    replies["GET /api/v1/backups"] = now(backups.running);
    await user.click(button);
    await screen.findByText("Backing up…");
    // Pressed again it stays where it is and starts nothing.
    await user.click(screen.getByRole("button", { name: "Back up now" }));
    expect(sent.filter((s) => s.method === "POST" && s.path.endsWith("/backups"))).toHaveLength(1);
    const lines = () => sent.filter((s) => s.path.endsWith("/sheet")).length;
    const before = lines();
    replies["GET /api/v1/backups"] = now(backups.good);
    await screen.findByText("Your data is backed up");
    screen.getByText("On your laptop since 30 Dec 2026, 20:14");
    // The line at the top of Settings is asked for again.
    await waitFor(() => {
      expect(lines()).toBeGreaterThan(before);
    });
  });

  it("shows four, and then all of them", async () => {
    const { user } = open(room, { "GET /api/v1/backups": now(backups.good) });
    await screen.findByText("Your data is backed up");
    expect(within(list()).getAllByRole("listitem")).toHaveLength(4);
    await user.click(screen.getByRole("button", { name: "Show all 6" }));
    expect(within(list()).getAllByRole("listitem")).toHaveLength(6);
    await user.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(within(list()).getAllByRole("listitem")).toHaveLength(4);
  });

  it("checks one, and says beside it what was found", async () => {
    const [first, second] = backups.checked.backups;
    const { replies, sent, user } = open(room, {
      "GET /api/v1/backups": now(backups.good),
      "POST /api/v1/backups/b1/check": now({ ...backups.good, backups: [first] }),
    });
    const press = async () => {
      await user.click(await screen.findByRole("button", { name: "Backup of 30 Dec 2026, 01:06" }));
      await user.click(await screen.findByRole("menuitem", { name: "Check this backup" }));
    };
    replies["GET /api/v1/backups"] = now({ ...backups.good, backups: [first] });
    await press();
    await within(list()).findByText("Checking…");
    // It asks by itself until the check has ended.
    replies["GET /api/v1/backups"] = now({
      ...backups.good,
      backups: [{ ...first, check: second?.check }],
    });
    await within(list()).findByText("All right, checked today", undefined, { timeout: 4000 });
    expect(sent.filter((s) => s.path.endsWith("/b1/check"))).toHaveLength(1);
    replies["POST /api/v1/backups/b1/check"] = { status: 500, body: { title: "x", status: 500 } };
    await press();
    await screen.findByText("Couldn’t start the check. Check your connection and try again.");
  });

  it("says when one didn't work, and tries again", async () => {
    const { sent, user } = open(room, {
      "GET /api/v1/backups": now(backups.failed),
      "POST /api/v1/backups": { status: 500, body: { title: "x", status: 500 } },
    });
    await screen.findByText("The backup didn’t work");
    screen.getByText("Error ID: E-4M8RTD");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Couldn’t start it. Check your connection and try again.");
    expect(sent.some((s) => s.method === "POST" && s.path.endsWith("/backups"))).toBe(true);
  });

  it("can't be loaded, and says so", async () => {
    const { replies, user } = open(room, {
      "GET /api/v1/backups": {
        status: 500,
        body: { title: "x", status: 500, errorId: "E-7K2M4P" },
      },
    });
    await screen.findByText("Couldn’t load your backups");
    screen.getByText("Error ID: E-7K2M4P");
    replies["GET /api/v1/backups"] = now(backups.good);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Your data is backed up");
  });

  it("downloads everything as Excel or JSON, named after the day", async () => {
    const made = vi.fn(() => "blob:made-up");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: made, revokeObjectURL: vi.fn() }));
    const files: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      files.push(this.download);
    });
    const { replies, user } = open(room, {
      "GET /api/v1/backups": now(backups.good),
      "GET /api/v1/jobs/export/excel": now({ made: "up" }),
    });
    const press = async (format: string) => {
      await user.click(await screen.findByRole("button", { name: "Download everything" }));
      await user.click(await screen.findByRole("menuitem", { name: format }));
    };
    await press("Excel");
    await waitFor(() => {
      expect(files).toHaveLength(1);
    });
    expect(files[0]).toMatch(/^rezero-db-\d{4}-\d\d-\d\d\.xlsx$/);
    await press("JSON"); // the made-up server has none
    await screen.findByText("Couldn’t make the file. Check your connection and try again.");
    expect(files).toHaveLength(1);
    replies["GET /api/v1/jobs/export/json"] = now({ made: "up" });
    await press("JSON");
    await waitFor(() => {
      expect(files[1]).toMatch(/\.json$/);
    });
    expect(screen.queryByText(/^Couldn’t make the file/)).toBeNull();
    click.mockRestore();
  });

  it("is what the red line on top opens when the last one is old", async () => {
    const { user } = open("/settings", {
      "GET /api/v1/sheet": now({ ...sheets.good, line: oldBackupLine }),
      "GET /api/v1/backups": now(backups.old),
    });
    await user.click(await screen.findByRole("link", { name: /^Last backup 4 days ago/ }));
    await screen.findByRole("heading", { name: "Backups", level: 2 });
    await screen.findByText(backups.old.text);
  });

  it("has a plate before the sheet's two", async () => {
    open("/settings/app", { "GET /api/v1/backups": now(backups.failed) });
    const plate = await screen.findByRole("region", { name: "Backup" });
    await within(plate).findByText("1.2 MB, 5 backups kept");
    within(plate).getByRole("link", { name: "01:06 failed, E-4M8RTD" });
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Backup",
      "Push",
      "Pull",
    ]);
  });
});

describe("Pull from the sheet", () => {
  const page = "/settings/pull";
  const looks = "POST /api/v1/previews/sheet-pull";
  const takes = "POST /api/v1/sheet/pull";
  const now = (body: unknown) => ({ status: 200, body });
  const linked = { "GET /api/v1/sheet": now(sheets.good) };
  const box = (name: string | RegExp) => screen.findByRole<HTMLInputElement>("checkbox", { name });
  const took = (sent: Sent[]) =>
    sent.filter((s) => s.method === "POST" && s.path.endsWith("/sheet/pull")).map((s) => s.body);

  it("opens from the room, with the app and the sheet side by side and everything ticked", async () => {
    const { router, user } = open("/settings/sheet", { ...linked, [looks]: now(pulls.offers) });
    await screen.findByText("Last pull 12 Dec 2026, 18:05");
    await user.click(screen.getByRole("button", { name: "Pull from the sheet" }));
    await screen.findByRole("heading", { name: "Pull from the sheet", level: 1 });
    expect(router.state.location.pathname).toBe(page);
    await screen.findByText("3 changed ratings, 2 new rows, 1 row to link");
    const table = screen.getByRole("table");
    within(table).getByRole("columnheader", { name: "The app" });
    within(table).getByRole("columnheader", { name: "Your sheet" });
    const row = within(table).getByRole("row", { name: /^The Quiet Festival/ });
    within(row).getByRole("cell", { name: "World 1.75, was 1.25" });
    within(row).getByRole("img", { name: /^Score 6\.36/ });
    expect(within(row).getAllByRole("cell")).toHaveLength(10);
    within(table).getByRole("row", { name: /^The Visitor’s Book New row Not in the app/ });
    for (const tick of screen.getAllByRole<HTMLInputElement>("checkbox")) {
      expect(tick.checked).toBe(true);
    }
    screen.getByRole("button", { name: "Accept 6 changes" });
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await screen.findByText("Your sheet is up to date");
    expect(router.state.location.pathname).toBe("/settings/sheet");
  });

  it("takes only what is ticked, says what was left, and goes back to the room", async () => {
    const { router, sent, user } = open("/settings/sheet", {
      ...linked,
      [looks]: now(pulls.offers),
      [takes]: now({ taken: 5, again: 0, words: "5 changes taken from your sheet" }),
    });
    await user.click(await screen.findByRole("button", { name: "Pull from the sheet" }));
    const all = await box("All");
    await user.click(all);
    const none = screen.getByRole("button", { name: "Tick a change first" });
    expect(none.getAttribute("aria-disabled")).toBe("true");
    await user.click(none);
    expect(took(sent)).toEqual([]);
    await user.click(await box("The Quiet Festival"));
    expect(all.indeterminate).toBe(true);
    screen.getByRole("button", { name: "Accept 1 change" });
    await user.click(all); // half ticked: all of them again
    await user.click(await box(/^The Night Ferry/));
    await user.click(screen.getByRole("button", { name: "Accept 5 changes" }));
    await screen.findByText("5 changes taken from your sheet");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/settings/sheet");
    });
    expect(took(sent)).toEqual([
      expect.objectContaining({ take: ["p1", "p2", "p3", "p4", "p6"], leave: ["p5"] }),
    ]);
  });

  it("looks again when the sheet changed meanwhile, and says so", async () => {
    const { replies, router, user } = open(page, {
      ...linked,
      [looks]: now(pulls.offers),
      [takes]: now({
        taken: 5,
        again: 1,
        words: "5 changes taken. 1 changed meanwhile, look again.",
      }),
    });
    const accept = await screen.findByRole("button", { name: "Accept 6 changes" });
    const [first] = pulls.offers.offers;
    replies[looks] = now({ ...pulls.offers, summary: "1 changed rating", offers: [first] });
    await user.click(accept);
    await screen.findByText("5 changes taken. 1 changed meanwhile, look again.");
    await screen.findByText("1 changed rating");
    screen.getByRole("button", { name: "Accept 1 change" });
    expect(router.state.location.pathname).toBe(page);
  });

  it("keeps the ticks when nothing could be taken, and tries again with the same number", async () => {
    const { replies, sent, user } = open(page, {
      ...linked,
      [looks]: now(pulls.offers),
      [takes]: { status: 409, body: { title: "Google didn’t answer at 20:52.", status: 409 } },
    });
    await user.click(await box("The Quiet Festival"));
    const accept = screen.getByRole("button", { name: "Accept 5 changes" });
    await user.click(accept);
    expect((await screen.findByRole("alert")).textContent).toBe("Google didn’t answer at 20:52.");
    expect((await box("The Quiet Festival")).checked).toBe(false);
    replies[takes] = { status: 500, body: { title: "x", status: 500 } };
    await user.click(accept);
    await screen.findByText("Couldn’t take them. Check your connection and try again.");
    await user.click(accept);
    await waitFor(() => {
      expect(took(sent)).toHaveLength(3);
    });
    const ids = took(sent).map((body) => (body as { opId: string }).opId);
    expect(ids[1]).not.toBe(ids[0]); // the first was answered
    expect(ids[2]).toBe(ids[1]); // the second may have got through
  });

  it("says when there is nothing new, and why a row can’t be pulled", async () => {
    const { router, user } = open(page, {
      ...linked,
      [looks]: now({ ...pulls.unchanged, notPulled: pulls.offers.notPulled }),
    });
    await screen.findByRole("heading", { name: "Nothing new in your sheet", level: 2 });
    screen.getByText("Row 9. Craft holds words, not a number.");
    expect(screen.queryByText("One More Row")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Show all 6" }));
    screen.getByText("One More Row");
    await user.click(screen.getByRole("button", { name: "Back to Google Sheet" }));
    await screen.findByText("Your sheet is up to date");
    expect(router.state.location.pathname).toBe("/settings/sheet");
  });

  it("reads the sheet again after a failure", async () => {
    const { replies, user } = open(page, { ...linked, [looks]: now(pulls.failed) });
    await screen.findByText("Your sheet couldn’t be read");
    screen.getByText("Error ID: E-7K2M4P");
    replies[looks] = { status: 500, body: { title: "x", status: 500, errorId: "E-4M8RTD" } };
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Couldn’t look at your sheet");
    screen.getByText("Error ID: E-4M8RTD");
    replies[looks] = now(pulls.unlinked);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("No sheet linked yet");
  });

  it("puts the app over the sheet on the phone", async () => {
    open(page, { ...linked, [looks]: now(pulls.offers) }, { narrow: true });
    const table = await screen.findByRole("table", { name: "The Quiet Festival" });
    within(table).getByRole("columnheader", { name: "Character" });
    within(table).getByRole("row", { name: /^App 3\.89 1\.25/ });
    within(table).getByRole("row", { name: /^Sheet 3\.89 World 1\.75, was 1\.25/ });
    expect(screen.getAllByRole("table")).toHaveLength(6);
  });
});

describe("The log", () => {
  const line = { id: "a", time: "21:38", what: "Signed in", result: "Done", problem: false };
  const problem = {
    id: "b",
    time: "20:52",
    what: "Stats",
    result: "The app couldn’t answer",
    problem: true,
    errorId: "E-7K2M4P",
    details: [
      { label: "What", value: "Stats. The app couldn’t answer." },
      { label: "Error ID", value: "E-7K2M4P" },
    ],
  };
  const log = {
    days: [{ date: "2026-12-29", name: "Today", lines: [{ ...line, details: [] }, problem] }],
  };

  it("opens a problem under its line and keeps it in the address", async () => {
    const { router, user } = open("/settings/log", {
      "GET /api/v1/app-log": { status: 200, body: log },
    });
    await screen.findByRole("heading", { name: "Log", level: 1 });
    await screen.findByRole("heading", { name: "Today", level: 2 });
    const row = screen.getByRole("button", { name: /Stats.*E-7K2M4P/ });
    expect(row.getAttribute("aria-expanded")).toBe("false");
    await user.click(row);
    await screen.findByText("Stats. The app couldn’t answer.");
    expect(router.state.location.search).toEqual({ open: "E-7K2M4P" });
    expect(document.title).toBe("Log · Re:Zero DB");
  });

  it("says when nothing is found, and shows everything again", async () => {
    const { replies, router, user } = open("/settings/log?q=E-9XX2PQ&show=problems", {
      "GET /api/v1/app-log": { status: 200, body: { days: [] } },
    });
    await screen.findByText("Nothing in the last 30 days has “E-9XX2PQ” in it.");
    expect(screen.getByRole<HTMLInputElement>("switch", { name: "Only problems" }).checked).toBe(
      true,
    );
    replies["GET /api/v1/app-log"] = { status: 200, body: log };
    await user.click(screen.getByRole("button", { name: "Show everything" }));
    await screen.findByText("Signed in");
    expect(router.state.location.search).toEqual({});
    expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("");
  });

  it("leads back to the room it was opened from", async () => {
    const { router, user } = open("/settings/app", {
      "GET /api/v1/app-log": { status: 200, body: log },
    });
    await user.click(await screen.findByRole("link", { name: /^Open the log/ }));
    await user.click(await screen.findByRole("button", { name: "How the app is doing" }));
    await screen.findByRole("heading", { name: "How the app is doing", level: 2 });
    expect(router.history.location.state.__TSR_index).toBe(0);
  });
});

describe("The list's own density button", () => {
  it("is the same setting: it follows the account and changes it there", async () => {
    const { replies, patches, user } = open("/side-content", {
      "GET /api/v1/views/side-content": {
        status: 200,
        body: { ...sampleView, density: "compact" },
      },
      "PATCH /api/v1/settings": stored({ listDensity: "comfortable" }),
      "GET /api/v1/settings": { status: 200, body: { ...settings, listDensity: "compact" } },
    });
    const compact = await screen.findByRole("button", { name: "Compact" });
    await waitFor(() => {
      expect(compact.getAttribute("aria-pressed")).toBe("true");
    });
    replies["GET /api/v1/views/side-content"] = { status: 200, body: sampleView };
    await user.click(screen.getByRole("button", { name: "Comfortable" }));
    expect(compact.getAttribute("aria-pressed")).toBe("false");
    await waitFor(() => {
      expect(patches()).toEqual([{ baseVersion: 4, listDensity: "comfortable" }]);
    });
    await waitFor(() => {
      expect(localStorage.getItem("rezero.side.view")).toBe(""); // the device follows the account
    });
  });
});
