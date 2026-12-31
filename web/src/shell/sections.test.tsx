import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RouteCrash } from "../crash/RouteCrash";
import { NotFound } from "../pages/NotFound";
import { routeTree } from "../routeTree.gen";
import { fakeServer } from "../test-server";
import { door, isBuilt, type Door, type SectionPage } from "./sections";

// The menus and tabs of Reading, Side content and Explore (phases 52.1 and 78,
// docs/design/section-pages-picks.md).

configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.title = "";
  vi.unstubAllGlobals();
});

const phone = "(max-width: 700px)";

function open(path: string, matching: string[] = []) {
  fakeServer({ "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } } });
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matching.includes(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
    defaultErrorComponent: RouteCrash,
    defaultNotFoundComponent: NotFound,
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, user: userEvent.setup() };
}

const pagesOf = (key: Door["key"]) => door(key).pages as readonly SectionPage[];
const lines = (name: string) =>
  within(screen.getByRole("list", { name }))
    .getAllByRole("listitem")
    .map((l) => l.textContent);
const main = () => screen.findByRole("navigation", { name: "Main" });
const button = (nav: HTMLElement, name: RegExp) => within(nav).getByRole("button", { name });

describe("the one list of a section's pages", () => {
  it("holds the sections' pages in Bobi's order, and an address only for a built page", () => {
    expect(pagesOf("reading").map((p) => p.label)).toEqual([
      "Daily Log",
      "Volumes",
      "Reading Queue",
      "Journey",
      "Stats",
    ]);
    expect(pagesOf("side-content").map((p) => p.label)).toEqual(["Stories", "Rankings"]);
    expect(pagesOf("explore").map((p) => p.label)).toEqual([
      "Characters",
      "Locations",
      "Camps",
      "Rubric",
      "How it’s calculated",
    ]);
    const router = createRouter({
      routeTree,
      context: { queryClient: new QueryClient() },
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    const addresses = new Set(Object.keys(router.routesById));
    for (const page of [
      ...pagesOf("reading"),
      ...pagesOf("side-content"),
      ...pagesOf("explore"),
    ].filter(isBuilt)) {
      expect(addresses.has(page.to), page.to).toBe(true);
    }
  });
});

describe("the menu in the top bar", () => {
  it("opens the section's pages, ticks this one, and says what comes later", async () => {
    const { user } = open("/stats");
    const nav = await main();
    const reading = button(nav, /^Reading/);
    await user.click(reading);
    await screen.findByRole("list", { name: "Reading" });
    expect(reading.getAttribute("aria-expanded")).toBe("true");
    expect(lines("Reading")).toEqual(pagesOf("reading").map((p) => p.label));
    const list = screen.getByRole("list", { name: "Reading" });
    expect(within(list).getByRole("link", { name: "Stats" }).getAttribute("aria-current")).toBe(
      "page",
    );
    // The other section swaps the menu; a page to come is read out, and is no link.
    await user.click(button(nav, /^Explore/));
    await screen.findByRole("list", { name: "Explore" });
    expect(screen.queryByRole("list", { name: "Reading" })).toBeNull();
    expect(lines("Explore")).toEqual(
      pagesOf("explore").map((p) => (isBuilt(p) ? p.label : `${p.label}Comes later`)),
    );
    // Pressing the same button closes it.
    await user.click(button(nav, /^Explore/));
    expect(screen.queryByRole("list", { name: "Explore" })).toBeNull();
  });

  it("works from the keyboard: arrows, Enter, Escape back to the button", async () => {
    const { router, user } = open("/settings");
    const nav = await main();
    const reading = button(nav, /^Reading/);
    reading.focus();
    await user.keyboard("{ArrowDown}");
    const list = await screen.findByRole("list", { name: "Reading" });
    const link = (name: string) => within(list).getByRole("link", { name });
    await waitFor(() => {
      expect(document.activeElement).toBe(link("Daily Log"));
    });
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(link("Stats"));
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(document.activeElement).toBe(reading);
    });
    expect(screen.queryByRole("list", { name: "Reading" })).toBeNull();
    await user.keyboard("{Enter}");
    await screen.findByRole("list", { name: "Reading" });
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe("Daily Log");
    });
    await user.keyboard("{ArrowDown}{Enter}");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/volumes");
    });
    expect(screen.queryByRole("list", { name: "Reading" })).toBeNull();
  });
});

