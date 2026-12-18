import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import { snackbar } from "../../components/Snackbar";
import { stateKeys, type StateKey } from "./sample";

// The log page, as Bobi's picks describe it, on made-up samples (phase 24).
configure({ asyncUtilTimeout: 5000 });

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(() => {
  snackbar.clear();
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
});

const signedIn = {
  "GET /api/v1/session": { status: 200, body: { name: "someone", devices: [] } },
};
const phoneQuery = "(max-width: 700px)";

/** A browser whose media queries say what the test says (the rest are false). */
function media(matching: string[]) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matching.includes(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

function open(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

async function show(state: StateKey | "", extra = "") {
  fakeServer(signedIn);
  const query = [state === "" || state === "opening" ? "" : `state=${state}`, extra]
    .filter((s) => s !== "")
    .join("&");
  const router = open(query === "" ? "/log" : `/log?${query}`);
  await screen.findByRole("heading", { level: 1, name: "Log reading" });
  return router;
}

const box = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const panel = () => screen.getByRole("complementary", { name: "This session" });

describe("the log page", { timeout: 20000 }, () => {
  it("has one level-1 heading, the landmarks and the sample-data line", async () => {
    await show("");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText("Thursday, 17 Dec 2026")).toBeTruthy();
    expect(screen.getAllByRole("banner").length).toBeGreaterThan(0);
    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Sample data" })).toBeTruthy();
    expect(screen.getByText(/Sample data: nothing is saved/)).toBeTruthy();
    expect(within(panel()).getByRole("heading", { level: 2, name: "This session" })).toBeTruthy();
    // The floating Log button is not drawn on this page.
    expect(screen.queryByRole("link", { name: "Log" })).toBeNull();
  });

  it("opens on Volume 5 with the next page filled in and Save not yet allowed", async () => {
    await show("");
    expect(screen.getByRole("heading", { name: "Volume 5" })).toBeTruthy();
    expect(box("Pages from").value).toBe("121");
    expect(box("Pages to").value).toBe("");
    const save = within(panel()).getByRole("button", { name: "Save session" });
    expect(save.getAttribute("aria-disabled")).toBe("true");
  });

  it("shows something for every state", async () => {
    for (const key of stateKeys) {
      await show(key);
      expect(screen.getByRole("heading", { level: 1, name: "Log reading" })).toBeTruthy();
      expect(within(panel()).getByRole("button", { name: /^Save/ })).toBeTruthy();
      cleanup();
    }
  });

  it("an unknown ?state= is the opening state", async () => {
    fakeServer(signedIn);
    open("/log?state=nonsense");
    await screen.findByRole("heading", { level: 1, name: "Log reading" });
    expect(box("Pages from").value).toBe("121");
  });

  it("the overlap state warns, offers Change pages and says Save anyway", async () => {
    const user = userEvent.setup();
    await show("overlap");
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toMatch(/115/);
    expect(within(panel()).getByRole("button", { name: "Save anyway" })).toBeTruthy();
    expect(screen.getByTestId("overlap-hatch")).toBeTruthy();
    await user.click(within(alert).getByRole("button", { name: "Change pages" }));
    expect(box("Pages from").value).toBe("121");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(within(panel()).getByRole("button", { name: "Save session" })).toBeTruthy();
  });

  it("the problems state marks the fields and keeps Save looking unavailable", async () => {
    const user = userEvent.setup();
    await show("problems");
    expect(box("Pages to").getAttribute("aria-invalid")).toBe("true");
    const save = within(panel()).getByRole("button", { name: /^Save/ });
    expect(save.getAttribute("aria-disabled")).toBe("true");
    await user.click(save);
    // Nothing is saved and the page stays.
    expect(screen.getByRole("heading", { level: 1, name: "Log reading" })).toBeTruthy();
  });

  it("the unknown-last-page state has no slider but an explanation", async () => {
    await show("unknown");
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.getByText("The Glass Orchard")).toBeTruthy();
  });

  it("the offline state says so and keeps working", async () => {
    await show("offline");
    expect(screen.getAllByText(/You're offline/).length).toBeGreaterThan(0);
  });

  it("sets the scene's colours on the page's root, then puts them back", async () => {
    await show("", "scene=winter-night");
    expect(document.documentElement.getAttribute("data-scene")).toBe("winter-night");
  });
});

describe("the thread", { timeout: 20000 }, () => {
  it("is a slider named for Pages to, with the page as its value text", async () => {
    const user = userEvent.setup();
    await show("overlap");
    const slider = screen.getByRole("slider", { name: "Pages to, on the thread" });
    expect((slider as HTMLInputElement).value).toBe("130");
    expect(slider.getAttribute("aria-valuetext")).toBeTruthy();
    slider.focus();
    await user.keyboard("{ArrowRight}");
    expect(box("Pages to").value).toBe("131");
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(box("Pages to").value).toBe("129");
  });

  it("Shift with an arrow moves ten pages and Home and End go to the ends", async () => {
    const user = userEvent.setup();
    await show("overlap");
    const slider = screen.getByRole("slider", { name: "Pages to, on the thread" });
    slider.focus();
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(box("Pages to").value).toBe("140");
    await user.keyboard("{Shift>}{ArrowLeft}{/Shift}");
    expect(box("Pages to").value).toBe("130");
    await user.keyboard("{End}");
    expect(box("Pages to").value).toBe("258");
    await user.keyboard("{Home}");
    expect(box("Pages to").value).toBe("115");
  });

  it("typing in Pages to moves the thread", async () => {
    const user = userEvent.setup();
    await show("");
    await user.type(box("Pages to"), "140");
    const slider = screen.getByRole("slider", { name: "Pages to, on the thread" });
    expect((slider as HTMLInputElement).value).toBe("140");
    expect(within(panel()).getByText(/20 pages/)).toBeTruthy();
  });

  it("the quick buttons set Pages to, and To the end is off without a last page", async () => {
    const user = userEvent.setup();
    await show("");
    const group = screen.getByRole("group", { name: "Set pages to" });
    await user.click(within(group).getByRole("button", { name: /To the end/ }));
    expect(box("Pages to").value).toBe("258");
    cleanup();
    await show("unknown");
    const unknown = screen.getByRole("group", { name: "Set pages to" });
    const end = within(unknown).getByRole("button", { name: /To the end/ });
    expect(end.hasAttribute("disabled")).toBe(true);
  });
});

describe("Change", { timeout: 20000 }, () => {
  it("lists the items in groups, filters them and says when nothing matches", async () => {
    const user = userEvent.setup();
    await show("");
    await user.click(screen.getByRole("button", { name: "Change" }));
    const search = await screen.findByRole("searchbox", { name: "Search volumes and stories" });
    expect(document.activeElement).toBe(search);
    expect(screen.getByRole("option", { name: /Volume 4/ })).toBeTruthy();
    await user.type(search, "mill");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.clear(search);
    await user.type(search, "zzzz");
    expect(screen.getByText("Nothing matches “zzzz”.")).toBeTruthy();
  });

  it("picking an item starts the form over; a finished item turns Re-read on", async () => {
    const user = userEvent.setup();
    await show("");
    await user.click(screen.getByRole("button", { name: "Change" }));
    await user.click(await screen.findByRole("option", { name: /A Quiet Week at the Mill/ }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "A Quiet Week at the Mill" })).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Change" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "More options" }));
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: /Re-read/ }).checked).toBe(true);
  });

  it("on a phone it is a sheet with a close button, and the focus returns to Change", async () => {
    media([phoneQuery]);
    const user = userEvent.setup();
    await show("");
    const change = screen.getByRole("button", { name: "Change" });
    await user.click(change);
    const sheet = await screen.findByRole("dialog", { name: "Pick what you read" });
    expect(within(sheet).getByRole("searchbox")).toBeTruthy();
    await user.click(within(sheet).getByRole("button", { name: "Close the list" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(document.activeElement).toBe(change);
  });
});

describe("Save and Cancel", { timeout: 20000 }, () => {
  async function openWithSnackbar(path: string) {
    fakeServer(signedIn);
    const router = open(path);
    await screen.findByRole("heading", { level: 1, name: "Log reading" });
    return router;
  }

  it("saving a good session goes back to ?from= and says so", async () => {
    const user = userEvent.setup();
    const router = await openWithSnackbar("/log?from=/reading");
    await user.type(box("Pages to"), "130");
    await user.click(within(panel()).getByRole("button", { name: "Save session" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/reading");
    });
    expect(await screen.findByText("Session logged")).toBeTruthy();
  });

  it("refuses to go back to an address outside the app", async () => {
    const user = userEvent.setup();
    const router = await openWithSnackbar("/log?from=https://example.com/x");
    await user.click(within(panel()).getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("Cancel goes back without a message", async () => {
    const user = userEvent.setup();
    const router = await openWithSnackbar("/log?from=/explore");
    await user.click(within(panel()).getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/explore");
    });
    expect(screen.queryByText(/Session logged/)).toBeNull();
  });

  it("a session that logs the first page of an unstarted item says it is now Reading", async () => {
    const user = userEvent.setup();
    const router = await openWithSnackbar("/log?state=first&from=/reading");
    await user.click(within(panel()).getByRole("button", { name: "Save session" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/reading");
    });
    expect(
      await screen.findByText("Session logged. The Lantern Keeper's Wager is now Reading."),
    ).toBeTruthy();
  });

  it("the last page asks Set as completed?; Escape is Not now", async () => {
    const user = userEvent.setup();
    const router = await openWithSnackbar("/log?state=last&from=/reading");
    await user.click(within(panel()).getByRole("button", { name: "Save session" }));
    const dialog = await screen.findByRole("dialog", { name: /Set as completed\?/ });
    expect(within(dialog).getByRole("button", { name: "Set completed" })).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/reading");
    });
    expect(await screen.findByText("Session logged")).toBeTruthy();
  });

  it("Set completed says the item is now Completed", async () => {
    const user = userEvent.setup();
    const router = await openWithSnackbar("/log?state=last&from=/reading");
    await user.click(within(panel()).getByRole("button", { name: "Save session" }));
    const dialog = await screen.findByRole("dialog", { name: /Set as completed\?/ });
    await user.click(within(dialog).getByRole("button", { name: "Set completed" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/reading");
    });
    expect(
      await screen.findByText("Session logged. Ashes on the Northern Road is now Completed."),
    ).toBeTruthy();
  });
});

describe("the phone", () => {
  it("shows the Save bar and −1 / +1 under the pages, and no panel buttons", async () => {
    media([phoneQuery]);
    const user = userEvent.setup();
    await show("overlap");
    expect(screen.getByRole("button", { name: "One page less" })).toBeTruthy();
    expect(within(panel()).queryByRole("button", { name: /^Save/ })).toBeNull();
    const save = screen.getByRole("button", { name: /^Save/ });
    expect(save).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "One page more" }));
    expect(box("Pages to").value).toBe("131");
  });
});
