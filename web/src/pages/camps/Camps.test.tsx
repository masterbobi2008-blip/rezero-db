import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import {
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CampsView } from "../../api/client";
import { dropAllViews } from "../../api/kept";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import { forgetVisit } from "../names/visit";
import { campsView, fixed, noCampsView, nothingYet, own } from "./fixture";

// Camps on a made-up stand-in for the server (phase 58): the shelves, one camp opened, the states.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

const base = {
  "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
};
const serve = (view: CampsView) =>
  fakeServer({ ...base, "GET /api/v1/views/camps": { status: 200, body: view } });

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
  serve(campsView());
});
afterEach(async () => {
  cleanup();
  forgetVisit();
  localStorage.clear();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  await dropAllViews();
});

function open(address = "/camps") {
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
    history,
    address: () => decodeURIComponent(router.state.location.href),
  };
}

const line = () => screen.findByText("106 stories, 99 of them in a camp");
const shelf = (name: string | RegExp) => screen.getByRole("button", { name });
const books = (el: Element) => el.querySelectorAll(".cm-book").length;

describe("the shelves", () => {
  it("has every story as one book on one shelf", async () => {
    open();
    await line();
    expect(document.title).toBe("Camps · Re:Zero DB");
    expect(screen.getByRole("heading", { level: 1, name: "Camps" })).toBeTruthy();
    const all = [...document.querySelectorAll<HTMLElement>("[data-story]")];
    expect(all).toHaveLength(106);
    expect(new Set(all.map((b) => b.dataset.story)).size).toBe(106);
    const lantern = shelf("Camp Lantern, 64 stories, 34 to read");
    expect(books(lantern)).toBe(64);
    expect(lantern.getAttribute("aria-expanded")).toBe("false");
    // Read, still to read, left out; each kind with a shape of its own.
    expect(
      [".cm-read", ".cm-to_read", ".cm-left_out"].map(
        (kind) => lantern.querySelectorAll(kind).length,
      ),
    ).toEqual([26, 34, 4]);
    // The same stories are listed in the opened camp, so the books are not read out.
    expect(lantern.querySelector(".cm-planks")?.getAttribute("aria-hidden")).toBe("true");
    expect(shelf("Camp Orchard, 7 stories, all read").textContent).toContain("All read");
  });

  it("puts the small ones on one shelf, the ones without a camp last", async () => {
    open();
    await line();
    expect(screen.getByRole("heading", { level: 2, name: "Everything else" })).toBeTruthy();
    expect(screen.getByText("4 camps of your own")).toBeTruthy();
    const names = [...document.querySelectorAll(".cm-group b")].map((b) => b.textContent);
    expect(names).toEqual([
      "The Mill Folk",
      "The Bell Guild",
      "The Glassmakers",
      "The Salt Road Club",
      "No camp yet",
    ]);
    // A finished one has its tick.
    expect(shelf("The Bell Guild, 1 story, all read").querySelector("b svg")).not.toBeNull();
    expect(shelf("The Glassmakers, 1 story, 1 to read").querySelector("b svg")).toBeNull();
  });

  it("keeps a fixed camp without stories as an empty shelf that can't be pressed", async () => {
    serve(campsView([...fixed.slice(0, 4), ["Camp Heron", 0, 0, 0]]));
    open();
    expect(await screen.findByText("No stories yet")).toBeTruthy();
    expect(screen.getByText("no story")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Camp Heron/ })).toBeNull();
  });

  it("says Nothing left where the rest was left out", async () => {
    serve(campsView([["Camp Ferry", 2, 0, 1]], []));
    open();
    await screen.findByText("Nothing left");
    expect(shelf("Camp Ferry, 3 stories, nothing left")).toBeTruthy();
    // No camp of his own: no heading, and the ones without a camp have a shelf like the others.
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(shelf("No camp yet, 7 stories, 4 to read").className).toContain("cm-shelf");
  });

  it("says how a camp is set while none is", async () => {
    serve(noCampsView());
    open();
    await screen.findByText("106 stories, none in a camp yet");
    expect(screen.getByText("You set a camp when you edit a story.")).toBeTruthy();
    expect(document.querySelectorAll(".cm-shelf")).toHaveLength(1);
  });

  it("shows a book's name and score while the mouse rests on it", async () => {
    open();
    await line();
    const book = document.querySelector<HTMLElement>("[data-story='0']");
    if (book === null) throw new Error("no book");
    const over = (pointerType: string) => {
      const e = new MouseEvent("pointerover", { bubbles: true });
      Object.defineProperty(e, "pointerType", { value: pointerType });
      fireEvent(book, e);
    };
    over("touch");
    expect(document.querySelector(".cm-tip")).toBeNull();
    over("mouse");
    const tip = document.querySelector(".cm-tip");
    expect(tip?.textContent).toBe("10.00The Lantern Keeper’s Long Night");
    expect(tip?.getAttribute("aria-hidden")).toBe("true");
    fireEvent.scroll(window);
    expect(document.querySelector(".cm-tip")).toBeNull();
  });
});

