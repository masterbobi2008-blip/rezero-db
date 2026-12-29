import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Schemas } from "../../api/client";
import { snackbar } from "../../components/Snackbar";
import { sendWaiting } from "../../outbox/queue";
import { routeTree } from "../../routeTree.gen";
import type { Entry } from "../../sw/outbox";
import { openStore } from "../../sw/store";
import { day, groups, previewFor } from "./fixture";

// The log page, as Bobi's picks describe it, on a made-up stand-in for the API (phase 25):
// the page shows what the server sends and works nothing out.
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

interface Sent {
  method: string;
  path: string;
  query: string;
  body: Record<string, unknown> | undefined;
}

type Reply = { status: number; body?: unknown } | "offline";
type Handler = (sent: Sent, count: number) => Reply | undefined;

/** The API, made up: the session, the log's views and previews, and what a test adds. */
function serve(extra: Handler = () => undefined, opening = "work-v5"): Sent[] {
  const sent: Sent[] = [];
  const counts = new Map<string, number>();
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url);
    const text = await request.text();
    const s: Sent = {
      method: request.method,
      path: url.pathname,
      query: url.search,
      body: text === "" ? undefined : (JSON.parse(text) as Record<string, unknown>),
    };
    sent.push(s);
    const key = `${s.method} ${s.path}`;
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    const reply = extra(s, count) ?? standard(s, opening);
    if (reply === "offline") throw new TypeError("Failed to fetch");
    const problem = reply.status >= 400;
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { "Content-Type": problem ? "application/problem+json" : "application/json" },
    });
  });
  return sent;
}

