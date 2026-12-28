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
import * as madeStory from "../story/fixture";
import { volume6 } from "../volumes/fixture";
import {
  allTyped,
  differences,
  filledEditor,
  nothingTyped,
  storyEditor,
  twoProblems,
  volumeEditor,
} from "./fixture";
import type { Check } from "./model";
import { stayInEditor } from "./visit";

// The chapter map editor on a made-up stand-in for the server (phase 47), as Bobi's picks describe
// it: the fields, when a problem's sentence comes and goes, all in one line, the parts, a story's
// switch and books, saving, leaving, another device's change, and what shows when something is
// missing. The page counts nothing: every number here is the stand-in's.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

type Replies = Parameters<typeof fakeServer>[0];
const ok = (body: unknown) => ({ status: 200, body });
const view = "GET /api/v1/views/volumes/6/chapters";
const preview = "POST /api/v1/previews/volumes/6/chapters";
const save = "PUT /api/v1/volumes/6/chapters";
const story = madeStory.lantern;
const storyView = `GET /api/v1/views/stories/${story.id}/chapters`;
const storyPreview = `POST /api/v1/previews/stories/${story.id}/chapters`;
const storySave = `PUT /api/v1/side-stories/${story.id}/chapters`;

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(async () => {
  cleanup();
  snackbar.clear();
  stayInEditor();
  noteNetworkSuccess();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  await dropAllViews();
});

const phone = () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(max-width: 700px)",
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
};

/** Opens an address; the replies can be changed while the page is open. */
function open(address = "/volumes/6/chapters", more: Replies = {}) {
  const replies: Replies = {
    "GET /api/v1/session": ok({ name: "Reader", devices: [] }),
    "GET /api/v1/views/volumes/6": ok(volume6),
    [`GET /api/v1/views/stories/${story.id}`]: ok(madeStory.viewOf(story)),
    [view]: ok(volumeEditor),
    [preview]: ok({ check: nothingTyped }),
    [storyView]: ok(storyEditor),
    [storyPreview]: ok({ check: storyEditor.check }),
    ...more,
  };
  const sent = fakeServer(replies);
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
  const last = (request: string) =>
    sent.filter((s) => `${s.method} ${s.path}` === request).at(-1)?.body;
  return { router, user: userEvent.setup(), sent, replies, last };
}

/** The page has its answer: while it loads, its title is only for a screen reader. */
const title = (name = "Chapters of Volume 6") =>
  screen.findByText(name, { selector: ".ch-head h1" });
const field = (part: string) =>
  screen.getByRole<HTMLInputElement>("textbox", { name: `${part} starts on page` });
const fields = () => screen.getAllByRole<HTMLInputElement>("textbox", { name: / starts on page$/ });
const press = (name: string | RegExp) => screen.getByRole("button", { name });
const says = (check: Partial<Check>) => ok({ check: { ...allTyped, ...check } });

