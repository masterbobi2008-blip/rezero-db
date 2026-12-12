import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Account } from "./Account";

afterEach(cleanup);

const session = {
  name: "made-up",
  devices: [
    {
      device: "Windows · Chrome",
      signedIn: "2026-12-11T10:00:00Z",
      lastUsed: "2026-12-12T08:00:00Z",
      current: true,
    },
    {
      device: "Android · Samsung Internet",
      signedIn: "2026-12-01T10:00:00Z",
      lastUsed: "2026-12-10T08:00:00Z",
      current: false,
    },
  ],
};

function open() {
  const signOut = vi.fn(() => Promise.resolve());
  const signOutEverywhere = vi.fn(() => Promise.resolve());
  render(<Account session={session} signOut={signOut} signOutEverywhere={signOutEverywhere} />);
  return { signOut, signOutEverywhere };
}

describe("the account page", () => {
  it("lists the devices and marks this one", () => {
    open();
    expect(screen.getByText("Windows · Chrome · This device")).toBeTruthy();
    expect(screen.getByText("Android · Samsung Internet")).toBeTruthy();
    expect(screen.getByText("Signed in as made-up")).toBeTruthy();
  });

  it("signs out this device", async () => {
    const { signOut } = open();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => {
      expect(signOut).toHaveBeenCalledTimes(1);
    });
  });

  it("asks before signing out everywhere", async () => {
    const { signOutEverywhere } = open();
    fireEvent.click(screen.getByRole("button", { name: "Sign out everywhere" }));
    expect(signOutEverywhere).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Sign out everywhere" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sign out everywhere" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, sign out everywhere" }));
    await waitFor(() => {
      expect(signOutEverywhere).toHaveBeenCalledTimes(1);
    });
  });

  it("says when signing out failed", async () => {
    const signOut = vi.fn(() => Promise.reject(new Error("x")));
    render(<Account session={session} signOut={signOut} signOutEverywhere={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByText("Couldn’t sign out. Try again.")).toBeTruthy();
  });
});
