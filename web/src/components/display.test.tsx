import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmptyState } from "./EmptyState";
import { ErrorState } from "./ErrorState";
import { Icon, iconList } from "./icons";
import { ListRow, RowList } from "./ListRow";
import { Panel } from "./Panel";
import { Ribbon } from "./Ribbon";
import { sampleRows, sampleScores } from "./sample";
import { ScoreChip } from "./ScoreChip";
import { Loading, Skeleton, SkeletonRows } from "./Skeleton";
import { StatusChip } from "./StatusChip";
import { StatusIcon } from "./StatusIcon";
import { ToConfirmTag } from "./ToConfirmTag";

afterEach(cleanup);

describe("ScoreChip", () => {
  it("shows the number, and names the band by the API's own label, never by a colour", () => {
    render(
      <>
        {sampleScores.map((score) => (
          <ScoreChip key={score.shown} score={score} />
        ))}
      </>,
    );
    const chips = screen.getAllByRole("img", { name: /^Score / });
    expect(chips).toHaveLength(7);
    expect(chips[3]?.getAttribute("aria-label")).toBe("Score 5.08, Score band 5–5.99");
    expect(chips[3]?.textContent).toBe("5.08");
    for (const chip of chips) {
      expect(chip.getAttribute("aria-label")).not.toMatch(
        /red|orange|amber|yellow|lime|green|emerald|teal|ocean|sapphire/i,
      );
    }
  });

  it("takes its colour from the band number the API sent, and always has Light's outline class", () => {
    render(
      <>
        {sampleScores.map((score) => (
          <ScoreChip key={score.shown} score={score} />
        ))}
      </>,
    );
    const chips = screen.getAllByRole("img", { name: /^Score / });
    chips.forEach((chip, i) => {
      expect(chip.className).toContain(`bg-band-${String(i + 1)} `);
      expect(chip.className).toContain(`text-band-${String(i + 1)}-ink`);
      expect(chip.className).toContain("border-band-outline");
      expect(chip.className).toContain("rounded-full");
    });
  });

  it("uses the label it is given, so a new wording from the API needs no change here", () => {
    const base = sampleScores[0];
    if (base === undefined) throw new Error("no sample");
    render(<ScoreChip score={{ ...base, band: { ...base.band, label: "Score band 0–1.99" } }} />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Score 1.20, Score band 0–1.99",
    );
  });

  it("has a compact size and is not a tab stop", async () => {
    const user = userEvent.setup();
    const score = sampleScores[2];
    if (score === undefined) throw new Error("no sample");
    render(<ScoreChip score={score} size="compact" />);
    expect(screen.getByRole("img").className).toContain("min-h-6");
    await user.tab();
    expect(document.activeElement).toBe(document.body);
  });
});