describe("the sheet on a phone", () => {
  it("stands on the bar: nothing behind it can be reached, and the bar goes on working", async () => {
    localStorage.setItem("rezero.installed-preview", "1");
    const { user } = open("/stats", [phone]);
    const bar = await screen.findByRole("navigation", { name: "Sections" });
    await user.click(button(bar, /^Reading/));
    await screen.findByRole("list", { name: "Reading" });
    expect(document.getElementById("main")?.inert).toBe(true);
    expect(bar.closest("[inert]")).toBeNull();
    await user.click(button(bar, /^Explore/));
    await screen.findByRole("list", { name: "Explore" });
    expect(button(bar, /^Explore/).dataset.lit).toBe("");
    expect(button(bar, /^Reading/).dataset.lit).toBeUndefined();
    await user.click(screen.getByTestId("menu-scrim"));
    expect(screen.queryByRole("list", { name: "Explore" })).toBeNull();
    expect(document.getElementById("main")?.inert).toBe(false);
    expect(button(bar, /^Reading/).dataset.lit).toBe("");
  });

  it("opens Side content's two pages from the bar", async () => {
    localStorage.setItem("rezero.installed-preview", "1");
    const { router, user } = open("/stats", [phone]);
    const bar = await screen.findByRole("navigation", { name: "Sections" });
    await user.click(button(bar, /^Side content/));
    const list = await screen.findByRole("list", { name: "Side content" });
    await user.click(within(list).getByRole("link", { name: "Rankings" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/rankings");
    });
    expect(button(bar, /^Side content/).dataset.lit).toBe("");
  });

  it("opens from the Menu button of a browser tab too", async () => {
    const { router, user } = open("/settings", [phone]);
    await user.click(await screen.findByRole("button", { name: "Menu" }));
    await user.click(await screen.findByRole("menuitem", { name: /^Reading/ }));
    const list = await screen.findByRole("list", { name: "Reading" });
    await user.click(within(list).getByRole("link", { name: "Journey" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/journey");
    });
    expect(screen.queryByRole("list", { name: "Reading" })).toBeNull();
  });
});

describe("the tabs", () => {
  it("are links to the built sister pages, on every one of them, loading or failed", async () => {
    for (const page of pagesOf("reading").filter(isBuilt)) {
      open(page.to);
      const tabs = await screen.findByRole("navigation", { name: "Reading" });
      const links = within(tabs).getAllByRole("link");
      expect(links.map((l) => l.getAttribute("href"))).toEqual(
        pagesOf("reading")
          .filter(isBuilt)
          .map((p) => p.to),
      );
      expect(links.filter((l) => l.getAttribute("aria-current") === "page")).toHaveLength(1);
      expect(screen.queryAllByRole("tab")).toHaveLength(0);
      cleanup();
    }
  });

  it("go to the sister page, and the open page's own tab only goes back to its top", async () => {
    const { router, user } = open("/stats");
    const scroll = vi.fn();
    vi.stubGlobal("scrollTo", scroll);
    const tabs = await screen.findByRole("navigation", { name: "Reading" });
    const before = router.history.length;
    await user.click(within(tabs).getByRole("link", { name: "Stats" }));
    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    expect(router.history.length).toBe(before);
    await user.click(within(tabs).getByRole("link", { name: "Journey" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/journey");
    });
  });

  it("stand on Side content and Rankings too, and not on a story's own page", async () => {
    for (const page of pagesOf("side-content").filter(isBuilt)) {
      open(page.to);
      const tabs = await screen.findByRole("navigation", { name: "Side content" });
      const links = within(tabs).getAllByRole("link");
      expect(links.map((l) => l.textContent)).toEqual(["Stories", "Rankings"]);
      expect(links.filter((l) => l.getAttribute("aria-current") === "page")).toHaveLength(1);
      cleanup();
    }
    open("/side-content/00000000-0000-4000-8000-000000000001");
    await main();
    expect(screen.queryByRole("navigation", { name: "Side content" })).toBeNull();
  });

  it("are not on a volume's own page", async () => {
    open("/volumes/3");
    await main();
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("navigation", { name: "Reading" })).toBeNull();
  });
});

describe("the old addresses", () => {
  it("lead /reading on to the Daily Log", async () => {
    const { router } = open("/reading");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/daily-log");
    });
  });
});

describe("how the menu moves", () => {
  const css = readFileSync(`${import.meta.dirname}/section-menu.css`, "utf8");

  it("grows or rises only at Full, fades at Reduced, and never moves anything else", () => {
    const moving = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"));
    const before = css.slice(0, css.indexOf("@media (prefers-reduced-motion: no-preference)"));
    expect(before).not.toMatch(/animation|transition/);
    expect(moving).toContain(':root:not([data-motion="reduced"], [data-motion="off"])');
    expect(moving).toMatch(/\[data-motion="reduced"\][^{]*\{\s*animation: sm-fade/);
    for (const frames of css.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g)) {
      const names = [...(frames[1] ?? "").matchAll(/^\s+([\w-]+):/gm)].map((m) => m[1]);
      expect(names.every((n) => n === "opacity" || n === "transform")).toBe(true);
    }
  });
});
