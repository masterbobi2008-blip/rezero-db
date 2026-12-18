import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { noteNetworkFailure, noteNetworkSuccess } from "../outbox/connection";
import { OfflineBanner } from "./OfflineBanner";

// The offline banner (phase 26, D14 FBK-3): there while the server can't be reached.

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const words =
  "You’re offline. Sessions you save wait on this device and are sent when you’re back.";

describe("the offline banner", () => {
  it("is not there while the server can be reached", () => {
    render(<OfflineBanner />);
    expect(screen.queryByText(words)).toBeNull();
  });

  it("appears when a request fails on the network, and goes when one gets through", () => {
    render(<OfflineBanner />);
    act(() => {
      noteNetworkFailure();
    });
    expect(screen.getByRole("status").textContent).toContain(words);
    act(() => {
      noteNetworkSuccess();
    });
    expect(screen.queryByText(words)).toBeNull();
  });

  it("appears when the browser itself says there is no network, and goes when it says it is back", () => {
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<OfflineBanner />);
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByText(words)).toBeTruthy();
    onLine.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.queryByText(words)).toBeNull();
  });
});