describe("the start pages", () => {
  it("opens on the first empty field, and shows the server's count and lengths", async () => {
    const { user, replies, last } = open();
    await title();
    expect(document.title).toBe("Chapters of Volume 6 · Re:Zero DB");
    expect(screen.getByText("0 of 6 start pages filled in")).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement).toBe(field("Prologue"));
    });
    replies[preview] = says({});
    // Only digits, four at most; Enter goes on to the next field, and from the last one to Save.
    await user.keyboard("p1x23456{Enter}");
    expect(field("Prologue").value).toBe("1234");
    expect(document.activeElement).toBe(field("Chapter 1"));
    expect(await screen.findByText("6 of 6 start pages filled in", { selector: "p" })).toBeTruthy();
    expect(screen.getByText("52 pages")).toBeTruthy();
    expect(last(preview)).toMatchObject({
      parts: [{ kind: "prologue", start: "1234" }, {}, {}, {}, {}, {}],
    });
    await user.click(field("Epilogue"));
    await user.keyboard("{Enter}");
    expect(document.activeElement).toBe(press("Save pages"));
  });

  it("says a problem when its field is left, and drops it as soon as the page is right", async () => {
    const { user, replies } = open(undefined, { [view]: ok(filledEditor) });
    await title();
    const wrong =
      "Chapter 2 starts on page 11, but Chapter 1 starts on page 13. Change one of them.";
    replies[preview] = ok({ check: twoProblems });
    // The Epilogue's page was there from the start, so its sentence shows at once.
    await user.clear(field("Chapter 2"));
    await user.type(field("Chapter 2"), "11");
    expect(await screen.findByText(/^The Epilogue starts on page 266/)).toBeTruthy();
    await user.tab();
    expect(screen.getByText(wrong)).toBeTruthy();
    expect(field("Chapter 2").getAttribute("aria-invalid")).toBe("true");
    expect(field("Chapter 2").getAttribute("aria-describedby")).toBe(
      screen.getByText(wrong).closest("p")?.id,
    );
    expect(screen.getByText("Fix 2 problems to save", { selector: "#ch-why span" })).toBeTruthy();
    expect(document.title).toMatch(/^Error: /);
    // Save is greyed, and leads to the first problem.
    expect(press("Save pages").getAttribute("aria-disabled")).toBe("true");
    await user.click(press("Save pages"));
    expect(document.activeElement).toBe(field("Chapter 2"));
    replies[preview] = says({});
    await user.type(field("Chapter 2"), "4");
    await waitFor(() => {
      expect(screen.queryByText(wrong)).toBeNull();
    });
    expect(press("Save pages").getAttribute("aria-disabled")).toBeNull();
  });

  it("waits with a new problem's sentence until the field is left", async () => {
    const { user, replies } = open();
    await title();
    replies[preview] = ok({ check: twoProblems });
    await user.type(field("Chapter 2"), "11");
    await waitFor(() => {
      expect(screen.getByText("6 of 6 start pages filled in", { selector: "p" })).toBeTruthy();
    });
    expect(screen.queryByText(/^Chapter 2 starts on page 11/)).toBeNull();
    await user.tab();
    expect(await screen.findByText(/^Chapter 2 starts on page 11/)).toBeTruthy();
  });

  it("fills in all of them from one line, or says why not", async () => {
    const { user, replies, last } = open();
    await title();
    await user.click(press("All in one line"));
    const line = screen.getByRole("textbox", { name: "Start pages in order" });
    expect(document.activeElement).toBe(line);
    replies[preview] = ok({
      check: nothingTyped,
      lineProblem: "7 numbers for 6 parts. Take one out or add a part.",
    });
    // Pasted over several lines, the pages stay apart.
    await user.paste("1\n13 65\r\n119, 177 239 240");
    await user.click(press("Fill in the pages"));
    expect(
      await screen.findByText("7 numbers for 6 parts. Take one out or add a part."),
    ).toBeTruthy();
    expect(last(preview)).toMatchObject({ line: "1 13 65 119, 177 239 240" });
    expect(fields().every((f) => f.value === "")).toBe(true);
    replies[preview] = ok({ check: allTyped, starts: ["1", "13", "65", "119", "177", "239"] });
    await user.click(press("Fill in the pages"));
    await waitFor(() => {
      expect(fields().map((f) => f.value)).toEqual(["1", "13", "65", "119", "177", "239"]);
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(press("All in one line"));
    });
  });
});

