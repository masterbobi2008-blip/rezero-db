import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RubricView } from "../../api/calls";
import { dropAllViews } from "../../api/kept";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import { forgetVisit } from "../names/visit";
import { readRubric } from "./address";
import { allRated, sampleRubric, summed, unrated } from "./fixture";

// Rubric on a made-up stand-in for the server (phase 60): the rules, a story in them, the parts,
// what was given, the versions, the states.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

const base = {
  "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
};
const serve = (view: RubricView) =>
  fakeServer({ ...base, "GET /api/v1/views/rubric": { status: 200, body: view } });

/** A window of this width; the media queries of the page read it. */
function wide(width: number) {
  vi.stubGlobal("matchMedia", (query: string) => {
    const max = /max-width: (\d+)px/.exec(query)?.[1];
    return {
      matches: max !== undefined && width <= Number(max),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
  });
}

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  serve(sampleRubric);
});
afterEach(async () => {
  cleanup();
  forgetVisit();
  localStorage.clear();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  await dropAllViews();
});

function open(address = "/rubric") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const history = createMemoryHistory({ initialEntries: [address] });
  const router = createRouter({ routeTree, context: { queryClient: client }, history });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return {
    user: userEvent.setup(),
    address: () => decodeURIComponent(router.state.location.href),
  };
}

const title = () =>
  screen.findByRole("heading", { level: 1, name: /^Rubric:\s?Sidecontent Rating Index$/ });
const plate = (name: RegExp) => screen.getByRole("button", { name, expanded: false });

describe("the address", () => {
  it("keeps what it knows and drops the rest", () => {
    expect(readRubric({ show: "scoring", more: "open" })).toMatchObject({
      show: "scoring",
      more: "open",
    });
    expect(readRubric({ show: "rules", story: "<b>", part: 4, more: "yes" })).toEqual({
      show: undefined,
      story: undefined,
      part: undefined,
      more: undefined,
    });
  });
});

describe("the rules", () => {
  it("opens in words, with the formula as one sentence and no part open", async () => {
    open();
    await title();
    expect(screen.getByText("v3, Current since 28 Nov 2026")).toBeTruthy();
    expect(screen.getByRole("button", { name: "In words", pressed: true })).toBeTruthy();
    expect(screen.getByText(/^Score equals 5 times Top plus 2 times Mid/)).toBeTruthy();
    expect(screen.queryByRole("region", { name: /^Character/ })).toBeNull();
    for (const rule of sampleRubric.rules) expect(screen.getByText(rule)).toBeTruthy();
  });

  it("opens a part, swaps it, and Escape gives the focus back to its plate", async () => {
    const { user, address } = open();
    await title();
    await user.click(plate(/^Character/));
    const part = await screen.findByRole("region", { name: /^Character/ });
    expect(
      within(part)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual([
      "Focus 0.50",
      "Interiority 0.75",
      "New (canon) 1.00",
      "Pressure 1.25",
      "Origin 1.50",
    ]);
    expect(within(part).getByText(/^You gave /)).toBeTruthy();
    expect(address()).toBe("/rubric?part=character");

    await user.click(plate(/^Craft/));
    const craft = await screen.findByRole("region", { name: /^Craft/ });
    expect(within(craft).getByText("Tropes, up to", { selector: "li" }).textContent).toBe(
      "Tropes, up to −1.0",
    );
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: /^Craft/ })).toBeNull();
    });
    expect(document.activeElement?.textContent).toMatch(/^Craft/);
    expect(address()).toBe("/rubric");
  });

  it("puts the story rated last into the formula, then the one chosen, and remembers it", async () => {
    const { user, address } = open();
    await title();
    await user.click(screen.getByRole("button", { name: "With a story" }));
    const latest = sampleRubric.stories.find((s) => s.id === sampleRubric.latest);
    expect(await screen.findByText(latest?.said ?? "")).toBeTruthy();
    expect(address()).toBe(`/rubric?story=${latest?.id ?? ""}`);

    await user.click(screen.getByRole("button", { name: /^Story: .*Choose another$/ }));
    const list = await screen.findByRole("dialog", { name: "Choose a story" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(sampleRubric.stories.length);
    const field = within(list).getByRole("searchbox", { name: "Search your rated stories" });
    await user.type(field, "xyz");
    expect(within(list).getByText("No rated story has “xyz” in its name.")).toBeTruthy();
    await user.clear(field);
    await user.type(field, "lantern");
    await user.click(within(list).getByRole("button", { name: /^The Lantern Keeper/ }));
    // 10.75 is cut to 10.00: the real sum stands beside the chip.
    expect(await screen.findByText(/, kept at/)).toBeTruthy();
    expect(screen.getByRole("img", { name: /^Score 10\.00/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Character\s?0 to 5\s?5\.00\s?Top/ })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "In words" }));
    await user.click(screen.getByRole("button", { name: "With a story" }));
    expect(await screen.findByText(/, kept at/)).toBeTruthy();
  });

  it("starts an opened part with what the story was given", async () => {
    open("/rubric?story=story-2&part=reach");
    await title();
    const part = await screen.findByRole("region", { name: /^Reach/ });
    expect(within(part).getByText("Rain over Brindle Hollow: 2.70, its Top")).toBeTruthy();
    expect(screen.getByText(/, shown as/)).toBeTruthy();
  });

  it("unfolds a part under its own row on the phone, and calls the list a sheet", async () => {
    wide(412);
    const { user } = open("/rubric?part=character&story=story-2");
    await title();
    const [first, second] = [
      screen.getByRole("region", { name: /^Character/ }),
      screen.getByRole("button", { name: /^Reach/ }),
    ];
    expect(first.compareDocumentPosition(second)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole("tab", { name: "Scoring" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Choose another$/ }));
    expect(await screen.findByRole("heading", { name: "Choose a story" })).toBeTruthy();
  });

  it("writes another formula on one line, without Top, Yield or Worth it", async () => {
    serve(summed);
    open("/rubric?story=story-2&part=character");
    await screen.findByRole("heading", { level: 1, name: /Refined Index/ });
    expect(screen.getByText("Score = 2.7 + 1.4 + 0.5")).toBeTruthy();
    expect(screen.getByText("Made-up words about this part.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Yield|Worth it|\bTop\b/);
  });
});