function standard(s: Sent, opening: string): Reply {
  const key = `${s.method} ${s.path}`;
  if (key === "GET /api/v1/session") return { status: 200, body: { name: "someone", devices: [] } };
  if (key === "GET /api/v1/views/log") {
    if (s.query.includes("story=nothing")) return { status: 404 };
    const entry = groups.flatMap((g) => g.entries).find((e) => e.id === opening);
    const view: Schemas["LogView"] = {
      day,
      groups,
      opening: { work: opening, from: entry?.from ?? "1", reread: entry?.reread ?? false },
      preview: previewFor({
        work: opening,
        from: entry?.from ?? "1",
        to: "",
        dateMode: "today",
        reread: entry?.reread,
      }),
    };
    return { status: 200, body: view };
  }
  if (key === "POST /api/v1/previews/log") {
    return { status: 200, body: previewFor(s.body as Parameters<typeof previewFor>[0]) };
  }
  return { status: 404 };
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

async function show(path = "/log") {
  const router = open(path);
  await screen.findByRole("heading", { level: 1, name: "Log reading" });
  return router;
}

const box = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const panel = () => screen.getByRole("complementary", { name: "This session" });
const previews = (sent: Sent[]) => sent.filter((s) => s.path === "/api/v1/previews/log");
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("the log page", { timeout: 20000 }, () => {
  it("has one level-1 heading, the landmarks and no sample strip", async () => {
    serve();
    await show();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText("Friday, 11 Dec 2026")).toBeTruthy();
    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Sample data" })).toBeNull();
    expect(screen.queryByText(/Sample data/)).toBeNull();
    expect(within(panel()).getByRole("heading", { level: 2, name: "This session" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Log" })).toBeNull();
  });

  it("opens on the server's item with its next page filled in and Save not yet allowed", async () => {
    const sent = serve();
    await show();
    expect(screen.getByRole("heading", { name: "Volume 5" })).toBeTruthy();
    expect(box("Pages from").value).toBe("121");
    expect(box("Pages to").value).toBe("");
    const save = within(panel()).getByRole("button", { name: "Save session" });
    expect(save.getAttribute("aria-disabled")).toBe("true");
    // The opening answer came with the view: nothing else was asked.
    expect(previews(sent)).toHaveLength(0);
  });

  it("asks the server for ?story= and ?volume=, and says not found for a 404", async () => {
    const sent = serve();
    open("/log?story=abc&volume=7");
    await screen.findByRole("heading", { level: 1, name: "Log reading" });
    const view = sent.find((s) => s.path === "/api/v1/views/log");
    expect(view?.query).toContain("story=abc");
    expect(view?.query).toContain("volume=7");
    cleanup();
    serve();
    open("/log?story=nothing");
    expect(await screen.findByRole("heading", { name: "Not found" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("sets the scene's colours on the page's root", async () => {
    serve();
    await show("/log?scene=winter-night");
    expect(document.documentElement.getAttribute("data-scene")).toBe("winter-night");
  });

  it("shows the server's lines for what is typed, and sends what was typed as text", async () => {
    const user = userEvent.setup();
    const sent = serve();
    await show();
    await user.type(box("Pages to"), "140");
    expect(await within(panel()).findByText("20 pages read · pages 121–140")).toBeTruthy();
    const last = previews(sent).at(-1)?.body;
    expect(last).toMatchObject({ work: "work-v5", from: "121", to: "140", dateMode: "today" });
    const slider = screen.getByRole("slider", { name: "Pages to, on the thread" });
    expect((slider as HTMLInputElement).value).toBe("140");
  });

  it("marks the fields the server complains about and doesn't save", async () => {
    const user = userEvent.setup();
    const sent = serve();
    await show();
    await user.type(box("Pages to"), "300");
    await waitFor(() => {
      expect(box("Pages to").getAttribute("aria-invalid")).toBe("true");
    });
    expect(screen.getAllByText(/ends on page 258/).length).toBeGreaterThan(0);
    const save = within(panel()).getByRole("button", { name: /^Save/ });
    expect(save.getAttribute("aria-disabled")).toBe("true");
    await user.click(save);
    expect(sent.some((s) => s.path === "/api/v1/reading-sessions")).toBe(false);
  });

  it("shows the server's overlap warning, Change pages and Save anyway", async () => {
    const user = userEvent.setup();
    serve();
    await show();
    await user.clear(box("Pages from"));
    await user.type(box("Pages from"), "115");
    await user.type(box("Pages to"), "130");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/115–130/);
    expect(within(panel()).getByRole("button", { name: "Save anyway" })).toBeTruthy();
    expect(screen.getByTestId("overlap-hatch")).toBeTruthy();
    await user.click(within(alert).getByRole("button", { name: "Change pages" }));
    expect(box("Pages from").value).toBe("131");
  });

  it("a last page that isn't known has no slider and an explanation", async () => {
    serve(() => undefined, "work-open");
    await show();
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.getByText(/The last page isn't known yet/)).toBeTruthy();
    const group = screen.getByRole("group", { name: "Set pages to" });
    expect(
      within(group)
        .getByRole("button", { name: /To the end/ })
        .hasAttribute("disabled"),
    ).toBe(true);
  });
});

describe("the thread and the quick buttons", { timeout: 20000 }, () => {
  it("the slider's keys move one page, and Shift moves where the server says", async () => {
    const user = userEvent.setup();
    serve();
    await show();
    await user.type(box("Pages to"), "140");
    const slider = await screen.findByRole("slider", { name: "Pages to, on the thread" });
    await waitFor(() => {
      expect(slider.getAttribute("aria-valuetext")).toBe("Page 140");
    });
    slider.focus();
    await user.keyboard("{ArrowRight}");
    expect(box("Pages to").value).toBe("141");
    await waitFor(() => {
      expect(slider.getAttribute("aria-valuetext")).toBe("Page 141");
    });
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    // The answer for 141 says forward10 is 151.
    await waitFor(() => {
      expect(box("Pages to").value).toBe("151");
    });
  });

  it("the quick buttons set Pages to the server's targets", async () => {
    const user = userEvent.setup();
    serve();
    await show();
    const group = screen.getByRole("group", { name: "Set pages to" });
    await user.click(within(group).getByRole("button", { name: /To the end/ }));
    expect(box("Pages to").value).toBe("258");
    await user.click(within(group).getByRole("button", { name: /\+10/ }));
    expect(box("Pages to").value).toBe("130");
  });
});

describe("Change", { timeout: 20000 }, () => {
  it("lists the server's groups, filters them and says when nothing matches", async () => {
    const user = userEvent.setup();
    serve();
    await show();
    await user.click(screen.getByRole("button", { name: "Change" }));
    const search = await screen.findByRole("searchbox", { name: "Search volumes and stories" });
    expect(document.activeElement).toBe(search);
    expect(screen.getAllByRole("option")).toHaveLength(5);
    await user.type(search, "mill");
    expect(screen.getAllByRole("option")).toHaveLength(2);
    await user.clear(search);
    await user.type(search, "zzzz");
    expect(screen.getByText("Nothing matches “zzzz”.")).toBeTruthy();
  });

  it("picking an item takes its first page and Re-read from the list", async () => {
    const user = userEvent.setup();
    serve();
    await show();
    await user.click(screen.getByRole("button", { name: "Change" }));
    await user.click(await screen.findByRole("option", { name: /A Quiet Week at the Mill/ }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "A Quiet Week at the Mill" })).toBeTruthy();
    });
    expect(box("Pages from").value).toBe("1");
    await user.click(screen.getByRole("button", { name: "More options" }));
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: /Re-read/ }).checked).toBe(true);
  });

  it("on a phone it is a sheet, and the focus returns to Change", async () => {
    media([phoneQuery]);
    const user = userEvent.setup();
    serve();
    await show();
    const change = screen.getByRole("button", { name: "Change" });
    await user.click(change);
    const sheet = await screen.findByRole("dialog", { name: "Pick what you read" });
    await user.click(within(sheet).getByRole("button", { name: "Close the list" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    // The focus comes back a frame after the sheet is gone.
    await waitFor(() => {
      expect(document.activeElement).toBe(change);
    });
  });
});

describe("Save and Cancel", { timeout: 20000 }, () => {
  const saved = (over: Partial<Schemas["ReadingSessionSaved"]> = {}): Reply => ({
    status: 201,
    body: { id: "s1", version: 1, message: "Session logged", askCompleted: false, ...over },
  });

  it("saves with an operation ID, goes back to ?from= and shows the server's words", async () => {
    const user = userEvent.setup();
    const sent = serve((s) => (s.path === "/api/v1/reading-sessions" ? saved() : undefined));
    const router = await show("/log?from=/settings");
    await user.type(box("Pages to"), "130");
    await waitFor(() => {
      expect(
        within(panel()).getByRole("button", { name: "Save session" }).getAttribute("aria-disabled"),
      ).not.toBe("true");
    });
    await user.click(within(panel()).getByRole("button", { name: "Save session" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/settings");
    });
    expect(await screen.findByText("Session logged")).toBeTruthy();
    const post = sent.find((s) => s.path === "/api/v1/reading-sessions");
    // Today is fixed on the device when the person saves (phase 26): the date it means, as
    // "other", and the moment of the tap.
    expect(post?.body).toMatchObject({
      work: "work-v5",
      from: "121",
      to: "130",
      dateMode: "other",
    });
    expect(String(post?.body?.otherDate)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(String(post?.body?.loggedAt)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(String(post?.body?.opId)).toMatch(uuid);
  });

  it("a save that can't reach the server is kept on the device and sent later, with the same ID and the same request", async () => {
    const user = userEvent.setup();
    const sent = serve((s, count) =>
      s.path === "/api/v1/reading-sessions" ? (count === 1 ? "offline" : saved()) : undefined,
    );
    const router = await show("/log?from=/settings");
    await user.type(box("Pages to"), "130");
    const save = () => within(panel()).getByRole("button", { name: "Save session" });
    await waitFor(() => {
      expect(save().getAttribute("aria-disabled")).not.toBe("true");
    });
    await user.click(save());
    // Nothing is lost: the page says so, goes back, and the session waits on the device.
    expect(
      await screen.findByText("Saved on this device. It’s sent when you’re back online."),
    ).toBeTruthy();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/settings");
    });
    expect((await (await openStore()).list()).map((e) => e.status)).toEqual(["waiting"]);
    // Back online: it goes out, once, as the very same request.
    expect((await sendWaiting()).sent).toBe(1);
    const posts = sent.filter((s) => s.path === "/api/v1/reading-sessions");
    expect(posts).toHaveLength(2);
    expect(posts[0]?.body?.opId).toBe(posts[1]?.body?.opId);
    expect(posts[0]?.body).toEqual(posts[1]?.body);
    // The app tells the person once, and then forgets it.
    expect(await screen.findByText("Session logged")).toBeTruthy();
    await waitFor(async () => {
      expect(await (await openStore()).list()).toHaveLength(0);
    });
  });

  it("changing the details makes a new operation ID", async () => {
    const user = userEvent.setup();
    const sent = serve((s, count) =>
      s.path === "/api/v1/reading-sessions"
        ? count === 1
          ? { status: 422, body: { title: "x", status: 422, errors: [] } }
          : saved()
        : undefined,
    );
    await show("/log?from=/settings");
    await user.type(box("Pages to"), "130");
    const save = () => within(panel()).getByRole("button", { name: "Save session" });
    await waitFor(() => {
      expect(save().getAttribute("aria-disabled")).not.toBe("true");
    });
    await user.click(save());
    await screen.findByText(/Some details need fixing/);
    await user.type(box("Pages to"), "1");
    await waitFor(() => {
      expect(save().getAttribute("aria-disabled")).not.toBe("true");
    });
    await user.click(save());
    await waitFor(() => {
      expect(sent.filter((s) => s.path === "/api/v1/reading-sessions")).toHaveLength(2);
    });
    const ids = sent.filter((s) => s.path === "/api/v1/reading-sessions").map((s) => s.body?.opId);
    expect(ids[0]).not.toBe(ids[1]);
  });

  it("refuses to go back to an address outside the app, and Cancel says nothing", async () => {
    const user = userEvent.setup();
    serve();
    const router = await show("/log?from=https://example.com/x");
    await user.click(within(panel()).getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(screen.queryByText(/Session logged/)).toBeNull();
  });

  it("the last page asks Set Completed?; Escape is Not now and keeps the session's words", async () => {
    const user = userEvent.setup();
    serve((s) =>
      s.path === "/api/v1/reading-sessions"
        ? saved({
            askCompleted: true,
            story: { id: "work-v5", version: 4, status: "reading" },
            completedMessage: "Session logged. Volume 5 is now Completed.",
          })
        : undefined,
    );
    const router = await show("/log?from=/settings");
    await user.type(box("Pages to"), "258");
    const save = () => within(panel()).getByRole("button", { name: "Save session" });
    await waitFor(() => {
      expect(save().getAttribute("aria-disabled")).not.toBe("true");
    });
    await user.click(save());
    const dialog = await screen.findByRole("dialog", { name: /Set as completed\?/ });
    expect(within(dialog).getByRole("button", { name: "Set completed" })).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/settings");
    });
    expect(await screen.findByText("Session logged")).toBeTruthy();
  });

  it("Set completed saves the status with the story's version and shows the server's words", async () => {
    const user = userEvent.setup();
    const sent = serve((s) => {
      if (s.path === "/api/v1/reading-sessions") {
        return saved({
          askCompleted: true,
          story: { id: "work-v5", version: 4, status: "reading" },
          completedMessage: "Session logged. Volume 5 is now Completed.",
        });
      }
      if (s.path === "/api/v1/side-stories/work-v5/status") {
        return { status: 200, body: { id: "work-v5", version: 5, status: "completed" } };
      }
      return undefined;
    });
    const router = await show("/log?from=/settings");
    await user.type(box("Pages to"), "258");
    const save = () => within(panel()).getByRole("button", { name: "Save session" });
    await waitFor(() => {
      expect(save().getAttribute("aria-disabled")).not.toBe("true");
    });
    await user.click(save());
    const dialog = await screen.findByRole("dialog", { name: /Set as completed\?/ });
    await user.click(within(dialog).getByRole("button", { name: "Set completed" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/settings");
    });
    expect(await screen.findByText("Session logged. Volume 5 is now Completed.")).toBeTruthy();
    const status = sent.find((s) => s.path === "/api/v1/side-stories/work-v5/status");
    expect(status?.body).toEqual({ baseVersion: 4, status: "completed" });
  });
});

describe("Edit session", { timeout: 20000 }, () => {
  const session: Schemas["ReadingSessionView"] = {
    id: "s1",
    version: 3,
    day,
    form: {
      work: "work-v5",
      from: "121",
      to: "130",
      dateMode: "yesterday",
      otherDate: "",
      reread: false,
      estimated: true,
      notes: "A made-up note",
      otherTitle: "",
      otherPages: "",
    },
    preview: {
      ...previewFor({
        work: "work-v5",
        from: "121",
        to: "130",
        dateMode: "yesterday",
        editing: "s1",
      }),
    },
    heading: "Edit session",
    saveLabel: "Save changes",
  };
  const handler: Handler = (s) =>
    s.path === "/api/v1/reading-sessions/s1" && s.method === "GET"
      ? { status: 200, body: session }
      : undefined;

  it("opens the saved values with Save changes, and its item can't change", async () => {
    serve(handler);
    open("/log/s1/edit");
    await screen.findByRole("heading", { level: 1, name: "Edit session" });
    expect(box("Pages from").value).toBe("121");
    expect(box("Pages to").value).toBe("130");
    expect(within(panel()).getByRole("button", { name: "Save changes" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Change" })).toBeNull();
    expect(screen.getByRole("button", { name: "Delete session" })).toBeTruthy();
  });

  it("deletes at once with no question, goes to the Daily Log, and says so with Undo", async () => {
    const user = userEvent.setup();
    const sent = serve((s) =>
      s.method === "DELETE" && s.path === "/api/v1/reading-sessions/s1"
        ? { status: 200, body: { id: "s1", version: 4, message: "Session deleted" } }
        : handler(s, 1),
    );
    const router = open("/log/s1/edit?from=/settings");
    await screen.findByRole("heading", { level: 1, name: "Edit session" });
    await user.click(screen.getByRole("button", { name: "Delete session" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/daily-log");
    });
    expect(await screen.findByText("Session deleted")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
    const del = sent.find((s) => s.method === "DELETE");
    expect(del?.query).toContain("baseVersion=3");
    expect(del?.query).toMatch(/opId=[0-9a-f-]{36}/);
  });

  it("stays on the page and says so when the session changed somewhere else", async () => {
    const user = userEvent.setup();
    serve((s) =>
      s.method === "DELETE"
        ? { status: 409, body: { status: 409, title: "Changed" } }
        : handler(s, 1),
    );
    const router = open("/log/s1/edit");
    await screen.findByRole("heading", { level: 1, name: "Edit session" });
    await user.click(screen.getByRole("button", { name: "Delete session" }));
    expect(
      await screen.findByText(
        "This session was changed somewhere else. Reload the page to see it.",
      ),
    ).toBeTruthy();
    expect(router.state.location.pathname).toBe("/log/s1/edit");
  });

  it("saves a change with the version it opened on", async () => {
    const user = userEvent.setup();
    const sent = serve((s) => {
      if (s.method === "PATCH" && s.path === "/api/v1/reading-sessions/s1") {
        return { status: 200, body: { id: "s1", version: 4, message: "Session updated" } };
      }
      return handler(s, 1);
    });
    const router = open("/log/s1/edit?from=/settings");
    await screen.findByRole("heading", { level: 1, name: "Edit session" });
    await user.clear(box("Pages to"));
    await user.type(box("Pages to"), "135");
    await waitFor(() => {
      expect(previews(sent).at(-1)?.body).toMatchObject({ to: "135" });
    });
    await waitFor(() => {
      expect(
        within(panel()).getByRole("button", { name: "Save changes" }).getAttribute("aria-disabled"),
      ).not.toBe("true");
    });
    await user.click(within(panel()).getByRole("button", { name: "Save changes" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/settings");
    });
    expect(await screen.findByText("Session updated")).toBeTruthy();
    const patch = sent.find((s) => s.method === "PATCH");
    expect(patch?.body).toMatchObject({
      baseVersion: 3,
      work: "work-v5",
      from: "121",
      to: "135",
      notes: "A made-up note",
    });
    // The preview asked while editing names the session, so its own pages aren't counted twice.
    expect(previews(sent).at(-1)?.body).toMatchObject({ editing: "s1" });
  });

  it("a session that isn't there says not found", async () => {
    serve();
    open("/log/missing/edit");
    expect(await screen.findByRole("heading", { name: "Not found" })).toBeTruthy();
  });
});

describe("the phone", { timeout: 20000 }, () => {
  it("shows the Save bar and the server's −1 / +1 targets, and no panel buttons", async () => {
    media([phoneQuery]);
    const user = userEvent.setup();
    serve();
    await show();
    expect(screen.getByRole("button", { name: "One page less" })).toBeTruthy();
    expect(within(panel()).queryByRole("button", { name: /^Save/ })).toBeNull();
    expect(screen.getByRole("button", { name: /^Save/ })).toBeTruthy();
    await user.type(box("Pages to"), "130");
    await screen.findByText("10 pages read · pages 121–130");
    await user.click(screen.getByRole("button", { name: "One page more" }));
    await waitFor(() => {
      expect(box("Pages to").value).toBe("131");
    });
  });
});

describe("Offline (phase 26)", { timeout: 30000 }, () => {
  // One visit with the server, so a copy of the opening view is kept; then the same page again
  // with no connection at all.
  async function goOffline() {
    serve();
    await show();
    await waitFor(async () => {
      expect(await (await openStore()).getView("views|log||")).toBeDefined();
    });
    cleanup();
    return serve(() => "offline");
  }

  it("opens on the kept copy, says it is offline and as of when, and checks nothing", async () => {
    await goOffline();
    await show("/log?from=/settings");
    expect(await screen.findByText(/^As of \d/)).toBeTruthy();
    expect(
      await screen.findByText(
        "You’re offline. Sessions you save wait on this device and are sent when you’re back.",
      ),
    ).toBeTruthy();
    const here = within(panel());
    expect(
      here.getByText("You’re offline. This session waits on this device until you’re back."),
    ).toBeTruthy();
    expect(here.getByText("The pages are checked when it’s sent.")).toBeTruthy();
    // Nothing the server makes is shown as if it were live.
    expect(screen.queryByRole("button", { name: "To the end" })).toBeNull();
    expect(screen.queryByRole("slider")).toBeNull();
  });

  it("keeps the session on the device when Save is pressed, with the day fixed", async () => {
    const user = userEvent.setup();
    await goOffline();
    const router = await show("/log?from=/settings");
    await user.type(box("Pages to"), "130");
    const save = within(panel()).getByRole("button", { name: "Save session" });
    expect(save.getAttribute("aria-disabled")).not.toBe("true");
    await user.click(save);
    expect(
      await screen.findByText("Saved on this device. It’s sent when you’re back online."),
    ).toBeTruthy();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/settings");
    });
    const [entry] = await (await openStore()).list();
    expect(entry?.status).toBe("waiting");
    expect(JSON.parse(entry?.body ?? "{}")).toMatchObject({
      work: "work-v5",
      to: "130",
      dateMode: "other",
    });
    expect(entry?.shown.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("says what is missing instead of keeping an empty session", async () => {
    const user = userEvent.setup();
    await goOffline();
    await show("/log?from=/settings");
    await user.click(within(panel()).getByRole("button", { name: "Save session" }));
    expect((await screen.findAllByText("Enter the page you reached.")).length).toBeGreaterThan(0);
    expect(await (await openStore()).list()).toHaveLength(0);
  });

  it("shows a session already waiting for the item, since the page doesn't know about it", async () => {
    const user = userEvent.setup();
    await goOffline();
    await show("/log?from=/settings");
    await user.type(box("Pages to"), "130");
    await user.click(within(panel()).getByRole("button", { name: "Save session" }));
    await screen.findByText("Saved on this device. It’s sent when you’re back online.");
    cleanup();
    serve(() => "offline");
    await show("/log?from=/settings");
    expect(await screen.findByText("1 session waiting to send:")).toBeTruthy();
    expect(screen.getByText(/^Pages 121–130 · \d+ \w+ \d{4}$/)).toBeTruthy();
  });
});

describe("Fixing a session the server refused (phase 26)", { timeout: 30000 }, () => {
  const refused: Entry = {
    opId: "0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c01",
    body: JSON.stringify({
      opId: "0192f3a8-5b1c-7c3e-9a4d-2f6e8b1d0c01",
      work: "work-v5",
      from: "121",
      to: "999",
      dateMode: "other",
      otherDate: "2026-12-10",
      reread: false,
      estimated: true,
      otherTitle: "",
      otherPages: "",
      notes: "A made-up note",
      loggedAt: "2026-12-10T10:00:00.000Z",
    }),
    shown: { work: "work-v5", title: "Volume 5", from: "121", to: "999", date: "2026-12-10" },
    createdAt: "2026-12-10T10:00:00.000Z",
    status: "refused",
    problem: { status: 422, fields: [{ field: "to", message: "Past the last page." }] },
  };

  it("opens with its details, and saving it sends a new save and removes the refused one", async () => {
    const user = userEvent.setup();
    await (await openStore()).put(refused);
    const sent = serve((s) =>
      s.path === "/api/v1/reading-sessions"
        ? {
            status: 201,
            body: { id: "s1", version: 1, message: "Session logged", askCompleted: false },
          }
        : undefined,
    );
    const router = await show(`/log?from=/settings&fix=${refused.opId}`);
    await waitFor(() => {
      expect(box("Pages to").value).toBe("999");
    });
    expect(box("Pages from").value).toBe("121");
    expect(screen.getByLabelText<HTMLInputElement>("Other date").value).toBe("2026-12-10");
    await user.clear(box("Pages to"));
    await user.type(box("Pages to"), "140");
    const save = () => within(panel()).getByRole("button", { name: "Save session" });
    await waitFor(() => {
      expect(save().getAttribute("aria-disabled")).not.toBe("true");
    });
    await user.click(save());
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/settings");
    });
    const post = sent.find((s) => s.path === "/api/v1/reading-sessions");
    expect(post?.body).toMatchObject({ work: "work-v5", to: "140", otherDate: "2026-12-10" });
    expect(post?.body?.opId).not.toBe(refused.opId); // a new save, not the refused one again
    expect((await (await openStore()).list()).map((e) => e.opId)).not.toContain(refused.opId);
  });
});