describe("the parts", () => {
  it("moves, removes and puts one back, with the cursor kept", async () => {
    const { user } = open(undefined, { [view]: ok(filledEditor) });
    await title();
    await user.click(press("More for Chapter 2"));
    await user.click(press("Move up"));
    expect(fields().map((f) => f.value)).toEqual(["1", "65", "13", "119", "177", "239"]);
    // The server's check numbers the parts anew, so the moved one is Chapter 1 now; its removal
    // says that name.
    await waitFor(() => {
      expect(document.activeElement).toBe(press("More for Chapter 1"));
    });
    await user.click(press("More for Chapter 1"));
    await user.click(press("Remove part"));
    expect(fields()).toHaveLength(5);
    expect(await screen.findByText("Chapter 1 removed")).toBeTruthy();
    await user.click(press("Undo"));
    expect(fields().map((f) => f.value)).toEqual(["1", "65", "13", "119", "177", "239"]);
    // The first part can't go higher, nor the last lower.
    await user.click(press("More for Prologue"));
    expect(press("Move up").getAttribute("aria-disabled")).toBe("true");
  });

  it("changes a name in its row, and says nothing about a title that may not show", async () => {
    const parts = filledEditor.parts.map((p, i) => (i === 3 ? { ...p, title: undefined } : p));
    const { user, last } = open(undefined, { [view]: ok({ ...filledEditor, parts }) });
    await title();
    expect(screen.queryByText("A Bargain in the Rain")).toBeNull();
    await user.click(press("More for Chapter 3"));
    await user.click(press("Edit name"));
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Title" }).value).toBe("");
    const number = screen.getByRole<HTMLInputElement>("textbox", { name: "Number" });
    await user.clear(number);
    await user.type(number, "7");
    await user.click(press("Done"));
    await waitFor(() => {
      expect(last(preview)).toBeDefined();
    });
    // The title is left out of what is sent, so the server keeps its own.
    const sent = last(preview) as { parts: Record<string, unknown>[] };
    expect(sent.parts[3]).toEqual({ id: "part-3", kind: "chapter", number: "7", start: "119" });
  });

  it("adds a part where the server says, ready to be named", async () => {
    const { user } = open(undefined, { [view]: ok(filledEditor) });
    await title();
    await user.click(press("Add a part"));
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Number" }).value).toBe("5");
    await user.type(screen.getByRole("textbox", { name: "Title" }), "A New Lantern");
    await user.click(press("Done"));
    // Before the Epilogue, with the cursor in its page.
    expect(fields().map((f) => f.value)).toEqual(["1", "13", "65", "119", "177", "", "239"]);
    expect(screen.getByText("A New Lantern")).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement).toBe(fields()[5]);
    });
  });

  it("opens a part's menu and name in sheets on the phone, and leaves the keyboard closed", async () => {
    phone();
    const { user } = open();
    await title();
    expect(document.activeElement?.tagName).not.toBe("INPUT");
    await user.click(press("More for Chapter 1"));
    const menu = await screen.findByRole("dialog", { name: "Chapter 1" });
    await user.click(within(menu).getByRole("button", { name: "Edit name" }));
    expect(await screen.findByRole("dialog", { name: "Edit Chapter 1" })).toBeTruthy();
  });

  it("offers the first part when there is none", async () => {
    const { user } = open(undefined, {
      [view]: ok({
        ...volumeEditor,
        parts: [],
        check: {
          count: "No parts yet",
          short: "0 parts",
          rows: [],
          canSave: true,
          leaving: "",
          next: { at: 0, part: { kind: "prologue", start: "" } },
        },
      }),
    });
    await title();
    expect(screen.getByText("Add the parts and the pages they start on.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "All in one line" })).toBeNull();
    await user.click(press("Add a part"));
    await user.click(press("Done"));
    expect(fields()).toHaveLength(1);
  });
});