describe("your scoring", () => {
  it("shows the two figures, each part's ends as links, and the groups on Stats", async () => {
    const { user, address } = open();
    await title();
    await user.click(screen.getByRole("tab", { name: /^Your scoring/ }));
    expect(address()).toBe("/rubric?show=scoring");
    expect(await screen.findByText("rated with v3")).toBeTruthy();
    const low = sampleRubric.parts[3]?.spread[0]?.lowest;
    const link = screen.getByRole("link", { name: low?.label });
    expect(link.getAttribute("href")).toBe(`/side-content/${low?.story ?? ""}`);
    expect(screen.getAllByRole("link", { name: /Open on Stats$/ })).toHaveLength(
      sampleRubric.scoring.groups.filter((g) => g.count > 0).length,
    );
    expect(
      screen.getByRole("link", { name: /^6–7\.99: .* Open on Stats$/ }).getAttribute("href"),
    ).toContain("group=6-7.99");
  });

  it("keeps the smaller figures behind a line; the one that isn't worth it opens", async () => {
    const { user, address } = open("/rubric?show=scoring");
    await user.click(await screen.findByRole("button", { name: "More figures" }));
    expect(address()).toBe("/rubric?show=scoring&more=open");
    expect(screen.getByRole("link", { name: "1 at 10.00" }).getAttribute("href")).toBe("/rankings");
    expect(screen.getByRole("link", { name: "9 worth it, 1 not" }).getAttribute("href")).toBe(
      `/side-content/${sampleRubric.scoring.worth.not[0]?.id ?? ""}`,
    );
  });

  it("lists more than one that isn't worth it, none of them on Rankings", async () => {
    const not = sampleRubric.stories.slice(0, 2).map(({ id, title }) => ({ id, title }));
    serve({
      ...sampleRubric,
      scoring: { ...sampleRubric.scoring, worth: { value: "8", label: "worth it, 2 not", not } },
    });
    open("/rubric?show=scoring&more=open");
    await screen.findByText(/worth it, 2 not/);
    for (const s of not) {
      expect(screen.getAllByRole("link", { name: s.title })[0]?.getAttribute("href")).toBe(
        `/side-content/${s.id}`,
      );
    }
  });

  it("groups the stories without a score, and a long group shows six first", async () => {
    const stories = Array.from({ length: 23 }, (_, i) => ({
      id: `made-${String(i)}`,
      title: `Made-up story ${String(i + 1)}`,
    }));
    serve({
      ...sampleRubric,
      scoring: {
        ...sampleRubric.scoring,
        unscored: {
          heading: "23 stories without a score",
          reasons: [
            { kind: "unrated", reason: "Not rated with v3 yet", words: "23 stories", stories },
          ],
        },
      },
    });
    const { user } = open("/rubric?show=scoring");
    await screen.findByRole("heading", { name: "Not rated with v3 yet" });
    expect(screen.getAllByRole("link", { name: /^Made-up story/ })).toHaveLength(6);
    await user.click(screen.getByRole("button", { name: "Show all 23" }));
    expect(screen.getAllByRole("link", { name: /^Made-up story/ })).toHaveLength(23);
  });

  it("leaves that part out when every story has a score", async () => {
    serve(allRated);
    open("/rubric?show=scoring");
    await screen.findByText("Scores by group");
    expect(screen.queryByText(/without a score/)).toBeNull();
  });
});

describe("the versions and the states", () => {
  it("stands the Current one first, and it leads to the rules", async () => {
    const { user, address } = open("/rubric?show=versions");
    const plates = await screen.findAllByRole("article");
    expect(plates.map((p) => p.querySelector("b")?.textContent)).toEqual(["v3", "v4", "v2"]);
    expect(within(plates[1] as HTMLElement).getByText("Draft")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Sidecontent Rating Index v3" }));
    expect(address()).toBe("/rubric");
  });

  it("changes the three buttons with the arrows", async () => {
    const { user, address } = open();
    await title();
    screen.getByRole("tab", { name: /^The rules/ }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(address()).toBe("/rubric?show=versions");
    expect(document.activeElement?.id).toBe("rb-tab-versions");
    await user.keyboard("{ArrowRight}");
    expect(address()).toBe("/rubric");
  });

  it("has no switch before the first rating, and says so in a part and in the scoring", async () => {
    serve(unrated);
    const { user } = open("/rubric?part=world");
    await title();
    expect(screen.queryByRole("button", { name: "With a story" })).toBeNull();
    expect(screen.getByText("You haven’t rated anything with it yet.")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: /^Your scoring/ }));
    expect(await screen.findByRole("heading", { name: "No ratings yet" })).toBeTruthy();
  });

  it("says when it can't load, with the error's ID", async () => {
    fakeServer({
      ...base,
      "GET /api/v1/views/rubric": {
        status: 500,
        body: { type: "about:blank", title: "x", status: 500, errorId: "E-7K2MQD" },
      },
    });
    open();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load your rubric");
    expect(alert.textContent).toContain("Error ID: E-7K2MQD");
    expect(screen.getByRole("heading", { level: 1, name: "Rubric" })).toBeTruthy();
  });
});
