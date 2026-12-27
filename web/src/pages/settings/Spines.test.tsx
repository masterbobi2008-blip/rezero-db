import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SnackbarRegion, snackbar } from "../../components/Snackbar";
import { fakeServer } from "../../test-server";
import { Spines } from "./Spines";

// Real spines (phase 39.1): upload, replace and remove, and nothing shown for a later volume.
afterEach(() => {
  cleanup();
  snackbar.clear();
  vi.unstubAllGlobals();
});

const picture = "/api/v1/media/files/made-up/thumb";
const volumes = [
  { number: 1, stored: true, image: picture },
  { number: 2, stored: false },
  { number: 9, stored: true },
];
const uploads = {
  "POST /api/v1/media/uploads": {
    status: 200,
    body: { id: "ticket", url: "https://store.test/up", headers: {} },
  },
  "PUT /up": { status: 200 },
  "POST /api/v1/media/uploads/ticket/finish": { status: 200, body: { file: "the-file" } },
};

async function open(volume: number, replies: Parameters<typeof fakeServer>[0] = {}) {
  const sent = fakeServer({
    "GET /api/v1/views/spines": { status: 200, body: { volumes } },
    ...replies,
  });
  // The store is asked with an address, not a Request like the API's client.
  const ask = globalThis.fetch;
  vi.stubGlobal("fetch", (input: Request | string, init?: RequestInit) =>
    ask(typeof input === "string" ? new Request(input, { ...init, body: '"bytes"' }) : input),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const again = vi.spyOn(client, "invalidateQueries");
  const { container } = render(
    <QueryClientProvider client={client}>
      <Spines />
      <SnackbarRegion />
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  const choose = await screen.findByRole("button", { name: /Volume/ });
  await waitFor(() => {
    expect((choose as HTMLButtonElement).disabled).toBe(false);
  });
  await user.click(choose);
  await user.click(await screen.findByRole("option", { name: `Volume ${String(volume)}` }));
  return { sent, again, user, container };
}

const choose = async (container: HTMLElement, user: ReturnType<typeof userEvent.setup>) => {
  const input = container.querySelector<HTMLInputElement>("input[type=file]");
  if (input === null) throw new Error("no file picker");
  await user.upload(input, new File(["bytes"], "a.png", { type: "image/png" }));
};

describe("Spines", () => {
  it("uploads one and gives it to the volume", async () => {
    const { sent, again, user, container } = await open(2, {
      ...uploads,
      "PUT /api/v1/volumes/2/spine": { status: 204 },
    });
    expect(screen.getByText("No spine yet.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove spine" })).toBeNull();
    screen.getByRole("button", { name: "Upload spine" });
    await choose(container, user);
    await screen.findByText("Spine set");
    expect(sent.find((s) => s.path === "/api/v1/media/uploads")?.body).toMatchObject({
      purpose: "spine",
    });
    expect(sent.find((s) => s.path === "/api/v1/volumes/2/spine")?.body).toEqual({
      file: "the-file",
    });
    expect(again).toHaveBeenCalledWith({ queryKey: ["views"] });
  });

  it("says the server's words when the picture is refused", async () => {
    const { user, container } = await open(1, {
      ...uploads,
      "POST /api/v1/media/uploads/ticket/finish": {
        status: 422,
        body: { detail: "A spine has to be taller than it is wide." },
      },
    });
    screen.getByRole("button", { name: "Replace spine" });
    await choose(container, user);
    await screen.findByText("A spine has to be taller than it is wide.");
  });

  it("shows a reached volume's spine and removes it", async () => {
    const { sent, user } = await open(1, { "DELETE /api/v1/volumes/1/spine": { status: 204 } });
    expect(screen.getByRole("img", { name: "The spine of Volume 1" }).getAttribute("src")).toBe(
      picture,
    );
    await user.click(screen.getByRole("button", { name: "Remove spine" }));
    await screen.findByText("Spine removed");
    expect(sent.some((s) => s.method === "DELETE")).toBe(true);
  });

  it("says only that one is stored for a volume not reached", async () => {
    await open(9);
    expect(screen.getByText("A spine is stored.")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });
});
