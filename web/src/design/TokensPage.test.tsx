import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import report from "./report.gen.json";
import { validateTokensSearch } from "./search";
import { TokensPage } from "./TokensPage";

afterEach(cleanup);

const root = document.documentElement;

describe("validateTokensSearch", () => {
  it("falls back to Automatic and summer evening for anything unknown", () => {
    expect(validateTokensSearch({})).toEqual({ theme: "auto", scene: "summer-evening" });
    expect(validateTokensSearch({ theme: "pink", scene: "nowhere" })).toEqual({
      theme: "auto",
      scene: "summer-evening",
    });
    expect(validateTokensSearch({ theme: "mono", scene: "winter-night" })).toEqual({
      theme: "mono",
      scene: "winter-night",
    });
  });
});

describe("TokensPage", () => {
  it("says every check passes, with the report's own count", () => {
    render(<TokensPage search={{ theme: "dark", scene: "summer-evening" }} onSearch={vi.fn()} />);
    const total = new Intl.NumberFormat("en").format(report.totals.gated);
    expect(report.totals.failed).toBe(0);
    expect(screen.getByRole("status").textContent).toBe(`All ${total} checks pass.`);
  });

  it("puts the theme and the scene on the page's root while it is open, and takes them off", () => {
    root.setAttribute("data-theme", "dark");
    const view = render(
      <TokensPage search={{ theme: "light", scene: "winter-night" }} onSearch={vi.fn()} />,
    );
    expect(root.getAttribute("data-theme")).toBe("light");
    expect(root.getAttribute("data-scene")).toBe("winter-night");
    view.unmount();
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(root.hasAttribute("data-scene")).toBe(false);
    root.removeAttribute("data-theme");
  });

  it("Automatic leaves data-theme off, so the device decides", () => {
    render(<TokensPage search={{ theme: "auto", scene: "summer-evening" }} onSearch={vi.fn()} />);
    expect(root.hasAttribute("data-theme")).toBe(false);
    expect(root.getAttribute("data-scene")).toBe("summer-evening");
  });

  it("asks for another theme or scene through the address", () => {
    const onSearch = vi.fn();
    render(<TokensPage search={{ theme: "dark", scene: "summer-evening" }} onSearch={onSearch} />);
    fireEvent.change(screen.getByLabelText("Theme"), { target: { value: "mono" } });
    expect(onSearch).toHaveBeenLastCalledWith({ theme: "mono", scene: "summer-evening" });
    fireEvent.change(screen.getByLabelText("Scene"), { target: { value: "autumn-day" } });
    expect(onSearch).toHaveBeenLastCalledWith({ theme: "dark", scene: "autumn-day" });
  });

  it("greys out the scene for the themes that ignore it", () => {
    render(
      <TokensPage search={{ theme: "contrast", scene: "summer-evening" }} onSearch={vi.fn()} />,
    );
    expect(screen.getByLabelText<HTMLSelectElement>("Scene").disabled).toBe(true);
    expect(screen.getByText(/ignores the scene/)).toBeTruthy();
  });

  it("shows seven score chips, each named by its range and never by a colour", () => {
    render(<TokensPage search={{ theme: "dark", scene: "summer-evening" }} onSearch={vi.fn()} />);
    const chips = screen.getAllByRole("img", { name: /score band/i });
    expect(chips).toHaveLength(7);
    const labels = chips.map((c) => c.getAttribute("aria-label") ?? "");
    expect(labels[0]).toBe("Score 1.20, score band 0–1.99");
    expect(labels[3]).toBe("Score 5.50, score band 5–5.99");
    for (const l of labels) expect(l).not.toMatch(/red|orange|yellow|green|teal|ocean|sapphire/i);
    expect(chips[6]?.textContent).toBe("9.50");
  });

  it("lists every check of the chosen theme and scene, with a word for each result", () => {
    render(<TokensPage search={{ theme: "mono", scene: "summer-evening" }} onSearch={vi.fn()} />);
    const table = screen.getByRole("table", { name: "Contrast checks" });
    expect(within(table).getAllByText("Pass").length).toBeGreaterThan(20);
    expect(within(table).queryByText("Fail")).toBeNull();
    expect(within(table).getAllByText("Decoration").length).toBeGreaterThan(0);
  });
});