describe("StatusIcon and StatusChip", () => {
  it("each status has its own word for screen readers", () => {
    render(
      <>
        <StatusIcon status="completed" />
        <StatusIcon status="reading" />
        <StatusIcon status="upcoming" />
        <StatusIcon status="bypassed" />
        <StatusIcon status="dropped" />
      </>,
    );
    for (const word of ["Completed", "Reading", "Upcoming", "Bypassed", "Dropped"]) {
      expect(screen.getByRole("img", { name: word })).toBeTruthy();
    }
  });

  it("has no colour of its own, except Reading's accent", () => {
    render(
      <>
        <StatusIcon status="completed" />
        <StatusIcon status="dropped" />
        <StatusIcon status="reading" />
      </>,
    );
    expect(screen.getByRole("img", { name: "Completed" }).getAttribute("class")).not.toMatch(
      /text-(action|band|danger|reading)/,
    );
    expect(screen.getByRole("img", { name: "Dropped" }).getAttribute("class")).not.toMatch(
      /text-(action|band|danger|reading)/,
    );
    expect(screen.getByRole("img", { name: "Reading" }).getAttribute("class")).toContain(
      "text-action-ink",
    );
  });

  it("a status chip writes the word and hides the duplicate icon from screen readers", () => {
    render(<StatusChip status="bypassed" />);
    expect(screen.getByText("Bypassed")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });
});

describe("ToConfirmTag", () => {
  it("is a dashed tag with words, and not a button", () => {
    render(<ToConfirmTag />);
    const tag = screen.getByText("To confirm").closest("span");
    expect(tag?.className).toContain("border-dashed");
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("Ribbon", () => {
  it("is a progress bar named by its words, with the counts the API sent", () => {
    render(<Ribbon done={40} total={180} label="Reading progress" valueText="40 of 180 pages" />);
    const bar = screen.getByRole("progressbar", { name: "Reading progress" });
    expect(bar.getAttribute("aria-valuenow")).toBe("40");
    expect(bar.getAttribute("aria-valuemax")).toBe("180");
    // The words are the page's own, so no percentage is worked out and read out here.
    expect(bar.getAttribute("aria-valuetext")).toBe("40 of 180 pages");
  });

  it("is scaled by CSS from the two numbers, not by React", () => {
    render(<Ribbon done={40} total={180} label="Reading progress" valueText="40 of 180 pages" />);
    const bar = screen.getByRole("progressbar");
    expect(bar.style.getPropertyValue("--done")).toBe("40");
    expect(bar.style.getPropertyValue("--total")).toBe("180");
    expect(bar.className).toContain("calc(var(--done)/var(--total))");
  });

  it("stays empty and safe when there is nothing to measure", () => {
    render(<Ribbon done={0} total={0} label="Reading progress" valueText="Not started" />);
    const bar = screen.getByRole("progressbar");
    expect(bar.style.getPropertyValue("--total")).toBe("1");
    expect(bar.style.getPropertyValue("--done")).toBe("0");
  });

  it("is 8 px for a volume, 6 px for a chapter, and can show its words", () => {
    const { rerender } = render(
      <Ribbon done={1} total={2} label="Volume" valueText="1 of 2" showValue />,
    );
    expect(screen.getByRole("progressbar").innerHTML).toContain("h-2");
    expect(screen.getAllByText("1 of 2").length).toBeGreaterThan(0);
    rerender(<Ribbon done={1} total={2} label="Chapter" valueText="1 of 2" size="chapter" />);
    expect(screen.getByRole("progressbar").innerHTML).toContain("h-1.5");
  });
});

describe("ListRow", () => {
  it("shows a status, a name, its details and a chip, in a list", () => {
    const row = sampleRows[0];
    if (row === undefined || row.score === null) throw new Error("sample");
    render(
      <RowList label="Side stories">
        <ListRow
          status={<StatusIcon status={row.status} />}
          name={row.title}
          details={row.details}
          chip={<ScoreChip score={row.score} />}
        />
      </RowList>,
    );
    const list = screen.getByRole("list", { name: "Side stories" });
    const item = within(list).getByRole("listitem");
    expect(item.textContent).toContain("The Lantern Road");
    expect(within(item).getByRole("img", { name: "Completed" })).toBeTruthy();
    expect(within(item).getByRole("img", { name: /^Score 8.50/ })).toBeTruthy();
  });

  it("is 56 px (comfortable) or 44 px (compact), with 12 px corners", () => {
    const { rerender } = render(
      <RowList label="x">
        <ListRow name="One" />
      </RowList>,
    );
    expect(screen.getByText("One").parentElement?.className).toContain("min-h-14");
    expect(screen.getByText("One").parentElement?.className).toContain("rounded-xl");
    rerender(
      <RowList label="x">
        <ListRow name="One" density="compact" />
      </RowList>,
    );
    expect(screen.getByText("One").parentElement?.className).toContain("min-h-11");
  });

  it("becomes one button when it opens something, pressed by keyboard or pointer", async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(
      <RowList label="x">
        <ListRow name="Open me" details="details" onPress={onPress} />
      </RowList>,
    );
    await user.tab();
    await user.keyboard("{Enter}");
    await user.click(screen.getByRole("button", { name: /Open me/ }));
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it("is not a button when it opens nothing", () => {
    render(
      <RowList label="x">
        <ListRow name="Just text" />
      </RowList>,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("Panel", () => {
  it("is a labelled region with a heading, 16 px corners and 24 px padding (18 on a phone)", () => {
    render(
      <Panel heading="Now reading">
        <p>Body</p>
      </Panel>,
    );
    const region = screen.getByRole("region", { name: "Now reading" });
    expect(region.className).toContain("rounded-2xl");
    expect(region.className).toContain("p-6");
    expect(region.className).toContain("max-[700px]:p-[18px]");
    expect(screen.getByRole("heading", { name: "Now reading", level: 2 })).toBeTruthy();
  });
});

describe("EmptyState and ErrorState", () => {
  it("an empty state is a dashed box with a headline, one line and one button", async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(
      <EmptyState title="Your queue is empty" action={{ label: "Add to queue", onPress }}>
        Add a story to read next.
      </EmptyState>,
    );
    expect(screen.getByRole("heading", { name: "Your queue is empty" })).toBeTruthy();
    expect(screen.getByText("Add a story to read next.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Add to queue" }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading").closest("section")?.className).toContain("border-dashed");
  });

  it("an error state is announced, says what happened and what to do, and offers a retry", async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(
      <ErrorState title="Couldn’t reach the server" action={{ label: "Try again", onPress }}>
        Your changes are saved. Check the connection, then try again.
      </ErrorState>,
    );
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(/Check the connection/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe("Skeleton and Loading", () => {
  it("tells a screen reader once that it is loading, and hides the blocks", () => {
    render(
      <Loading>
        <SkeletonRows count={3} />
        <Skeleton className="h-4 w-20" />
      </Loading>,
    );
    const status = screen.getByRole("status");
    expect(status.getAttribute("aria-busy")).toBe("true");
    expect(status.textContent).toBe("Loading…");
  });

  it("pulses only where the device allows motion", () => {
    render(<Skeleton className="h-4" />);
    const block = document.querySelector("span[aria-hidden='true']");
    expect(block?.className).toContain("motion-safe:animate-pulse");
  });
});

describe("icons", () => {
  it("every icon draws, hidden from screen readers unless it is given a label", () => {
    for (const { name } of iconList) {
      const { container, unmount } = render(<Icon name={name} />);
      const svg = container.querySelector("svg");
      expect(svg, name).toBeTruthy();
      expect(svg?.getAttribute("aria-hidden"), name).toBe("true");
      unmount();
    }
    render(<Icon name="info" label="More information" />);
    expect(screen.getByRole("img", { name: "More information" })).toBeTruthy();
  });

  it("the app's own five statuses are among the icons, with Lucide for the general ones", () => {
    const names = iconList.map((i) => i.name);
    for (const s of ["completed", "reading", "upcoming", "bypassed", "dropped"]) {
      expect(names).toContain(`status-${s}`);
      expect(iconList.find((i) => i.name === `status-${s}`)?.source).toBe("Ours");
    }
    expect(iconList.find((i) => i.name === "close")?.source).toBe("Lucide");
  });

  it("the spinner turns only where the device allows motion", () => {
    const { container } = render(<Icon name="spinner" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain(
      "motion-safe:animate-spin",
    );
  });
});

describe("the components never write a colour of their own", () => {
  it("has no hex value or Tailwind palette colour in any class", () => {
    render(
      <>
        <ScoreChip score={sampleScores[0] ?? (undefined as never)} />
        <StatusIcon status="reading" />
        <ToConfirmTag />
        <Ribbon done={1} total={2} label="x" valueText="1 of 2" />
        <ErrorState title="t">c</ErrorState>
      </>,
    );
    const all = Array.from(document.querySelectorAll("*"))
      .map((el) => el.getAttribute("class") ?? "")
      .join(" ");
    expect(all).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(all).not.toMatch(
      /\b(?:bg|text|border)-(?:red|blue|green|gray|slate|zinc|cyan)-\d{2,3}\b/,
    );
  });
});