describe("an opened camp", () => {
  it("opens beside the shelves, swaps, and closes with Back, Escape or itself", async () => {
    const { user, address, history } = open();
    await line();
    await user.click(shelf(/^Camp Lantern/));
    const region = await screen.findByRole("region", { name: "Camp Lantern" });
    expect(address()).toBe("/camps?open=camp-lantern");
    expect(region.textContent).toContain("26 read, 34 still to read, 4 bypassed");
    expect(region.textContent).toMatch(/6\.1.* average, 10\.0.* best/);
    expect(within(region).queryByRole("button", { name: /Tidy up/ })).toBeNull();
    expect(region.textContent).not.toContain("First");
    expect(within(region).getAllByRole("listitem")[0]?.textContent).toMatch(/After Volume \d/);
    expect(
      within(region).getByRole("link", { name: "See them on Side content" }).getAttribute("href"),
    ).toBe("/side-content?camp=camp-lantern");
    // Swapping replaces the step; Back closes.
    await user.click(shelf(/^No camp yet/));
    await screen.findByRole("region", { name: "No camp yet" });
    expect(address()).toBe("/camps?open=none");
    expect(
      screen.getByRole("link", { name: "See them on Side content" }).getAttribute("href"),
    ).toBe("/side-content?camp=none");
    history.back();
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "No camp yet" })).toBeNull();
    });
    // Itself, and Escape, give the focus back to its shelf.
    await user.click(shelf(/^The Mill Folk/));
    await screen.findByRole("region", { name: "The Mill Folk" });
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(document.activeElement).toBe(shelf(/^The Mill Folk/));
    });
    expect(address()).toBe("/camps");
  });

  it("opens on Read where everything is read, and keeps the part in the address", async () => {
    const { user, address } = open("/camps?open=camp-orchard");
    const region = await screen.findByRole("region", { name: "Camp Orchard" });
    expect(
      within(region).getByRole("button", { name: "Read 7" }).getAttribute("aria-pressed"),
    ).toBe("true");
    await user.click(within(region).getByRole("button", { name: "All 7" }));
    await waitFor(() => {
      expect(address()).toBe("/camps?open=camp-orchard&stories=all");
    });
    expect(within(region).getAllByRole("listitem")).toHaveLength(6);
    await user.click(within(region).getByRole("button", { name: "Show all 7" }));
    expect(within(region).getAllByRole("listitem")).toHaveLength(7);
  });

  it("has the last one open on arrival on the laptop, and not one that isn't there", async () => {
    localStorage.setItem("rezero.camp.last", "camp-ferry");
    open();
    await screen.findByRole("region", { name: "Camp Ferry" });
    cleanup();
    localStorage.setItem("rezero.camp.last", "camp-gone");
    open();
    await line();
    expect(document.querySelector(".nm-panel")).toBeNull();
  });

  it("opens in a sheet on the phone, and nothing is open on arrival", async () => {
    wide(412);
    localStorage.setItem("rezero.camp.last", "camp-ferry");
    const { user } = open();
    await line();
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(shelf(/^Camp Harbour/));
    const sheet = await screen.findByRole("dialog", { name: "Camp Harbour" });
    await user.click(within(sheet).getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });
});

describe("the states", () => {
  it("says so before the first side story, and leads to Side content", async () => {
    serve(nothingYet);
    const { user, address } = open();
    await screen.findByRole("heading", { name: "No side stories yet" });
    expect(screen.queryByText("Still to read")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Go to Side content" }));
    await waitFor(() => {
      expect(address()).toContain("/side-content");
    });
  });

  it("says what went wrong", async () => {
    fakeServer({
      ...base,
      "GET /api/v1/views/camps": {
        status: 400,
        body: { type: "about:blank", title: "x", status: 400, errorId: "E-2W6RKD" },
      },
    });
    open();
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load your camps");
    expect(screen.getByText("Error ID: E-2W6RKD")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Camps" })).toBeTruthy();
  });

  it("drops the books faster on a long shelf, so the opening never lasts longer", async () => {
    serve(campsView([["Camp Lantern", 150, 80, 10]], own));
    open();
    await screen.findByRole("button", { name: /^Camp Lantern, 240 stories/ });
    const starts = [...document.querySelectorAll<HTMLElement>(".cm-shelf .cm-book")].map((b) =>
      parseFloat(b.style.getPropertyValue("--cm-at")),
    );
    expect(starts).toHaveLength(240);
    expect(starts[0]).toBe(200);
    expect(Math.max(...starts)).toBeLessThan(1100);
  });
});
