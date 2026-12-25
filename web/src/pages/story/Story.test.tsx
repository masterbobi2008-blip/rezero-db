import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropAllViews } from "../../api/kept";
import { snackbar } from "../../components/Snackbar";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import { sampleStates } from "./search";

// The Story page on its made-up sample (phase 33), as Bobi's picks describe it: the title area,
// the two columns or three tabs, the states, confirming, deleting and the file menu.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
  fakeServer({
    "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
  });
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

function open(state = "reading", extra = "") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const address = `/side-content/sample?${state === "reading" ? "" : `state=${state}&`}${extra}`;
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
    // A Draft's Shift is Draft minus Current.
    cleanup();
    open("completed");
    await h1("The Lamplighter’s Errand");
    expect(screen.getByText("Shift ▲ 0.33")).toBeTruthy();
  });

  it.each(["loading", "failed", "not-found", "no-copy"])(
    "has its heading in the %s state",
    async (state) => {
      open(state);
      expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
    },
  );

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
    const { user } = open("thirty-sessions");
    await lantern();
    const links = () => screen.getAllByRole("link", { name: /Day \d/ });
    expect(links()).toHaveLength(5);
    await user.click(screen.getByRole("button", { name: "Show older sessions" }));
    expect(links()).toHaveLength(30);
    expect(document.activeElement).toBe(links()[5]);
  });

  it("confirms an entry, then the bar and the tag go", async () => {
    const { user } = open();
    await lantern();
    await user.click(screen.getByRole("button", { name: "Confirm entry" }));
    expect(screen.getByRole("button", { name: "Confirming…" })).toBeTruthy();
    await waitFor(() => {
      expect(screen.getAllByText("Entry confirmed").length).toBeGreaterThan(0);
    });
    expect(screen.queryByText("to confirm")).toBeNull();
    await waitFor(() => {
      expect(screen.queryByText("Not confirmed yet")).toBeNull();
      expect(document.querySelector(".st-confirm")).toBeNull();
    });
  });

  it("says when confirming failed, and works on the second try", async () => {
    const { user } = open("confirm-fails");
    await lantern();
    await user.click(screen.getByRole("button", { name: "Confirm entry" }));
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(document.querySelector(".st-confirm")).toBeNull();
    });
  });

  it("deletes an allowed story at once, with Undo", async () => {
    const { user, router } = open("never-read");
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
  });

  it("shows one quiet line per file, with its menu and a missing one", async () => {
    const { user } = open("three-files");
    await lantern();
    expect(screen.getByText("File missing")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "More for lantern-keeper-scan.pdf" }));
    const menu = await screen.findByRole("dialog");
    expect(within(menu).getByText("Added 6 Dec 2026")).toBeTruthy();
    expect(within(menu).getByRole("button", { name: "Remove" })).toBeTruthy();
  });

  it("offline, keeps every change in place but unavailable", async () => {
    open("offline");
    await lantern();
    expect(screen.getByText(/You’re offline\./)).toBeTruthy();
    expect(screen.getByText(/As of 17 Dec 2026/)).toBeTruthy();
    for (const name of [
      "Log reading",
      "Edit",
      "Confirm entry",
      "Set cover",
      "Attach file",
      "Delete story",
    ]) {
      expect(screen.getByRole("button", { name }).getAttribute("aria-disabled")).toBe("true");
    }
  });

  it.each([
    ["not-found", "Story not found"],
    ["failed", "Couldn't load this story"],
    ["no-copy", "This story isn’t saved on this device"],
  ])("says it in the state %s", async (state, headline) => {
    open(state);
    await h1(headline);
  });

  it("draws every sample state", async () => {
    for (const state of sampleStates) {
      open(state);
      await waitFor(() => {
        expect(document.querySelector(".st-page")).not.toBeNull();
      });
      cleanup();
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
    open("rated-not-read");
    await h1("Notes From the Lighthouse");
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(h2s().slice(0, 3)).toEqual(["Reading", "Rating", "About the story"]);
    expect(screen.getByText("Worth it: No")).toBeTruthy();
  });
});
