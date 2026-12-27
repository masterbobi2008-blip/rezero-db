import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SnackbarRegion, snackbar } from "../../components/Snackbar";
import { fakeServer } from "../../test-server";
import { Covers } from "./Covers";

// "Show all covers" (phase 39): the server keeps it, and a change asks every view again.
afterEach(() => {
  cleanup();
  snackbar.clear();
  vi.unstubAllGlobals();
});

const now = { version: 4, listDensity: "comfortable", showAllCovers: false };

function open(replies: Parameters<typeof fakeServer>[0]) {
  const sent = fakeServer({ "GET /api/v1/settings": { status: 200, body: now }, ...replies });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const again = vi.spyOn(client, "invalidateQueries");
  render(
    <QueryClientProvider client={client}>
      <Covers />
      <SnackbarRegion />
    </QueryClientProvider>,
  );
  return { sent, again, user: userEvent.setup() };
}

const toggle = async () => {
  const found = await screen.findByRole("switch", { name: "Show all covers" });
  await waitFor(() => {
    expect((found as HTMLInputElement).disabled).toBe(false);
  });
  return found as HTMLInputElement;
};

describe("Show all covers", () => {
  it("is off, says that covers can spoil, and saves on the server", async () => {
    const { sent, again, user } = open({
      "PATCH /api/v1/settings": { status: 200, body: { ...now, version: 5, showAllCovers: true } },
    });
    const it = await toggle();
    expect(it.checked).toBe(false);
    expect(screen.getByText(/Covers of volumes you haven’t reached can spoil/)).toBeTruthy();
    await user.click(it);
    await waitFor(() => {
      expect(it.checked).toBe(true);
    });
    expect(sent.find((s) => s.method === "PATCH")?.body).toEqual({
      baseVersion: 4,
      showAllCovers: true,
    });
    expect(again).toHaveBeenCalledWith({ queryKey: ["views"] });
  });

  it("shows the server's state when it changed somewhere else", async () => {
    const current = { ...now, version: 9 };
    const { user } = open({
      "PATCH /api/v1/settings": { status: 409, body: { currentVersion: 9, current } },
    });
    await user.click(await toggle());
    await screen.findByText(/changed somewhere else/);
    expect((await toggle()).checked).toBe(false);
  });

  it("stays unavailable when the settings can’t be loaded", async () => {
    open({ "GET /api/v1/settings": { status: 500, body: {} } });
    await screen.findByText("This setting couldn’t be loaded right now.");
    expect(screen.getByRole<HTMLInputElement>("switch").disabled).toBe(true);
  });
});