describe("a side story", () => {
  const address = `/side-content/${story.id}/chapters`;

  it("greys the list out until its chapters are tracked", async () => {
    const { user, last, replies } = open(address);
    await title("Chapters of The Lantern Keeper's Long Night");
    const track = screen.getByRole("switch", { name: "Track chapters" });
    expect(track.getAttribute("aria-checked")).toBe("false");
    expect(fields().every((f) => f.disabled)).toBe(true);
    await user.click(track);
    expect(fields().every((f) => !f.disabled)).toBe(true);
    replies[storySave] = ok({ message: "Pages saved" });
    await user.click(press("Save pages"));
    await waitFor(() => {
      expect(last(storySave)).toMatchObject({ version: "v1", track: true });
    });
    expect(await screen.findByText("Pages saved")).toBeTruthy();
  });

  it("takes the parts of a prepared book, and puts the old ones back", async () => {
    const { user } = open(address);
    await title("Chapters of The Lantern Keeper's Long Night");
    await user.click(press("Use parts from a book"));
    const books = await screen.findByRole("list", { name: "Books" });
    expect(
      within(books)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual([
      "The Lantern Keeper's Long NightPrologue and 3 chapters · matches this story",
      "The Glass OrchardPrologue and 4 chapters",
    ]);
    await user.click(within(books).getByRole("button", { name: /^The Glass Orchard/ }));
    expect(fields()).toHaveLength(5);
    expect(await screen.findByText("Parts from The Glass Orchard")).toBeTruthy();
    await user.click(press("Undo"));
    expect(fields()).toHaveLength(4);
  });
});

describe("saving and leaving", () => {
  it("sends every part at once and lands on the volume's chapters", async () => {
    const { user, replies, last, router } = open(undefined, { [view]: ok(filledEditor) });
    await title();
    replies[save] = ok({ message: "Pages saved" });
    await user.click(press("Save pages"));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/volumes/6");
    });
    expect(await screen.findByText("Pages saved")).toBeTruthy();
    const sent = last(save) as { parts: { id: string; start: string }[] };
    expect(sent.parts.map((p) => [p.id, p.start]).at(-1)).toEqual(["part-5", "239"]);
    expect(sent).not.toHaveProperty("track");
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe("Chapters");
    });
  });

  it("asks before what was typed is lost", async () => {
    const { user, replies, router } = open();
    await title();
    replies[preview] = says({});
    await user.type(field("Prologue"), "1");
    await screen.findByText("6 of 6 start pages filled in", { selector: "p" });
    await user.click(press("Cancel"));
    const ask = await screen.findByRole("alertdialog", { name: "Leave without saving?" });
    expect(within(ask).getByText("You typed 6 start pages. They will be lost.")).toBeTruthy();
    await user.click(within(ask).getByRole("button", { name: "Keep editing" }));
    expect(field("Prologue").value).toBe("1");
    await user.click(press("Cancel"));
    await user.click(await screen.findByRole("button", { name: "Leave without saving" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/volumes/6");
    });
  });

  it("keeps what was typed when a save doesn't get through, and counts a retry once", async () => {
    const { user, replies, sent } = open(undefined, { [view]: ok(filledEditor) });
    await title();
    replies[save] = "offline";
    await user.click(press("Save pages"));
    expect((await screen.findByText(/Nothing is lost\.$/)).textContent).toBe(
      "Couldn’t save your changes. Check your connection and try again. Nothing is lost.",
    );
    replies[save] = ok({ message: "Pages saved" });
    await user.click(press("Try again"));
    expect(await screen.findByText("Pages saved")).toBeTruthy();
    const ids = sent
      .filter((s) => s.method === "PUT")
      .map((s) => (s.body as { opId: string }).opId);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
  });

  it("lets him choose when the other device changed the pages", async () => {
    const { user, replies, last } = open(undefined, { [view]: ok(filledEditor) });
    await title();
    replies[save] = { status: 409, body: { status: 409, rows: differences, version: "v2" } };
    await user.click(press("Save pages"));
    const ask = await screen.findByRole("dialog", {
      name: "These pages were changed on your other device",
    });
    expect(
      within(ask)
        .getAllByRole("row")
        .map((r) => r.textContent),
    ).toEqual(["PartYoursOther device", "Chapter 4177179", "Epilogue239241"]);
    replies[save] = ok({ message: "Pages saved" });
    await user.click(within(ask).getByRole("button", { name: "Keep mine" }));
    expect(await screen.findByText("Pages saved")).toBeTruthy();
    expect(last(save)).toMatchObject({ version: "v2" });
  });

  it("takes the other device's pages when he picks them", async () => {
    const { user, replies } = open(undefined, { [view]: ok(filledEditor) });
    await title();
    replies[save] = { status: 409, body: { status: 409, rows: differences, version: "v2" } };
    await user.click(press("Save pages"));
    const parts = filledEditor.parts.map((p, i) => (i === 5 ? { ...p, start: "241" } : p));
    replies[view] = ok({ ...filledEditor, version: "v2", parts });
    await user.click(await screen.findByRole("button", { name: "Take the other device’s" }));
    await waitFor(() => {
      expect(field("Epilogue").value).toBe("241");
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("when something is missing", () => {
  it("says it couldn't load, with the way back, and tries again", async () => {
    const { user, replies } = open(undefined, { [view]: { status: 500, body: { status: 500 } } });
    expect(await screen.findByText("Couldn’t load these chapters")).toBeTruthy();
    expect(press("Volume 6")).toBeTruthy();
    replies[view] = ok(volumeEditor);
    await user.click(press("Try again"));
    await title();
  });

  it("knows no such address before a volume is begun", async () => {
    open("/volumes/7/chapters");
    expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeTruthy();
  });

  it("shows the kept copy offline, with nothing to type in", async () => {
    open(undefined, { [view]: ok(filledEditor) });
    await title();
    cleanup();
    const { user } = open(undefined, { [view]: "offline" });
    await title();
    expect(await screen.findByText(/This is the copy saved on this device/)).toBeTruthy();
    expect(screen.getByText(/^As of /)).toBeTruthy();
    expect(fields().every((f) => f.disabled)).toBe(true);
    await user.click(press("Add a part"));
    expect(fields()).toHaveLength(6);
  });
});
