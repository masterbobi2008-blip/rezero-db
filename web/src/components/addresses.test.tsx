import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetAddresses } from "./addresses";
import { Picture } from "./Picture";

// A picture this device has is asked for under the address it loaded from (phase 78, Part 3),
// so the browser shows its own copy although the server's pass has changed since.

const address = (pass: string) => `/api/v1/media/files/one/thumb?until=1&pass=${pass}`;
const shown = (src: string | undefined) => {
  const { container } = render(<Picture src={src} fallback={<b>stand-in</b>} />);
  return container.querySelector("img");
};

beforeEach(forgetAddresses);
afterEach(cleanup);

describe("the pictures this device has", () => {
  it("keeps the address a picture loaded from", () => {
    const first = shown(address("a"));
    expect(first?.getAttribute("src")).toBe(address("a"));
    if (first !== null) fireEvent.load(first);
    expect(shown(address("b"))?.getAttribute("src")).toBe(address("a"));
  });

  it("takes the new address of one that never loaded", () => {
    const first = shown(address("a"));
    if (first !== null) fireEvent.error(first);
    expect(shown(address("b"))?.getAttribute("src")).toBe(address("b"));
  });

  it("shows nothing the server sends no address for, though the device has it", () => {
    const first = shown(address("a"));
    if (first !== null) fireEvent.load(first);
    expect(shown(undefined)).toBeNull();
  });

  it("remembers over a visit, and forgets when the session ends", async () => {
    const first = shown(address("a"));
    if (first !== null) fireEvent.load(first);
    vi.resetModules();
    const again = await import("./addresses");
    expect(again.knownAddress(address("b"))).toBe(address("a"));
    again.forgetAddresses();
    expect(again.knownAddress(address("b"))).toBe(address("b"));
    expect(localStorage.getItem("rezero.pictures")).toBeNull();
  });

  it("leaves an address without a pass as it is", () => {
    expect(shown("/api/v1/media/files/one/thumb")?.getAttribute("src")).toBe(
      "/api/v1/media/files/one/thumb",
    );
  });
});
