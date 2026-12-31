import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { snackbar, SnackbarRegion, successTime } from "./Snackbar";

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  act(() => {
    snackbar.clear();
  });
  cleanup();
  vi.useRealTimers();
});

describe("Snackbar (FBK-2, A11Y-4)", () => {
  it("lives in a labelled region, so a screen reader and F6 can find it", () => {
    render(<SnackbarRegion />);
    act(() => {
      snackbar.success("Saved");
    });
    expect(screen.getByRole("region", { name: "Notifications" })).toBeTruthy();
    expect(screen.getByText("Saved")).toBeTruthy();
  });

  it("a success is short and goes away by itself after five seconds", () => {
    render(<SnackbarRegion />);
    act(() => {
      snackbar.success("Saved");
    });
    expect(screen.getByText("Saved")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(successTime - 100);
    });
    expect(screen.queryByText("Saved")).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByText("Saved")).toBeNull();
  });

  it("a note goes away by itself like a success, and never looks like an error", () => {
    render(<SnackbarRegion />);
    act(() => {
      snackbar.note("Volume 7 is in your queue already.");
    });
    const toast = screen.getByText(/in your queue already/).closest('[role="alertdialog"]');
    expect(toast?.className).toBeTruthy();
    expect(toast?.className).not.toContain("danger");
    expect(toast?.querySelector(".text-danger-ink")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(successTime + 1000);
    });
    expect(screen.queryByText(/in your queue already/)).toBeNull();
  });

  it("an error stays until it is closed", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<SnackbarRegion />);
    act(() => {
      snackbar.error("Couldn’t save. Check the connection and try again.");
    });
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText(/Couldn’t save/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText(/Couldn’t save/)).toBeNull();
  });

  it("shows one message at a time: the newest, with an older error waiting behind it", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<SnackbarRegion />);
    act(() => {
      snackbar.error("First problem");
      snackbar.error("Second problem");
    });
    expect(screen.getByText("Second problem")).toBeTruthy();
    expect(screen.queryByText("First problem")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("Second problem")).toBeNull();
    // The first error was never dismissed, so it is still there to be read.
    expect(screen.getByText("First problem")).toBeTruthy();
  });

  it("a newer message replaces a success, which would only be stale later", () => {
    render(<SnackbarRegion />);
    act(() => {
      snackbar.success("Saved");
      snackbar.success("Saved again");
    });
    expect(screen.getByText("Saved again")).toBeTruthy();
    expect(screen.queryByText("Saved")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(successTime + 1000);
    });
    expect(screen.queryByText("Saved")).toBeNull();
    expect(screen.queryByText("Saved again")).toBeNull();
  });

  it("can carry an action (Undo, later), which runs and closes it", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const undo = vi.fn();
    render(<SnackbarRegion />);
    act(() => {
      snackbar.success("Session deleted", { label: "Undo", onPress: undo });
    });
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Session deleted")).toBeNull();
  });

  it("floats higher on a phone, to leave room for the Log button, and an error has an alert icon", () => {
    render(<SnackbarRegion />);
    act(() => {
      snackbar.error("Something went wrong. Try again.");
    });
    expect(screen.getByRole("region", { name: "Notifications" }).className).toContain(
      "max-[700px]:bottom-[calc(6rem+env(safe-area-inset-bottom,0px))]",
    );
    expect(document.querySelector("svg")).toBeTruthy();
  });
});
