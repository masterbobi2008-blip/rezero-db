import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { forgetReports } from "../crash/report";
import { fakeServer } from "../test-server";
import { WhatsNewPage } from "./WhatsNew";

afterEach(() => {
  cleanup();
  forgetReports();
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <WhatsNewPage />
    </QueryClientProvider>,
  );
}

// Made-up notes: the newest phase first, as the API sends them.
const notes = {
  phases: [
    {
      number: "2",
      title: "Second made-up phase",
      finished: "2026-12-12",
      version: "0.2",
      sections: [
        {
          title: "What it built",
          items: [
            {
              level: 0,
              number: 0,
              spans: [
                { text: "A bold start", style: "bold" },
                { text: " then ", style: "plain" },
                { text: "some_code", style: "code" },
                { text: " and ", style: "plain" },
                { text: "slanted", style: "italic" },
              ],
            },
            { level: 1, number: 0, spans: [{ text: "A line inside it", style: "plain" }] },
            { level: 2, number: 1, spans: [{ text: "First step", style: "plain" }] },
            { level: 2, number: 2, spans: [{ text: "Second step", style: "plain" }] },
          ],
        },
        {
          title: "Changed during phase 2",
          items: [{ level: 0, number: 0, spans: [{ text: "One change", style: "plain" }] }],
        },
      ],
    },
    {
      number: "1.1",
      title: "First made-up phase",
      finished: "2026-12-09",
      version: "0.1.1",
      sections: [
        {
          title: "What it built",
          items: [{ level: 0, number: 0, spans: [{ text: "An old thing", style: "plain" }] }],
        },
      ],
    },
  ],
};

describe("What's new", () => {
  it("lists every phase, the newest open, with its date and version", async () => {
    fakeServer({ "GET /api/v1/whats-new": { status: 200, body: notes } });
    renderPage();
    expect(await screen.findByText(/Second made-up phase/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "What’s new", level: 1 })).toBeTruthy();
    const summaries = Array.from(document.querySelectorAll("summary")).map((x) => x.textContent);
    expect(summaries).toEqual([
      "Phase 2 · Second made-up phase12 Dec 2026 · Version 0.2",
      "Phase 1.1 · First made-up phase9 Dec 2026 · Version 0.1.1",
    ]);
    // Each section's heading says which phase it belongs to, for a screen reader.
    const headings = screen
      .getAllByRole("heading", { level: 2, hidden: true })
      .map((h) => h.getAttribute("aria-label"));
    expect(headings).toEqual([
      "Phase 2: What it built",
      "Phase 2: Changed during phase 2",
      "Phase 1.1: What it built",
    ]);
    expect(screen.getByText("12 Dec 2026 · Version 0.2")).toBeTruthy();
    expect(screen.getByText("9 Dec 2026 · Version 0.1.1")).toBeTruthy();
    const [newest, older] = Array.from(document.querySelectorAll("details"));
    expect(newest?.open).toBe(true);
    expect(older?.open).toBe(false);
  });

  it("shows each line with its look, its depth and its number", async () => {
    fakeServer({ "GET /api/v1/whats-new": { status: 200, body: notes } });
    renderPage();
    const first = (await screen.findByText("A bold start")).closest("li");
    if (first === null) throw new Error("no line");
    expect(within(first).getByText("A bold start").tagName).toBe("STRONG");
    expect(within(first).getByText("some_code").tagName).toBe("CODE");
    expect(within(first).getByText("slanted").tagName).toBe("EM");
    expect(first.className).toContain("ml-0");
    expect(screen.getByText("A line inside it").closest("li")?.className).toContain("ml-5");
    const step = screen.getByText("Second step").closest("li");
    expect(step?.className).toContain("ml-10");
    expect(step?.textContent).toBe("2.Second step");
    expect(screen.getByRole("heading", { name: "Phase 2: Changed during phase 2" })).toBeTruthy();
  });

  it("shows no HTML from the notes as markup", async () => {
    const odd = structuredClone(notes);
    const line = odd.phases[0]?.sections[0]?.items[1];
    if (line === undefined) throw new Error("no line");
    line.spans = [{ text: "<b>not bold</b>", style: "plain" }];
    fakeServer({ "GET /api/v1/whats-new": { status: 200, body: odd } });
    renderPage();
    expect(await screen.findByText("<b>not bold</b>")).toBeTruthy();
    expect(document.querySelector("li b")).toBeNull();
  });

  it("shows the API's own error ID and reports nothing", async () => {
    const sent = fakeServer({
      "GET /api/v1/whats-new": {
        status: 500,
        body: { type: "urn:x", title: "Something went wrong.", status: 500, errorId: "E-ABCDEF" },
      },
    });
    renderPage();
    expect(await screen.findByText("E-ABCDEF")).toBeTruthy();
    expect(sent.some((s) => s.path === "/api/v1/crash-reports")).toBe(false);
  });

  it("offers to try again when the server can't be reached", async () => {
    fakeServer({ "GET /api/v1/whats-new": "offline" });
    renderPage();
    expect(await screen.findByText("Couldn’t reach the server.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
