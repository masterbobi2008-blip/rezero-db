import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RouteCrash } from "../crash/RouteCrash";
import { day, groups, previewFor } from "../pages/log/fixture";
import { NotFound } from "../pages/NotFound";
import { sheets } from "../pages/settings/fixture";
import { routeTree } from "../routeTree.gen";
import { fakeServer } from "../test-server";

// Home is a whole page now (phase 29): in jsdom it can take a while when every test file runs at once.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.motion;
  document.title = "";
  vi.unstubAllGlobals();
});

const session = {
  name: "Reader",
  devices: [
    {
      device: "Test device",
      signedIn: "2026-12-14T08:00:00Z",
      lastUsed: "2026-12-14T08:00:00Z",
      current: true,
    },
  ],
};
const signedIn = { "GET /api/v1/session": { status: 200, body: session } };
const signedOut = {
  "GET /api/v1/session": {
    status: 401,
    body: { type: "urn:x", title: "Sign in first.", status: 401 },
  },
};

/** A browser whose media queries say what the test says (the rest are false). */
function media(matching: string[]) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matching.includes(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}
const phone = "(max-width: 700px)";

const open = (path: string) => openWith(path).router;

function openWith(path: string) {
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
  return { router, client: queryClient };
}

describe("the app shell on a laptop", () => {
  it("has the landmarks: a banner, the main navigation and the main part", async () => {
    fakeServer(signedIn);
    open("/settings");
    expect(await screen.findByRole("heading", { name: "Settings", level: 1 })).toBeTruthy();
    expect(screen.getByRole("banner")).toBeTruthy();
    const nav = screen.getByRole("navigation", { name: "Main" });
    const items = within(nav).getAllByRole("listitem");
    expect(items.map((l) => l.textContent)).toEqual(["Home", "Reading", "Side content", "Explore"]);
    // Reading, Side content and Explore open a menu (phases 52.1 and 78): buttons; Home is a link.
    expect(within(nav).getAllByRole("link")).toHaveLength(1);
    expect(within(nav).getAllByRole("button")).toHaveLength(3);
    for (const button of within(nav).getAllByRole("button")) {
      expect(button.getAttribute("aria-expanded")).toBe("false");
    }
    expect(screen.getByRole("main")).toBeTruthy();
    // No phone menu and no bottom bar.
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
  });

  it("marks the current section, in words and not in colour alone", async () => {
    fakeServer(signedIn);
    open("/daily-log");
    const nav = await screen.findByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("button", { name: "Reading, current section" })).toBeTruthy();
    expect(within(nav).getByRole("button", { name: "Explore" })).toBeTruthy();
    expect(within(nav).getByRole("link", { name: "Home" }).getAttribute("aria-current")).toBeNull();
  });

  it("has the Settings gear and the round Log button", async () => {
    fakeServer(signedIn);
    open("/whats-new");
    const gear = await screen.findByRole("link", { name: "Settings" });
    expect(gear.getAttribute("href")).toBe("/settings");
    const log = screen.getByRole("link", { name: "Log" });
    expect(log.getAttribute("href")).toBe("/log");
    expect(log.className).toContain("rounded-full"); // the one pill besides the chips
    expect(log.className).toContain("size-14"); // 56 px, above the 44 px minimum
  });

  it("makes the skip link the first stop and sends the focus to the main part", async () => {
    fakeServer(signedIn);
    open("/settings");
    await screen.findByRole("heading", { name: "Settings", level: 1 });
    const user = userEvent.setup();
    await user.tab();
    const skip = screen.getByRole("link", { name: "Skip to main content" });
    expect(document.activeElement).toBe(skip);
    await user.keyboard("{Enter}");
    expect(document.activeElement).toBe(screen.getByRole("main"));
  });

  it("moves the focus to the new page after a page change", async () => {
    fakeServer(signedIn);
    const router = open("/settings");
    const user = userEvent.setup();
    const nav = await screen.findByRole("navigation", { name: "Main" });
    await user.click(within(nav).getByRole("button", { name: /^Side content/ }));
    const list = await screen.findByRole("list", { name: "Side content" });
    await user.click(within(list).getByRole("link", { name: "Stories" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/side-content");
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole("main"));
    });
  });

  it("leads each section's own address on to its first page", async () => {
    fakeServer(signedIn);
    for (const [from, to] of [
      ["/explore", "/characters"],
      ["/reading", "/daily-log"],
    ] as const) {
      const router = open(from);
      await waitFor(() => {
        expect(router.state.location.pathname).toBe(to);
      });
      cleanup();
    }
  });
});

