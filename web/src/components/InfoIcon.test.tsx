import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropAllViews } from "../api/kept";
import { guideView } from "../pages/guide/fixture";
import { forgetVisit } from "../pages/names/visit";
import { sampleStats } from "../pages/stats/fixture";
import { routeTree } from "../routeTree.gen";
import { fakeServer } from "../test-server";

// The info icon and its bubble (phase 66), on Stats' two.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

const paceInfo = {
  topic: "pace",
  name: "Pace",
  label: "How your pace is calculated",
  line: "1,800 ÷ 90 = 20.0 a day",
  sentence: "Your pace shares all your pages out over every day of the journey, rest days too.",
};
const daysInfo = {
  topic: "streaks",
  name: "Streaks and rest days",
  label: "How your reading days are calculated",
  line: "90 days − 75 reading days = 15 rest days",
  sentence: "A day with at least one page is a reading day.",
};

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
  fakeServer({
    "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
    "GET /api/v1/views/stats": { status: 200, body: { ...sampleStats, paceInfo, daysInfo } },
    "GET /api/v1/views/guide": { status: 200, body: guideView },
  });
});
afterEach(async () => {
  cleanup();
  forgetVisit();
  Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  vi.unstubAllGlobals();
  await dropAllViews();
});

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    context: { queryClient: client },
    history: createMemoryHistory({ initialEntries: ["/stats"] }),
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, user: userEvent.setup() };
}

describe("The info icon", () => {
  it("answers in a bubble with the number's own line, and Escape gives the focus back", async () => {
    const { user } = open();
    const icon = await screen.findByRole("button", { name: "How your pace is calculated" });
    expect(icon.getAttribute("aria-expanded")).toBe("false");
    await user.click(icon);
    const bubble = await screen.findByRole("dialog", { name: "Pace" });
    within(bubble).getByText("1,800 ÷ 90 = 20.0 a day");
    within(bubble).getByText(paceInfo.sentence);
    expect(icon.getAttribute("aria-expanded")).toBe("true");
    await waitFor(() => {
      expect(document.activeElement).toBe(within(bubble).getByRole("link", { name: "Read more" }));
    });
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    // The focus comes back a frame after the bubble is gone.
    await waitFor(() => {
      expect(document.activeElement).toBe(icon);
    });
  });

  it("closes on a press anywhere else", async () => {
    const { user } = open();
    await user.click(await screen.findByRole("button", { name: daysInfo.label }));
    await screen.findByRole("dialog", { name: daysInfo.name });
    await user.click(document.body);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("leads to its topic on a plate, and Back to Stats leads right back", async () => {
    const { router, user } = open();
    await user.click(await screen.findByRole("button", { name: daysInfo.label }));
    await user.click(await screen.findByRole("link", { name: "Read more" }));
    const topic = await screen.findByRole("region", { name: "Streaks and rest days" });
    expect(router.state.location.href).toBe("/guide?from=stats#streaks");
    expect(topic.className).toContain("gd-plate");
    await user.click(within(topic).getByRole("button", { name: "Back to Stats" }));
    await waitFor(() => {
      expect(router.state.location.href).toBe("/stats");
    });
    expect(router.history.location.state.__TSR_index).toBe(0);
  });
});
