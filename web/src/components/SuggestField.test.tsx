import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SuggestField } from "./SuggestField";

// jsdom has no scrollIntoView, and the box asks to be shown a frame after it takes the focus.
const scrolled = vi.fn();
beforeEach(() => {
  Element.prototype.scrollIntoView = scrolled;
});
afterEach(cleanup);

const names = Array.from({ length: 9 }, (_, i) => ({
  id: `p${String(i)}`,
  label: `Person ${String(i)}`,
}));

it("lists six matches, says how many more, and empties after a pick", async () => {
  const user = userEvent.setup();
  const onPick = vi.fn();
  render(<SuggestField label="Character" options={names} onPick={onPick} emptyText="No one" />);
  expect(screen.queryByRole("listbox")).toBeNull();
  const box = screen.getByRole("searchbox", { name: "Character" });
  await user.type(box, "person");
  await waitFor(() => {
    expect(scrolled).toHaveBeenCalled();
  });
  expect(screen.getAllByRole("option")).toHaveLength(6);
  expect(screen.getByText("3 more: keep typing")).toBeTruthy();
  await user.click(screen.getByRole("option", { name: "Person 2" }));
  expect(onPick).toHaveBeenCalledWith("p2");
  expect((box as HTMLInputElement).value).toBe("");
});
