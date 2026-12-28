import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropAllViews } from "../../api/kept";
import { snackbar } from "../../components/Snackbar";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import * as made from "./fixture";
import type { Story } from "./model";

// The Story page on a pretend server (phase 34), as Bobi's picks describe it: the title area,
// the two columns or three tabs, the states, confirming, deleting and the file menu.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(async () => {
  cleanup();
  snackbar.clear();
  localStorage.clear();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  await dropAllViews();
});

function media(matching: string[]) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matching.includes(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}
const phone = () => {
  media(["(max-width: 700px)", "(max-width: 1000px)"]);
};

type Replies = Parameters<typeof fakeServer>[0];

/** Opens a story's page; the replies can be changed while it is open. */
function open(story: Story = made.lantern, replies: Replies = {}, extra = "") {
  const id = story.id;
  const all: Replies = {
    "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
    [`GET /api/v1/views/stories/${id}`]: { status: 200, body: made.viewOf(story) },
    ...replies,
  };
  const sent = fakeServer(all);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    context: { queryClient: client },
    history: createMemoryHistory({ initialEntries: [`/side-content/${id}?${extra}`] }),
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, user: userEvent.setup(), sent, replies: all };
}

const h1 = (name: string | RegExp) => screen.findByRole("heading", { level: 1, name });
const lantern = () => h1("The Lantern Keeper’s Long Night");
const h2s = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

