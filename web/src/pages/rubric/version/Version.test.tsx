import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RubricVersionView } from "../../../api/calls";
import { dropAllViews } from "../../../api/kept";
import { snackbar } from "../../../components/Snackbar";
import { routeTree } from "../../../routeTree.gen";
import { fakeServer } from "../../../test-server";
import { forgetVisit } from "../../names/visit";
import * as form from "../../story-form/fixture";
import { sampleRubric } from "../fixture";
import { readVersion } from "./address";
import { archived, draft, manyRated, unratedArchived, unratedDraft } from "./fixture";

// The page of one version on a made-up stand-in for the server (phase 63): the three groups, an
// opened story, the cards of a Draft, the formula, and the ways away from the page.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

type Replies = Parameters<typeof fakeServer>[0];
const serve = (view: RubricVersionView, more: Replies = {}) =>
  fakeServer({
    "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
    "GET /api/v1/views/rubric": { status: 200, body: sampleRubric },
    [`GET /api/v1/views/rubric/${view.card.code}`]: { status: 200, body: view },
    ...more,
  });

/** A window of this width; the media queries of the page read it. */
function wide(width: number) {
  vi.stubGlobal("matchMedia", (query: string) => {
    const max = /max-width: (\d+)px/.exec(query)?.[1];
    return {
      matches: max !== undefined && width <= Number(max),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
  });
}

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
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

function open(address: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const history = createMemoryHistory({ initialEntries: [address] });
  const router = createRouter({ routeTree, context: { queryClient: client }, history });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return {
    user: userEvent.setup(),
    router,
    address: () => decodeURIComponent(router.state.location.href),
  };
}

const title = (name = "The Observer's Refined Index") =>
  screen.findByRole("heading", { level: 1, name });
const rows = () => within(screen.getByRole("tabpanel")).getAllByRole("button", { expanded: false });
const titles = (way: "up" | "down") =>
  archived.groups.find((g) => g.way === way)?.stories.map((s) => s.title) ?? [];

describe("the address", () => {
  it("keeps what it knows, and a part only in the open formula", () => {
    expect(readVersion({ show: "down", story: "story-1", part: "lore" })).toMatchObject({
      show: "down",
      story: "story-1",
      part: undefined,
    });
    expect(readVersion({ formula: "open", part: "lore", edit: "yes" })).toMatchObject({
      formula: "open",
      part: "lore",
      edit: "yes",
    });
    expect(readVersion({ show: "left", story: "<b>", formula: "yes", edit: "yes" })).toEqual({
      show: undefined,
      story: undefined,
      formula: undefined,
      part: undefined,
      edit: undefined,
    });
  });
});

describe("an Archived version", () => {
  it("opens on what went up, each row said in full", async () => {
    serve(archived);
    open("/rubric/v2");
    await title();
    expect(screen.getByText("v2, Archived")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "5 went up", selected: true })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "0 stayed" })).toHaveProperty("disabled", true);
    const [first] = archived.groups[0]?.stories ?? [];
    expect(rows()).toHaveLength(5);
    expect(rows()[0]).toBe(
      screen.getByRole("button", {
        name: `${first?.title ?? ""}: with v2 ${first?.mine ?? ""}, now ${first?.score.shown ?? ""}, ${first?.said ?? ""}`,
      }),
    );
    // Nothing here to change but in the menu.
    expect(screen.queryByRole("button", { name: /^Make/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Rate/ })).toBeNull();
  });

  it("changes the group with the arrows, past the empty one", async () => {
    serve(archived);
    const { user, address } = open("/rubric/v2");
    await title();
    screen.getByRole("tab", { name: "5 went up" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(address()).toBe("/rubric/v2?show=down");
    expect(rows().map((r) => r.querySelector(".vs-name")?.textContent)).toEqual(titles("down"));
    await user.keyboard("{ArrowRight}");
    expect(address()).toBe("/rubric/v2");
    expect(document.activeElement?.id).toBe("vs-tab-up");
  });

  it("opens a story beside the list, swaps it, and a step back closes it", async () => {
    serve(archived);
    const { user, router, address } = open("/rubric/v2");
    await title();
    const [one, two] = archived.groups[0]?.stories ?? [];
    await user.click(rows()[0] as HTMLElement);
    const panel = await screen.findByRole("region", { name: one?.title });
    expect(within(panel).getAllByRole("list")).toHaveLength(2);
    expect(
      within(panel)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(
      [...(one?.mineParts ?? []), ...(one?.nowParts ?? [])].map((p) => `${p.name}  ${p.value}`),
    );
    expect(within(panel).getByRole("link", { name: "Open the story" })).toBeTruthy();

    await user.keyboard("{ArrowDown}");
    expect(await screen.findByRole("region", { name: two?.title })).toBeTruthy();
    expect(address()).toBe(`/rubric/v2?story=${two?.id ?? ""}`);
    router.history.back();
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: two?.title })).toBeNull();
    });
    expect(address()).toBe("/rubric/v2");

    await user.click(rows()[1] as HTMLElement);
    await user.click(screen.getByRole("button", { name: `Close ${two?.title ?? ""}` }));
    await waitFor(() => {
      expect((document.activeElement as HTMLElement | null)?.dataset.story).toBe(two?.id);
    });
    expect(address()).toBe("/rubric/v2");
  });

  it("opens a story in a sheet on the phone", async () => {
    wide(390);
    serve(archived);
    const { user } = open("/rubric/v2");
    await title();
    expect(screen.getByText(archived.words.key)).toBeTruthy();
    await user.click(rows()[0] as HTMLElement);
    const [first] = archived.groups[0]?.stories ?? [];
    expect(await screen.findByRole("dialog", { name: first?.title })).toBeTruthy();
  });

  it("keeps the stories without a Shift behind one line", async () => {
    serve(archived);
    const { user } = open("/rubric/v2");
    await title();
    expect(screen.queryByText("Not rated with v3")).toBeNull();
    await user.click(screen.getByRole("button", { name: "1 story without a Shift" }));
    const link = screen.getByRole("link", { name: /Not rated with v3$/ });
    expect(link.getAttribute("href")).toBe(`/side-content/${archived.without[0]?.id ?? ""}`);
  });

  it("unfolds the formula, and its parts can't be changed", async () => {
    serve(archived);
    const { user, address } = open("/rubric/v2");
    await title();
    await user.click(screen.getByRole("button", { name: archived.formula.line }));
    await user.click(screen.getByRole("button", { name: /^Lore/ }));
    expect(address()).toBe("/rubric/v2?formula=open&part=lore");
    expect(await screen.findByRole("region", { name: /^Lore/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Edit part/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: archived.formula.line }));
    expect(address()).toBe("/rubric/v2");
  });

  it("says so when nothing was rated with it", async () => {
    serve(unratedArchived);
    open("/rubric/v2");
    expect(await screen.findByRole("heading", { name: "Nothing rated with v2" })).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByRole("button", { name: "Rate a story" })).toBeNull();
  });
});