describe("the app shell signed out", () => {
  it("shows only the name: no sections, no gear, no Log button", async () => {
    fakeServer(signedOut);
    open("/sign-in");
    expect(await screen.findByRole("heading", { name: /sign in/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Re:Zero DB" })).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Log" })).toBeNull();
    expect(document.title).toBe("Sign in · Re:Zero DB");
  });
});

describe("the app shell on a phone in a browser tab", () => {
  it("has a Menu button, not the row of sections, and still the Log button", async () => {
    fakeServer(signedIn);
    media([phone]);
    open("/settings");
    expect(await screen.findByRole("button", { name: "Menu" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
    expect(screen.getByRole("link", { name: "Log" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Settings" })).toBeTruthy();
  });

  it("opens the menu with Enter, moves with the arrows, opens a page with Enter", async () => {
    fakeServer(signedIn);
    media([phone]);
    const router = open("/daily-log");
    const user = userEvent.setup();
    const button = await screen.findByRole("button", { name: "Menu" });
    await user.tab(); // the skip link
    await user.tab(); // the name, a link to Home
    await user.tab();
    expect(document.activeElement).toBe(button);
    await user.keyboard("{Enter}");
    const menu = await screen.findByRole("menu", { name: "Menu" });
    const items = within(menu)
      .getAllByRole("menuitem")
      .map((i) => i.textContent);
    // The current section is told in words too (not only by a tick), and what opens a list.
    expect(items).toEqual([
      "Home",
      "Reading, current section, opens a list",
      "Side content, opens a list",
      "Explore, opens a list",
    ]);
    // Enter opened it on the first item (Home): two arrows down is Side content, whose list opens.
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    const list = await screen.findByRole("list", { name: "Side content" });
    expect(screen.queryByRole("menu")).toBeNull();
    await user.click(within(list).getByRole("link", { name: "Stories" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/side-content");
    });
  });

  it("closes the menu with Escape and gives the focus back to its button", async () => {
    fakeServer(signedIn);
    media([phone]);
    open("/settings");
    const user = userEvent.setup();
    const button = await screen.findByRole("button", { name: "Menu" });
    await user.tab(); // the skip link
    await user.tab(); // the name, a link to Home
    await user.tab();
    expect(document.activeElement).toBe(button);
    await user.keyboard("{Enter}");
    await screen.findByRole("menu", { name: "Menu" });
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("menu")).toBeNull();
    });
    // The focus goes back a moment after the menu has gone (slower on CI).
    await waitFor(() => {
      expect(document.activeElement).toBe(button);
    });
  });
});

describe("the installed app's bottom bar (the preview switch)", () => {
  it("replaces the menu with Home, Reading, Log, Side content, Explore", async () => {
    fakeServer(signedIn);
    media([phone]);
    localStorage.setItem("rezero.installed-preview", "1");
    open("/daily-log");
    const bar = await screen.findByRole("navigation", { name: "Sections" });
    expect(
      within(bar)
        .getAllByRole("listitem")
        .map((l) => l.textContent),
    ).toEqual(["Home", "Readingcurrent section", "Log", "Side content", "Explore"]);
    expect(within(bar).getAllByRole("button")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
    // The Log button is in the bar (once), not floating as well.
    expect(screen.getAllByRole("link", { name: "Log" })).toHaveLength(1);
  });

  it("gives the log page its own Save bar instead of the bottom bar and top bar", async () => {
    fakeServer({
      ...signedIn,
      "GET /api/v1/views/log": {
        status: 200,
        body: {
          day,
          groups,
          opening: { work: "work-v5", from: "121", reread: false },
          preview: previewFor({ work: "work-v5", from: "121", to: "", dateMode: "today" }),
        },
      },
    });
    media([phone]);
    localStorage.setItem("rezero.installed-preview", "1");
    open("/log");
    await screen.findByRole("heading", { name: "Log reading", level: 1 });
    expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Log" })).toBeNull();
    expect(document.querySelector(".lg-savebar")).not.toBeNull();
  });

  it("is also what an installed app gets (the display mode)", async () => {
    fakeServer(signedIn);
    media([phone, "(display-mode: standalone)"]);
    open("/explore");
    expect(await screen.findByRole("navigation", { name: "Sections" })).toBeTruthy();
  });

  it("keeps the top bar on a wide window, installed or not", async () => {
    fakeServer(signedIn);
    media(["(display-mode: standalone)"]);
    open("/explore");
    expect(await screen.findByRole("navigation", { name: "Main" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
  });
});

describe("page titles (NAV-8)", () => {
  it("names the page in the tab, ending with the app's name", async () => {
    fakeServer(signedIn);
    open("/side-content");
    await screen.findByRole("heading", { name: "Side content", level: 1 });
    expect(document.title).toBe("Side content · Re:Zero DB");
  });

  it("gives every route a title, in generic words", () => {
    const router = createRouter({
      routeTree,
      context: { queryClient: new QueryClient() },
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    const titles: Record<string, string> = {};
    // The router's own route types are deep; only these parts are read here.
    interface RouteLike {
      options: { staticData?: { title?: string } };
      parentRoute?: RouteLike;
    }
    const routes = Object.entries(router.routesById) as [string, RouteLike][];
    for (const [id, route] of routes) {
      if (id === "__root__") continue;
      let at: RouteLike | undefined = route;
      while (at !== undefined && at.options.staticData?.title === undefined) at = at.parentRoute;
      const title = at?.options.staticData?.title;
      expect(title, `${id} has no title`).toBeTruthy();
      titles[id] = title ?? "";
    }
    // Pinned, so a new title is looked at (never a name from the story).
    expect(titles).toEqual({
      "/": "Home",
      "/account": "Account",
      "/daily-log": "Daily Log",
      "/concept/$": "Home",
      "/characters": "Characters",
      "/locations": "Locations",
      "/camps": "Camps",
      "/explore": "Characters",
      "/guide": "How it’s calculated",
      "/journey": "Journey",
      "/log": "Log reading",
      "/log_/$id/edit": "Edit session",
      "/rankings": "Rankings",
      "/reading": "Daily Log",
      "/rubric": "Rubric",
      "/rubric_/$code": "Rubric version",
      "/rubric_/new": "Add Draft",
      "/settings": "Settings",
      "/settings_/$room": "Settings",
      "/settings_/log": "Log",
      "/settings_/pull": "Pull from the sheet",
      "/side-content": "Side content",
      "/side-content_/$id": "Story",
      "/side-content_/$id_/chapters": "Chapters",
      "/side-content_/$id_/edit": "Edit story",
      "/side-content_/new": "Add entry",
      "/sign-in": "Sign in",
      "/queue": "Reading Queue",
      "/stats": "Stats",
      "/volumes": "Volumes",
      "/volumes_/$number": "Volumes",
      "/volumes_/$number_/chapters": "Chapters",
      "/waiting": "Waiting to send",
      "/whats-new": "What’s new",
      "/dev/components": "Components",
      "/dev/crash": "Crash page",
      "/dev/tokens": "Design tokens",
    });
  });
});

describe("the 404 page (NAV-9)", () => {
  it("says what happened, what to do, and offers Home and the sections", async () => {
    fakeServer(signedIn);
    const router = open("/nowhere-at-all");
    expect(await screen.findByRole("heading", { name: "Page not found", level: 1 })).toBeTruthy();
    expect(screen.getByText(/It may be old or mistyped/)).toBeTruthy();
    await screen.findByRole("navigation", { name: "Main" }); // once the session is known
    expect(document.title).toBe("Page not found · Re:Zero DB");
    // It sits in the shell, so the top bar is still there.
    expect(screen.getByRole("navigation", { name: "Main" })).toBeTruthy();
    const sectionLinks = within(screen.getByRole("navigation", { name: "Sections" }))
      .getAllByRole("link")
      .map((l) => l.textContent);
    expect(sectionLinks).toEqual(["Reading", "Side content", "Explore"]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Go to Home" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("leads to sign-in when nobody is signed in", async () => {
    fakeServer(signedOut);
    open("/nowhere-at-all");
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Go to sign-in" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
  });
});

describe("the gear", () => {
  it("is the current item on every page of Settings, with a dot until What’s new is read", async () => {
    fakeServer({ ...signedIn, "GET /api/v1/whats-new": { status: 200, body: { phases: [] } } });
    const router = open("/settings/about");
    const gear = await screen.findByRole("link", { name: "Settings" });
    expect(gear.getAttribute("data-status")).toBe("active");
    expect(gear.getAttribute("aria-describedby")).toBe("shell-mark");
    expect(document.getElementById("shell-mark")?.textContent).toBe("Something new");
    // The room's list has the same dot, in words.
    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: /^What’s new\s*New$/ }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/whats-new");
      expect(gear.getAttribute("aria-describedby")).toBeNull();
    });
    expect(gear.getAttribute("data-status")).not.toBe("active");
    expect(localStorage.getItem("rezero.news")).toBe(__APP_VERSION__);
  });
});

describe("the red dot", () => {
  const known = (client: QueryClient, view: object) =>
    act(async () => {
      client.setQueryData(["sheet"], view);
      await new Promise((done) => setTimeout(done, 0)); // the cache tells its listeners a moment later
    });

  it("is red with the line's own words while the line at the top of Settings is red", async () => {
    fakeServer(signedIn);
    const { client } = openWith("/daily-log");
    const gear = await screen.findByRole("link", { name: "Settings" });
    const mark = () => document.getElementById("shell-mark");
    expect(mark()?.textContent).toBe("Something new");
    expect(mark()?.className).toContain("bg-action-edge");
    await known(client, sheets.behind); // it wins over What's new
    expect(gear.getAttribute("aria-describedby")).toBe("shell-mark");
    expect(mark()?.textContent).toBe("Your sheet is behind");
    expect(mark()?.className).toContain("bg-danger");
    await known(client, sheets.good);
    expect(mark()?.textContent).toBe("Something new");
    localStorage.setItem("rezero.news", __APP_VERSION__);
  });

  it("stands on Explore in the installed app, whose pages have no gear", async () => {
    fakeServer(signedIn);
    media([phone, "(display-mode: standalone)"]);
    // jsdom draws nothing; the sheet knows the bar by its height.
    const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(56);
    const { client } = openWith("/daily-log");
    const explore = await screen.findByRole("button", { name: /^Explore/ });
    expect(explore.textContent).toBe("Explore");
    await known(client, sheets.behind);
    expect(explore.textContent).toBe("ExploreSettings: Your sheet is behind");
    await userEvent.setup().click(explore);
    const settings = await screen.findByRole("link", { name: /^Settings/ });
    expect(document.getElementById("sm-news")?.textContent).toBe("Your sheet is behind");
    expect(settings.querySelector(".sm-red")).not.toBeNull();
    height.mockRestore();
  });
});

describe("the motion switch on the Settings page", () => {
  it("offers Full, Reduced and Off, with Full chosen, and applies a choice at once", async () => {
    fakeServer(signedIn);
    open("/settings");
    const group = await screen.findByRole("radiogroup", { name: "How much moves" });
    const full = within(group).getByRole("radio", { name: /^Full/ });
    expect((full as HTMLInputElement).checked).toBe(true);
    const user = userEvent.setup();
    await user.click(within(group).getByRole("radio", { name: /^Reduced/ }));
    expect(document.documentElement.dataset.motion).toBe("reduced");
    expect(localStorage.getItem("rezero.motion")).toBe("reduced");
  });

  it("moves and chooses with the arrow keys", async () => {
    fakeServer(signedIn);
    open("/settings");
    const group = await screen.findByRole("radiogroup", { name: "How much moves" });
    const user = userEvent.setup();
    within(group).getByRole("radio", { name: /^Full/ }).focus();
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(document.documentElement.dataset.motion).toBe("off");
    expect(within(group).getByRole<HTMLInputElement>("radio", { name: /^Off/ }).checked).toBe(true);
  });

  it("says when the device's own setting wins", async () => {
    fakeServer(signedIn);
    media(["(prefers-reduced-motion: reduce)"]);
    localStorage.setItem("rezero.motion", "reduced");
    open("/settings");
    expect(await screen.findByText(/Your device’s reduce-motion setting is on/)).toBeTruthy();
  });

  it("switches the installed-app preview on and off", async () => {
    fakeServer(signedIn);
    media([phone]);
    open("/dev/components"); // a developer aid there, not in Settings (phase 20)
    const user = userEvent.setup();
    const toggle = await screen.findByRole("switch", {
      name: "Preview the installed app’s bottom bar",
    });
    expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
    await user.click(toggle);
    expect(await screen.findByRole("navigation", { name: "Sections" })).toBeTruthy();
    expect(localStorage.getItem("rezero.installed-preview")).toBe("1");
    await user.click(toggle);
    await waitFor(() => {
      expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
    });
  });
});
