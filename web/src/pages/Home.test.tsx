import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { forgetReports } from "../crash/report";
import { fakeServer } from "../test-server";
import { Home } from "./Home";

afterEach(() => {
  cleanup();
  forgetReports();
});

function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Home />
    </QueryClientProvider>,
  );
}

// A made-up Home view: only the parts this page shows matter.
const homeView = {
  today: "2026-12-11",
  journeyDay: 164,
  greeting: "afternoon",
  readingPosition: 6,
  shelf: { volumes: [], sideStories: 0 },
  week: { days: [] },
};
const health = {
  status: "ok",
  version: "0.11",
  commit: "local",
  region: "local",
  database: { status: "ok", migration: 11 },
};

describe("Home", () => {
  it("shows today's journey day", async () => {
    fakeServer({
      "GET /api/v1/views/home": { status: 200, body: homeView },
      "GET /api/v1/health": { status: 200, body: health },
    });
    renderHome();
    expect(await screen.findByRole("heading", { name: "Day 164" })).toBeTruthy();
    expect(screen.getByText("of your journey · Friday, 11 Dec 2026")).toBeTruthy();
    expect(screen.getByText("Good afternoon, Bobi")).toBeTruthy();
    expect(await screen.findByText(/Version 0\.11/)).toBeTruthy();
  });

  it("says the pages are locked on production (pick 5a)", async () => {
    fakeServer({ "GET /api/v1/health": { status: 200, body: health } });
    renderHome();
    expect(await screen.findByText("The pages open once sign-in arrives (phase 12).")).toBeTruthy();
    expect(await screen.findByText(/Version 0\.11/)).toBeTruthy();
  });

  it("shows the API's own error ID and reports nothing", async () => {
    const sent = fakeServer({
      "GET /api/v1/views/home": {
        status: 500,
        body: { type: "urn:x", title: "Something went wrong.", status: 500, errorId: "E-ABCDEF" },
      },
    });
    renderHome();
    expect(await screen.findByText("E-ABCDEF")).toBeTruthy();
    expect(screen.getByText("This ID is in the log.")).toBeTruthy();
    expect(sent.some((s) => s.path === "/api/v1/crash-reports")).toBe(false);
  });

  it("offers to try again when the server can't be reached", async () => {
    fakeServer({ "GET /api/v1/views/home": "offline", "GET /api/v1/health": "offline" });
    renderHome();
    expect(await screen.findByText("Couldn’t reach the server.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
