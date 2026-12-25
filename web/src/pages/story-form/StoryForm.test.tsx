import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropAllViews } from "../../api/kept";
import { snackbar } from "../../components/Snackbar";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import { sampleView } from "../side-content/fixture";
import * as made from "./fixture";
import type { Values } from "./model";

// Add entry and Edit story on a pretend server (phase 36), as Bobi's picks describe them: what
// is sent, what a refused save and a change made elsewhere show, and the leave question.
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

type Replies = Parameters<typeof fakeServer>[0];
const id = "00000000-0000-4000-8000-000000000001";

function open(address: string, replies: Replies = {}) {
  const all: Replies = {
    "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
    "GET /api/v1/views/story-form": { status: 200, body: { choices: made.choices } },
    [`GET /api/v1/views/story-form/${id}`]: {
      status: 200,
      body: { id, toConfirm: true, values: made.toConfirmStory, choices: made.choices },
    },
    "GET /api/v1/views/side-content": { status: 200, body: sampleView },
    "POST /api/v1/previews/story": { status: 200, body: { problems: [] } },
    ...replies,
  };
  const sent = fakeServer(all);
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
  return { router, user: userEvent.setup(), sent, replies: all };
}

const add = (replies?: Replies) => open("/side-content/new", replies);
const edit = (replies?: Replies) => open(`/side-content/${id}/edit`, replies);
const nameBox = () => screen.findByRole("textbox", { name: "Name" });
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const saves = (sent: ReturnType<typeof fakeServer>) =>
  sent.filter((s) => s.method === "PUT" || s.path === "/api/v1/side-stories");

describe("adding a story", () => {
  it("sends what was typed once, and goes to the list", async () => {
    const { user, sent, router } = add({
      "POST /api/v1/side-stories": { status: 200, body: { id } },
    });
    await user.type(await nameBox(), "The Harbour Bell");
    await user.click(button(/Arc$/));
    await user.click(await screen.findByRole("option", { name: "Arc 2" }));
    await user.click(button("Add entry"));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/side-content");
    });
    const [save] = saves(sent);
    const body = save?.body as { opId: string; values: Values };
    expect(body.opId).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.values.name).toBe("The Harbour Bell");
    expect(body.values.arc).toBe("a2");
    expect(await screen.findByText("Entry added")).toBeTruthy();
  });

  it("lists the problems the server's check found, and sends nothing", async () => {
    const { user, sent } = add({
      "POST /api/v1/previews/story": {
        status: 200,
        body: { problems: [{ field: "arc", message: "Pick an arc." }] },
      },
    });
    await user.type(await nameBox(), "The Harbour Bell");
    await waitFor(() => {
      expect(sent.some((s) => s.path === "/api/v1/previews/story")).toBe(true);
    });
    await user.click(button("Add entry"));
    expect(await screen.findByText("1 left to fix")).toBeTruthy();
    expect(saves(sent)).toEqual([]);
  });

  it("lists the problems of a save the server refused", async () => {
    const { user } = add({
      "POST /api/v1/side-stories": {
        status: 422,
        body: {
          title: "Check the fields.",
          status: 422,
          errors: [{ field: "name", code: "invalid", message: "That name is taken." }],
        },
      },
    });
    await user.type(await nameBox(), "The Harbour Bell");
    await user.click(button("Add entry"));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getAllByText(/That name is taken/).length).toBeGreaterThan(0);
  });
});

describe("editing a story", () => {
  it("saves and confirms in one request, with the form as it was opened", async () => {
    const { user, sent } = edit({
      [`PUT /api/v1/side-stories/${id}/form`]: { status: 200, body: { id } },
    });
    const name = await nameBox();
    await user.type(name, " Again");
    await user.click(button("Save and confirm"));
    expect(await screen.findByText("Saved and confirmed")).toBeTruthy();
    expect(saves(sent)).toHaveLength(1);
    expect(saves(sent)[0]?.body).toMatchObject({
      confirm: true,
      start: { name: made.toConfirmStory.name },
      values: { name: `${made.toConfirmStory.name} Again` },
    });
  });

  it("asks field by field when the story changed elsewhere, and saves the picks", async () => {
    const theirs: Values = { ...made.toConfirmStory, pages: "11", status: "reading" };
    const { user, sent, replies } = edit({
      [`PUT /api/v1/side-stories/${id}/form`]: {
        status: 409,
        body: {
          title: "Changed on your other device.",
          status: 409,
          toConfirm: true,
          current: theirs,
          rows: [
            {
              field: "status",
              label: "Status",
              yours: "Completed",
              theirs: "Reading",
              changed: false,
            },
            { field: "pages", label: "Pages", yours: "12", theirs: "11", changed: true },
          ],
        },
      },
    });
    const pages = await screen.findByRole("textbox", { name: "Pages" });
    await user.clear(pages);
    await user.type(pages, "12");
    await user.click(button("Save changes"));
    const dialog = await screen.findByRole("dialog");
    replies[`PUT /api/v1/side-stories/${id}/form`] = { status: 200, body: { id } };
    await user.click(within(dialog).getByRole("button", { name: "Save these" }));
    expect(await screen.findByText("Changes saved")).toBeTruthy();
    const [first, second] = saves(sent).map((s) => s.body as { opId: string; values: Values });
    expect(second?.values).toEqual({ ...theirs, pages: "12" });
    expect((second as unknown as { start: Values }).start).toEqual(theirs);
    expect(second?.opId).not.toBe(first?.opId);
  });

  it("keeps the operation's ID when the same save is tried again", async () => {
    const { user, sent, replies } = edit({
      [`PUT /api/v1/side-stories/${id}/form`]: "offline",
    });
    await user.type(await nameBox(), " Again");
    await user.click(button("Save changes"));
    // The page may say it is offline first: it asks the server again by itself.
    const retry = await screen.findByRole("button", { name: "Try again" });
    replies[`PUT /api/v1/side-stories/${id}/form`] = { status: 200, body: { id } };
    await user.click(retry);
    expect(await screen.findByText("Changes saved")).toBeTruthy();
    const ids = saves(sent).map((s) => (s.body as { opId: string }).opId);
    expect(ids).toHaveLength(2);
    expect(ids[1]).toBe(ids[0]);
  });

  it("asks before leaving with a change, and not without one", async () => {
    const { user, router } = edit();
    await user.type(await nameBox(), " Again");
    await user.click(button("Cancel"));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    await user.click(button("Undo"));
    await user.click(button("Cancel"));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/side-content");
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("says a story that is gone is not found", async () => {
    edit({ [`GET /api/v1/views/story-form/${id}`]: { status: 404 } });
    expect(await screen.findByRole("heading", { name: "Story not found" })).toBeTruthy();
  });
});

describe("the phone's leave question", () => {
  it("is a warning there too", async () => {
    media(["(max-width: 700px)", "(max-width: 1000px)"]);
    const { user } = edit();
    await user.type(await nameBox(), " Again");
    await user.click(button("Cancel"));
    expect(await screen.findByRole("alertdialog")).toBeTruthy();
  });
});

describe("the phone's picker", () => {
  it("takes a second pick in the same list", async () => {
    media(["(max-width: 700px)", "(max-width: 1000px)"]);
    const { user } = edit();
    await nameBox();
    for (const next of ["Arc 3", "Arc 5"]) {
      await user.click(button(/^Arc/));
      await user.click(await screen.findByRole("option", { name: next }));
      await waitFor(() => {
        expect(button(/^Arc/).textContent).toContain(next);
      });
    }
  });
});