describe("the story page on a wide screen", () => {
  it("shows the title area and every part, in two columns", async () => {
    open();
    await lantern();
    expect(screen.getByText("Side story · Arc 3 · after Volume 6 · Camp Harbour")).toBeTruthy();
    expect(screen.getByText("10.43 uncapped")).toBeTruthy();
    expect(screen.getByText("to confirm")).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(h2s()).toEqual([
      "Reading",
      "Chapters",
      "Sessions",
      "Rating",
      "About the story",
      "People and places",
      "Notes",
      "Files",
    ]);
    // The current chapter leads and isn't listed again under itself.
    expect(screen.getByText("1 of 4 · pages 4–52")).toBeTruthy();
    expect(screen.getAllByRole("listitem").filter((li) => li.className === "st-row")).toHaveLength(
      4,
    );
    expect(screen.getByRole("link", { name: /Alder/ }).getAttribute("href")).toBe(
      "/side-content?character=alder",
    );
    // A session opens its own edit page, and comes back here.
    expect(screen.getByRole("link", { name: /Day 169/ }).getAttribute("href")).toBe(
      "/log/s3/edit?from=%2Fside-content%2Fsample-lantern",
    );
    // The buttons of later phases are there, greyed out.
    cleanup();
    open(made.errand);
    await h1("The Lamplighter’s Errand");
    expect(screen.getByText("Shift ▲ 0.33")).toBeTruthy();
  });

  it("shows what the library adds: Open, the mark and the translator's notes", async () => {
    open(made.fromLibrary);
    await lantern();
    const link = screen.getByRole("link", { name: "Open the PDF in a new tab" });
    expect(link.getAttribute("href")).toBe("https://drive.google.com/file/d/made-up-file/view");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getByText("Machine translation")).toBeTruthy();
    expect(h2s()).toContain("Translator’s notes");
    expect(
      screen.getByRole("heading", { level: 3, name: "Prologue: A Light on the Water" }),
    ).toBeTruthy();
    expect(screen.getByText("Translated by a made-up person")).toBeTruthy();
    // A story of his own has none of it.
    cleanup();
    open();
    await lantern();
    expect(screen.queryByRole("link", { name: /the PDF/ })).toBeNull();
    expect(h2s()).not.toContain("Translator’s notes");
  });

  it("leads every chapter button to the editor, and none for the library's chapters", async () => {
    const ways: [Story, string | RegExp, object][] = [
      [made.pagesToFill, /^Add start page of /, { part: 0 }],
      [made.noChapters, "Fill in pages", {}],
      [made.lantern, "Edit pages", {}],
    ];
    for (const [story, name, chapters] of ways) {
      const { user, router } = open(story);
      const [button] = await screen.findAllByRole("button", { name });
      if (button === undefined) throw new Error("no button");
      await user.click(button);
      await waitFor(() => {
        expect(router.state.location.pathname).toBe(`/side-content/${story.id}/chapters`);
      });
      // The part's place depends on the made-up story; that one was sent is what counts.
      expect(Object.keys(router.state.location.state.chapters ?? {})).toEqual(
        Object.keys(chapters),
      );
      cleanup();
    }
    const { chapters } = made.lantern;
    if (chapters === undefined) throw new Error("no chapters");
    open({ ...made.lantern, chapters: { ...chapters, canEdit: false, editPages: false } });
    await lantern();
    expect(screen.queryByRole("button", { name: "Edit pages" })).toBeNull();
  });

  it("opens Log reading on this story", async () => {
    const { user, router } = open();
    await lantern();
    await user.click(screen.getByRole("button", { name: "Log reading" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/log");
    });
    expect(router.state.location.search).toEqual({
      story: "sample-lantern",
      from: "/side-content/sample-lantern",
    });
  });

  it("says why a story can't be deleted, and the button stays focusable", async () => {
    const { user } = open();
    await lantern();
    const button = screen.getByRole("button", { name: "Delete story" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    const why = document.getElementById(button.getAttribute("aria-describedby") ?? "");
    expect(why?.textContent).toContain("3 logged sessions");
    await user.click(screen.getByRole("button", { name: "See the sessions" }));
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Sessions" }));
    });
  });

  it("opens older sessions in place and moves the focus to the first of them", async () => {
    const { user } = open(made.thirtySessions);
    await lantern();
    const links = () => screen.getAllByRole("link", { name: /Day \d/ });
    expect(links()).toHaveLength(5);
    await user.click(screen.getByRole("button", { name: "Show older sessions" }));
    expect(links()).toHaveLength(30);
    expect(document.activeElement).toBe(links()[5]);
  });

  it("confirms an entry with the version it saw, then the bar and the tag go", async () => {
    const { user, sent, replies } = open(made.lantern, {
      "POST /api/v1/side-stories/sample-lantern/confirm": {
        status: 200,
        body: { id: "sample-lantern", version: 2 },
      },
    });
    await lantern();
    replies["GET /api/v1/views/stories/sample-lantern"] = {
      status: 200,
      body: made.viewOf({ ...made.lantern, toConfirm: false, version: 2 }),
    };
    await user.click(screen.getByRole("button", { name: "Confirm entry" }));
    await waitFor(() => {
      expect(screen.getAllByText("Entry confirmed").length).toBeGreaterThan(0);
    });
    expect(screen.queryByText("to confirm")).toBeNull();
    await waitFor(() => {
      expect(document.querySelector(".st-confirm")).toBeNull();
    });
    expect(sent.find((s) => s.method === "POST")?.body).toEqual({ baseVersion: 1 });
  });

  it("says when confirming failed, and works on the second try", async () => {
    const route = "POST /api/v1/side-stories/sample-lantern/confirm";
    const { user, replies } = open(made.lantern, { [route]: "offline" });
    await lantern();
    await user.click(screen.getByRole("button", { name: "Confirm entry" }));
    const again = await screen.findByRole("button", { name: "Try again" });
    replies[route] = { status: 200, body: { id: "sample-lantern", version: 2 } };
    await user.click(again);
    await waitFor(() => {
      expect(document.querySelector(".st-confirm")).toBeNull();
    });
  });

  it("deletes an allowed story at once, with Undo", async () => {
    const story = made.ending;
    const { user, router, sent } = open(story, {
      [`DELETE /api/v1/side-stories/${story.id}`]: {
        status: 200,
        body: { id: story.id, version: 2, message: "Story deleted" },
      },
      [`POST /api/v1/side-stories/${story.id}/restore`]: {
        status: 200,
        body: { id: story.id, version: 3, message: "Story restored" },
      },
    });
    await h1("An Alternate Ending");
    expect(h2s()).toEqual(["About the story", "People", "Reading"]);
    expect(screen.getByText("Not read yet, and not rated.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Delete story" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/side-content");
    });
    await user.click(await screen.findByRole("button", { name: "Undo" }));
    await h1("An Alternate Ending");
    expect(screen.getByText("Story restored")).toBeTruthy();
    expect(sent.find((s) => s.path.endsWith("/restore"))?.body).toMatchObject({ baseVersion: 2 });
  });

  it("says what stands in the way when the server refuses a delete", async () => {
    const story = made.ending;
    const words = "You can’t delete this story. It has a place in the queue.";
    const { user, router } = open(story, {
      [`DELETE /api/v1/side-stories/${story.id}`]: {
        status: 409,
        body: { type: "urn:rezero-db:problem:story-blocked", detail: words },
      },
    });
    await h1("An Alternate Ending");
    await user.click(screen.getByRole("button", { name: "Delete story" }));
    await screen.findByText(words);
    expect(router.state.location.pathname).toBe(`/side-content/${story.id}`);
  });

  it("shows one quiet line per file, with its menu", async () => {
    const { user } = open(made.threeFiles);
    await lantern();
    await user.click(screen.getByRole("button", { name: "More for lantern-keeper-scan.pdf" }));
    const menu = await screen.findByRole("dialog");
    expect(within(menu).getByText("Added 6 Dec 2026")).toBeTruthy();
    expect(within(menu).getByRole("button", { name: "Remove" })).toBeTruthy();
  });

  const withCover = (cover: Story["cover"], files = made.lantern.files): Story => ({
    ...made.lantern,
    cover,
    files,
  });
  const button = (name: string) => screen.queryByRole("button", { name });

  it("draws a cover's picture, with Set cover and Remove cover", async () => {
    open(withCover({ kind: "coming", image: "/api/v1/media/files/c1/thumb" }));
    await lantern();
    expect(screen.getByRole("img", { name: "Cover" }).getAttribute("src")).toBe(
      "/api/v1/media/files/c1/thumb",
    );
    expect(button("Set cover")).toBeTruthy();
    expect(button("Remove cover")).toBeTruthy();
  });

  it("offers both on a cover not reached, and draws no picture", async () => {
    open(withCover({ kind: "hidden" }));
    await lantern();
    expect(screen.getByText("Not reached yet")).toBeTruthy();
    expect(screen.queryByRole("img", { name: "Cover" })).toBeNull();
    expect(button("Set cover")).toBeTruthy();
    expect(button("Remove cover")).toBeTruthy();
  });

  it("offers no Remove cover where there is no cover", async () => {
    open(withCover({ kind: "none" }));
    await lantern();
    expect(screen.getByText("No cover")).toBeTruthy();
    expect(button("Remove cover")).toBeNull();
  });

  it("says a file is missing, and doesn't link it", async () => {
    const file = {
      ...(made.lantern.files[0] as Story["files"][number]),
      href: "/api/v1/media/files/f1",
    };
    open(withCover({ kind: "none" }, [file]), {
      "GET /api/v1/media/files/f1/status": { status: 200, body: { missing: true } },
    });
    await lantern();
    await screen.findByText("File missing");
    expect(screen.queryByRole("link", { name: /lantern-keeper-scan/ })).toBeNull();
  });

  it("links a file that is there", async () => {
    const file = {
      ...(made.lantern.files[0] as Story["files"][number]),
      href: "/api/v1/media/files/f1",
    };
    open(withCover({ kind: "none" }, [file]));
    await lantern();
    expect(screen.getByRole("link", { name: /lantern-keeper-scan/ }).getAttribute("href")).toBe(
      "/api/v1/media/files/f1",
    );
  });

  it("removes a cover, and says so", async () => {
    const { user, sent } = open(withCover({ kind: "hidden" }), {
      [`DELETE /api/v1/side-stories/${made.lantern.id}/cover`]: { status: 200, body: {} },
    });
    await lantern();
    await user.click(screen.getByRole("button", { name: "Remove cover" }));
    await screen.findByText("Cover removed");
    expect(sent.some((s) => s.method === "DELETE" && s.path.endsWith("/cover"))).toBe(true);
  });

  const link = "https://pictures.test/a.jpg";
  const openLink = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole("button", { name: "From a link" }));
    const form = await screen.findByRole("dialog", { name: "Cover from a link" });
    return {
      field: within(form).getByRole("textbox", { name: "Link to a picture" }),
      send: within(form).getByRole("button", { name: "Set cover" }),
    };
  };

  it.each([
    ["the laptop", false],
    ["the phone", true],
  ])("sets a cover from a link, on %s", async (_, small) => {
    if (small) phone();
    const { user, sent } = open(
      withCover({ kind: "none" }),
      {
        "POST /api/v1/media/links": { status: 200, body: { file: "f9" } },
        [`PUT /api/v1/side-stories/${made.lantern.id}/cover`]: { status: 200, body: {} },
      },
      "tab=about",
    );
    await lantern();
    const { field, send } = await openLink(user);
    await user.type(field, ` ${link} `);
    await user.click(send);
    await screen.findByText("Cover set");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(sent.find((s) => s.path.endsWith("/media/links"))?.body).toEqual({ url: link });
    expect(sent.find((s) => s.method === "PUT")?.body).toEqual({ file: "f9" });
  });

  it("keeps the link and says what is wrong with it, in the server's words", async () => {
    const words = "That link doesn't open a JPEG, PNG or WebP picture.";
    const { user, sent } = open(withCover({ kind: "none" }), {
      "POST /api/v1/media/links": { status: 422, body: { detail: words } },
    });
    await lantern();
    const { field, send } = await openLink(user);
    await user.click(send);
    expect(screen.getByText("Paste a link to a picture.")).toBeTruthy();
    expect(sent.some((s) => s.path.endsWith("/media/links"))).toBe(false);
    await user.type(field, `${link}{Enter}`);
    await screen.findByText(words);
    expect((field as HTMLInputElement).value).toBe(link);
    expect(field.getAttribute("aria-invalid")).toBe("true");
  });

  it("shows the server's words when a file is refused", async () => {
    const { user } = open(made.lantern, {
      "POST /api/v1/media/uploads": {
        status: 422,
        body: { detail: "That file isn't a PDF, EPUB, Word document or picture." },
      },
    });
    await lantern();
    // The Files part's picker is the last one on the page.
    const picker = [...document.querySelectorAll<HTMLInputElement>("input[type=file]")].at(
      -1,
    ) as HTMLInputElement;
    await user.upload(
      picker,
      new File(["just text"], "not-really.pdf", { type: "application/pdf" }),
    );
    await screen.findByText("That file isn't a PDF, EPUB, Word document or picture.");
  });

  it("offline, shows the copy kept on the device with every change unavailable", async () => {
    open();
    await lantern();
    // Long enough for the copy to reach the device.
    await new Promise((r) => setTimeout(r, 50));
    cleanup();
    open(made.lantern, { "GET /api/v1/views/stories/sample-lantern": "offline" });
    await lantern();
    expect(screen.getByText(/You’re offline\./)).toBeTruthy();
    expect(screen.getByText(/As of /)).toBeTruthy();
    for (const name of ["Log reading", "Edit", "Confirm entry", "Delete story"]) {
      expect(screen.getByRole("button", { name }).getAttribute("aria-disabled")).toBe("true");
    }
  });

  it.each([
    [{ status: 404 }, "Story not found"],
    [{ status: 500, body: { errorId: "E-4F9RTA" } }, "Couldn't load this story"],
    ["offline" as const, "This story isn’t saved on this device"],
    ["never" as const, "Story"],
  ])("has its heading when the answer is %o", async (reply, headline) => {
    open(made.lantern, { "GET /api/v1/views/stories/sample-lantern": reply });
    await h1(headline);
  });

  it("draws every made-up story", async () => {
    const stories = Object.values(made).filter((v): v is Story => typeof v === "object");
    expect(stories.length).toBeGreaterThan(10);
    for (const story of stories) {
      open(story);
      await waitFor(() => {
        expect(document.querySelector(".st-title")).not.toBeNull();
      });
      cleanup();
      await dropAllViews();
    }
  });
});

describe("the story page on a phone", () => {
  it("has three tabs, and keeps the chosen one in the address", async () => {
    phone();
    const { user, router } = open();
    await lantern();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Reading",
      "Rating",
      "About",
    ]);
    expect(screen.queryByRole("heading", { name: "Rating" })).toBeNull();
    screen.getByRole("tab", { name: "Reading" }).focus();
    await user.keyboard("{ArrowRight}");
    await screen.findByRole("heading", { name: "Rating" });
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ tab: "rating" });
    });
  });

  it("drops the tabs for a story never read", async () => {
    phone();
    open(made.lighthouse);
    await h1("Notes From the Lighthouse");
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(h2s().slice(0, 3)).toEqual(["Reading", "Rating", "About the story"]);
    expect(screen.getByText("Worth it: No")).toBeTruthy();
  });
});