describe("a Draft", () => {
  it("is a card per story while there are few, and leads to the next one to rate", async () => {
    serve(draft, {
      [`GET /api/v1/views/story-form/${draft.next?.id ?? ""}`]: {
        status: 200,
        body: {
          id: draft.next?.id,
          toConfirm: false,
          values: form.toConfirmStory,
          choices: form.choices,
        },
      },
      "POST /api/v1/previews/story": { status: 200, body: { problems: [] } },
    });
    const { user, address } = open("/rubric/v4");
    await title("Sidecontent Rating Index");
    expect(screen.getByText("3 of 10 stories rated with v4")).toBeTruthy();
    const [card] = draft.cards;
    const button = screen.getByRole("button", { name: new RegExp(`^${card?.title ?? "?"}`) });
    await user.click(button);
    expect(await screen.findByRole("region", { name: card?.title })).toBeTruthy();
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("button", { name: "Rate next story" }));
    expect(address()).toBe(`/side-content/${draft.next?.id ?? ""}/edit?rate=v4`);
    // Its block is open, with the focus in its first field.
    await screen.findByRole("heading", { level: 1, name: /./ });
    await waitFor(() => {
      expect(document.activeElement?.id).toMatch(/drafts-v4-character$/);
    });
  });

  it("invites the first rating", async () => {
    serve(unratedDraft);
    open("/rubric/v5");
    expect(await screen.findByRole("heading", { name: "Nothing rated with v5 yet" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rate a story" })).toBeTruthy();
    expect(screen.queryByText(/rated with v5$/)).toBeNull();
  });

  it("shows ten of a long group, then all, with the focus on the eleventh", async () => {
    serve(manyRated);
    const { user } = open("/rubric/v4");
    await title("Sidecontent Rating Index");
    expect(document.querySelectorAll("[data-story]")).toHaveLength(10);
    await user.click(screen.getByRole("button", { name: "Show all 13" }));
    expect(document.querySelectorAll("[data-story]")).toHaveLength(13);
    await waitFor(() => {
      expect(document.activeElement?.textContent).toContain("Made-up story 11");
    });
    expect(screen.getByText("15 of 27 stories rated with v4")).toBeTruthy();
  });

  it("becomes Current from its own button, and the page goes to Rubric", async () => {
    const sent = serve(draft, {
      "PUT /api/v1/rubric/versions/v4/current": {
        status: 200,
        body: { code: "v4", message: "v4 is Current" },
      },
    });
    const { user, address } = open("/rubric/v4");
    await title("Sidecontent Rating Index");
    await user.click(screen.getByRole("button", { name: "More for v4" }));
    const items = (await screen.findAllByRole("menuitem")).map((i) => i.textContent);
    expect(items).toEqual(["Rename", "Delete Draft"]);
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Make v4 Current" }));
    const window = await screen.findByRole("dialog", { name: "Make v4 Current?" });
    await user.click(within(window).getByRole("button", { name: "Make v4 Current" }));
    await waitFor(() => {
      expect(address()).toMatch(/^\/rubric(\?show=versions)?$/);
    });
    expect(sent.find((s) => s.method === "PUT")?.body).toMatchObject({
      stamp: draft.card.stamp,
      now: "v3",
    });
  });

  it("changes a part in place", async () => {
    const sent = serve(draft, {
      "PUT /api/v1/rubric/versions/v4/parts/character": {
        status: 200,
        body: { code: "v4", message: "Character saved" },
      },
    });
    const { user, address } = open("/rubric/v4?formula=open&part=character");
    await user.click(await screen.findByRole("button", { name: "Edit part: Character" }));
    expect(address()).toBe("/rubric/v4?formula=open&part=character&edit=yes");
    const note = await screen.findByRole("textbox", { name: "Note" });
    await user.clear(note);
    await user.type(note, "A made-up note");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => {
      expect(address()).toBe("/rubric/v4?formula=open&part=character");
    });
    expect(sent.find((s) => s.method === "PUT")?.body).toMatchObject({ note: "A made-up note" });
  });
});

describe("the ways away and the states", () => {
  it("goes back to Rubric on Versions", async () => {
    serve(archived);
    const { user, address } = open("/rubric/v2");
    await title();
    await user.click(screen.getByRole("button", { name: "Rubric" }));
    expect(address()).toBe("/rubric?show=versions");
  });

  it("opens from its plate, and the Current version is Rubric itself", async () => {
    const now: RubricVersionView = {
      ...unratedArchived,
      card: { ...archived.card, code: "v3", status: "current" },
    };
    serve(archived, { "GET /api/v1/views/rubric/v3": { status: 200, body: now } });
    const { user, router, address } = open("/rubric?show=versions");
    await user.click(await screen.findByRole("link", { name: "The Observer's Refined Index v2" }));
    await title();
    expect(address()).toBe("/rubric/v2");
    await router.navigate({ to: "/rubric/$code", params: { code: "v3" } });
    await waitFor(() => {
      expect(address()).toBe("/rubric");
    });
  });

  it("is not found when there is no such version", async () => {
    serve(archived);
    open("/rubric/v9");
    expect(await screen.findByRole("heading", { level: 1, name: /not found/i })).toBeTruthy();
  });

  it("says when it can't load, with the error's ID", async () => {
    serve(archived, {
      "GET /api/v1/views/rubric/v2": {
        status: 500,
        body: { type: "about:blank", title: "x", status: 500, errorId: "E-7K2MQD" },
      },
    });
    open("/rubric/v2");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load this version");
    expect(alert.textContent).toContain("Error ID: E-7K2MQD");
  });
});
