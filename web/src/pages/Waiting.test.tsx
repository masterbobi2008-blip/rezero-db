import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { snackbar } from "../components/Snackbar";
import { routeTree } from "../routeTree.gen";
import type { Entry } from "../sw/outbox";
import { openStore } from "../sw/store";
import { homeView } from "./home/fixture";

// "Waiting to send" and Home's chip (phase 26, D15 N1), on a made-up API.
// Home is a whole page now (phase 29): in jsdom it can take a while when every test file runs at once.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

afterEach(() => {
  snackbar.clear();
  cleanup();
  vi.unstubAllGlobals();
});

const entry = (opId: string, over: Partial<Entry> = {}): Entry => ({
  opId,
  body: JSON.stringify({ opId, work: "work-v5", from: "121", to: "130" }),
  shown: { work: "work-v5", title: "Volume 5", from: "121", to: "130", date: "2026-12-19" },
  createdAt: "2026-12-19T10:00:00.000Z",
  status: "waiting",
  ...over,
});

const home = homeView({ today: "2026-12-19", journeyDay: 172 });

function serve(extra: (method: string, path: string) => Response | undefined = () => undefined) {
  const sent: string[] = [];
  vi.stubGlobal("fetch", (request: Request) => {
    const { pathname } = new URL(request.url);
    sent.push(`${request.method} ${pathname}`);
    const reply = extra(request.method, pathname);
    if (reply !== undefined) return Promise.resolve(reply);
    const json = (body: unknown) =>
      Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    if (pathname === "/api/v1/session") return json({ name: "someone", devices: [] });
    if (pathname === "/api/v1/views/home") return json(home);
    if (pathname === "/api/v1/health") return json({ version: "0.26" });
    // Unless a test says otherwise, the server can not be reached to send a save: it waits.
    if (pathname === "/api/v1/reading-sessions")
      return Promise.reject(new TypeError("Failed to fetch"));
    return Promise.resolve(new Response(null, { status: 404 }));
  });
  return sent;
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

describe("Home's chip", () => {
  it("says how many sessions wait to send, and leads to the list", async () => {
    const store = await openStore();
    await store.put(entry("a"));
    await store.put(entry("b", { createdAt: "2026-12-19T10:01:00.000Z" }));
    serve();
    open("/");
    const chip = await screen.findByRole("link", { name: "2 sessions waiting to send" });
    expect(chip.getAttribute("href")).toBe("/waiting");
  });

  it("says so when the server refused one, because that needs the person", async () => {
    await (
      await openStore()
    ).put(entry("a", { status: "refused", problem: { status: 422, fields: [] } }));
    serve();
    open("/");
    expect(await screen.findByRole("link", { name: "1 session couldn’t be sent" })).toBeTruthy();
  });

  it("shows nothing when nothing waits", async () => {
    serve();
    open("/");
    await screen.findByRole("heading", { name: "172 days into your journey" });
    expect(screen.queryByRole("link", { name: /waiting to send|couldn’t be sent/ })).toBeNull();
  });
});

describe("the Waiting to send page", () => {
  it("lists what waits and what was refused, with the server's reason", async () => {
    const store = await openStore();
    await store.put(entry("a"));
    await store.put(
      entry("b", {
        status: "refused",
        problem: { status: 422, fields: [{ field: "to", message: "Past the last page." }] },
        shown: { work: "work-v5", title: "Volume 6", from: "1", to: "999", date: "2026-12-18" },
      }),
    );
    serve();
    open("/waiting");
    expect(await screen.findByRole("heading", { level: 1, name: "Waiting to send" })).toBeTruthy();
    expect(screen.getByText("Pages 121–130 · 19 Dec 2026")).toBeTruthy();
    expect(screen.getByText("Couldn’t send. Past the last page.")).toBeTruthy();
    expect(screen.getByText("Pages 1–999 · 18 Dec 2026")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fix it" })).toBeTruthy();
  });

  it("says when there is nothing", async () => {
    serve();
    open("/waiting");
    expect(await screen.findByText(/Nothing is waiting/)).toBeTruthy();
  });

  it("Discard asks first, then removes the session", async () => {
    const user = userEvent.setup();
    await (
      await openStore()
    ).put(entry("b", { status: "refused", problem: { status: 404, fields: [] } }));
    serve();
    open("/waiting");
    expect(await screen.findByText("Couldn’t send. That item isn’t there any more.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    const ask = screen.getByRole("group", { name: "Discard this session" });
    expect((await (await openStore()).list()).length).toBe(1); // not yet
    await user.click(within(ask).getByRole("button", { name: "Yes, discard it" }));
    await waitFor(async () => {
      expect(await (await openStore()).list()).toHaveLength(0);
    });
  });

  it("Fix it opens Log reading with the session's details", async () => {
    const user = userEvent.setup();
    await (
      await openStore()
    ).put(entry("b", { status: "refused", problem: { status: 422, fields: [] } }));
    serve();
    const router = open("/waiting");
    await user.click(await screen.findByRole("button", { name: "Fix it" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/log");
    });
    expect(router.state.location.search).toMatchObject({ fix: "b" });
  });

  it("Send now sends what waits, and the app says so once", async () => {
    const user = userEvent.setup();
    await (await openStore()).put(entry("a"));
    const sent = serve((method, path) =>
      method === "POST" && path === "/api/v1/reading-sessions"
        ? new Response(JSON.stringify({ message: "Session logged", askCompleted: false }), {
            status: 201,
          })
        : undefined,
    );
    open("/waiting");
    await user.click(await screen.findByRole("button", { name: "Send 1 session now" }));
    expect(await screen.findByText("Session logged")).toBeTruthy();
    await waitFor(async () => {
      expect(await (await openStore()).list()).toHaveLength(0);
    });
    expect(sent.filter((s) => s === "POST /api/v1/reading-sessions")).toHaveLength(1);
  });
});
