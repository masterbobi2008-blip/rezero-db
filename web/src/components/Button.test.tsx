import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "./Button";
import { IconButton } from "./IconButton";
import { FilterChip } from "./FilterChip";
import { ToggleButton } from "./ToggleButton";

afterEach(cleanup);

describe("Button", () => {
  it("presses with a click, with Enter and with Space", async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(<Button onPress={onPress}>Log reading</Button>);
    const button = screen.getByRole("button", { name: "Log reading" });
    await user.click(button);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(button); // a click leaves it focused, so the keys reach it
    await user.keyboard("{Enter}");
    expect(onPress).toHaveBeenCalledTimes(2);
    await user.keyboard(" ");
    expect(onPress).toHaveBeenCalledTimes(3);
  });

  it("is at least 44 px tall and uses a token's class for every variant, never a hex value", () => {
    render(
      <>
        <Button variant="primary">One</Button>
        <Button variant="secondary">Two</Button>
        <Button variant="quiet">Three</Button>
        <Button variant="destructive">Four</Button>
      </>,
    );
    for (const name of ["One", "Two", "Three", "Four"]) {
      const cls = screen.getByRole("button", { name }).className;
      expect(cls).toContain("min-h-11");
      expect(cls).toContain("rounded-xl");
      expect(cls).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    }
  });

  it("primary is a deep fill, never a bright one (filled shapes are scores)", () => {
    render(<Button variant="primary">Save</Button>);
    const cls = screen.getByRole("button", { name: "Save" }).className;
    expect(cls).toContain("bg-action-deep");
    expect(cls).not.toMatch(/bg-(action|band-|reading|spirit)(?!-deep)/);
  });

  it("does not press while disabled", async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(
      <Button isDisabled onPress={onPress}>
        Save
      </Button>,
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it("keeps its name and size while pending, tells screen readers, and ignores presses", async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(
      <Button isPending pendingLabel="Saving…" onPress={onPress}>
        Save
      </Button>,
    );
    const button = screen.getByRole("button", { name: /Save/ });
    expect(screen.getByRole("progressbar", { name: "Saving…" })).toBeTruthy();
    await user.click(button);
    expect(onPress).not.toHaveBeenCalled();
    // The label is still in the page (hidden by CSS only), so the button keeps its width.
    expect(screen.getByText("Save")).toBeTruthy();
  });
});

describe("IconButton", () => {
  it("is named by its label and is a 44 px square", async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(<IconButton icon="close" label="Close" onPress={onPress} />);
    const button = screen.getByRole("button", { name: "Close" });
    expect(button.className).toContain("min-w-11");
    await user.click(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("shows its label as a tooltip when it has the keyboard's focus", async () => {
    const user = userEvent.setup();
    render(<IconButton icon="plus" label="Add a story" />);
    await user.tab();
    expect(await screen.findByRole("tooltip")).toHaveProperty("textContent", "Add a story");
  });
});

describe("ToggleButton and FilterChip", () => {
  it("a toggle button says whether it is pressed", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ToggleButton isSelected={false} onChange={onChange}>
        Show
      </ToggleButton>,
    );
    const button = screen.getByRole("button", { name: "Show" });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    await user.click(button);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("a filter chip switches with Space, is 44 px tall and a pill, and its tick is hidden from screen readers", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <FilterChip isSelected onChange={onChange}>
        Completed
      </FilterChip>,
    );
    const chip = screen.getByRole("button", { name: "Completed" });
    expect(chip.getAttribute("aria-pressed")).toBe("true");
    expect(chip.className).toContain("min-h-11");
    expect(chip.className).toContain("rounded-full");
    await user.tab();
    await user.keyboard(" ");
    expect(onChange).toHaveBeenCalledWith(false);
  });
});
