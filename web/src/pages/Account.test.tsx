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

describe("signing out with sessions still waiting on the device (phase 26)", () => {
  function openWaiting(online: boolean) {
    const signOut = vi.fn(() => Promise.resolve());
    const signOutEverywhere = vi.fn(() => Promise.resolve());
    const waiting = {
      count: 2,
      online,
      sendNow: vi.fn(() => Promise.resolve()),
      discard: vi.fn(() => Promise.resolve()),
    };
    render(
      <Account
        session={session}
        signOut={signOut}
        signOutEverywhere={signOutEverywhere}
        waiting={waiting}
      />,
    );
    return { signOut, signOutEverywhere, waiting };
  }

  it("asks first, because signing out deletes them", () => {
    const { signOut } = openWaiting(true);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(
      screen.getByText(
        "2 sessions are still waiting to send. Signing out deletes them from this device.",
      ),
    ).toBeTruthy();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("Sign out and delete removes them, then signs out", async () => {
    const { signOut, waiting } = openWaiting(true);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign out and delete" }));
    await waitFor(() => {
      expect(signOut).toHaveBeenCalledTimes(1);
    });
    expect(waiting.discard).toHaveBeenCalledTimes(1);
  });

  it("Send now is offered only when the server can be reached", () => {
    openWaiting(false);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(screen.queryByRole("button", { name: "Send now" })).toBeNull();
    cleanup();
    const { waiting } = openWaiting(true);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    fireEvent.click(screen.getByRole("button", { name: "Send now" }));
    expect(waiting.sendNow).toHaveBeenCalledTimes(1);
  });

  it("Cancel keeps everything, and signing out everywhere asks the same", () => {
    const { signOut, signOutEverywhere, waiting } = openWaiting(true);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText(/still waiting to send/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sign out everywhere" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, sign out everywhere" }));
    expect(screen.getByText(/still waiting to send/)).toBeTruthy();
    expect(signOut).not.toHaveBeenCalled();
    expect(signOutEverywhere).not.toHaveBeenCalled();
    expect(waiting.discard).not.toHaveBeenCalled();
  });
});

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
