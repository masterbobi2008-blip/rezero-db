import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Picture } from "./Picture";
import { notePictureAnswer, pauses } from "./usePicture";

// A cover or a spine that failed to load finds its way back by itself (phase 45.1). The browser's
// loading is played by hand: jsdom loads no pictures.

/** The tries out of sight, oldest first. */
let tries: HTMLImageElement[] = [];
let online = true;

beforeEach(() => {
  tries = [];
  online = true;
  vi.useFakeTimers();
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
  vi.stubGlobal("Image", function () {
    const image = document.createElement("img");
    tries.push(image);
    return image;
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const address = (name: string) => `/api/v1/media/files/${name}/thumb`;
const pass = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
/** What the last try out of sight comes to. */
const answer = (what: "load" | "error") => {
  act(() => {
    tries.at(-1)?.dispatchEvent(new Event(what));
  });
};
const comesBack = (event: "online" | "visibilitychange") => {
  act(() => {
    (event === "online" ? window : document).dispatchEvent(new Event(event));
  });
};

function show(name: string) {
  const view = render(<Picture src={address(name)} fallback={<b>stand-in</b>} />);
  const image = () => view.container.querySelector("img");
  const fail = () => {
    const now = image();
    if (now !== null) fireEvent.error(now);
  };
  return { ...view, image, fail, standIn: () => view.queryByText("stand-in") !== null };
}

describe("a picture", () => {
  it("shows its stand-in while it is tried again, and comes back without a reload", () => {
    const { image, fail, standIn } = show("one");
    expect(standIn()).toBe(false);
    fail();
    expect([image(), standIn()]).toEqual([null, true]);
    pass(pauses[0] - 1);
    expect(tries).toHaveLength(0);
    pass(1);
    expect(tries.map((t) => t.getAttribute("src"))).toEqual([address("one")]);
    expect(standIn()).toBe(true); // until it has loaded whole
    answer("load");
    expect(standIn()).toBe(false);
    expect(image()?.getAttribute("src")).toBe(address("one"));
  });

  it("stops after a few tries, each after a longer pause", () => {
    const { fail, standIn } = show("two");
    fail();
    pauses.forEach((pause, i) => {
      pass(pause);
      expect(tries).toHaveLength(i + 1);
      answer("error");
    });
    pass(3_600_000);
    expect(tries).toHaveLength(pauses.length);
    expect(standIn()).toBe(true);
    expect([...pauses].sort((a, b) => a - b)).toEqual([...pauses]);
  });

  it.each(["online", "visibilitychange"] as const)("tries again at once on %s", (event) => {
    const { image, fail } = show(`back-${event}`);
    fail();
    for (const pause of pauses) {
      pass(pause);
      answer("error");
    }
    comesBack(event);
    expect(tries).toHaveLength(pauses.length + 1);
    comesBack(event); // one is on its way already
    expect(tries).toHaveLength(pauses.length + 1);
    answer("load");
    expect(image()).not.toBeNull();
  });

  it("asks for nothing without a connection, and goes on when it is back", () => {
    const { image, fail } = show("three");
    online = false;
    fail();
    pass(3_600_000);
    expect(tries).toHaveLength(0);
    online = true;
    comesBack("online");
    answer("load");
    expect(image()).not.toBeNull();
  });

  it.each([404, 403, 401])(
    "never asks again after a %i, as for a cover the rule hides",
    (status) => {
      const { fail, standIn } = show(`gone-${String(status)}`);
      notePictureAnswer(address(`gone-${String(status)}`), { responseStatus: status });
      fail();
      pass(3_600_000);
      comesBack("online");
      comesBack("visibilitychange");
      expect(tries).toHaveLength(0);
      expect(standIn()).toBe(true);
    },
  );

  it("asks for nothing after it has left the page, or where the server sent no address", () => {
    const { fail, unmount } = show("four");
    fail();
    unmount();
    pass(3_600_000);
    comesBack("online");
    expect(tries).toHaveLength(0);
    const { container } = render(<Picture src={undefined} fallback={<b>stand-in</b>} />);
    expect(container.innerHTML).toBe("<b>stand-in</b>");
  });

  it("gives a new address its own start", () => {
    const { rerender, image, fail } = show("five");
    fail();
    rerender(<Picture src={address("six")} fallback={<b>stand-in</b>} />);
    expect(image()?.getAttribute("src")).toBe(address("six"));
    pass(3_600_000);
    expect(tries).toHaveLength(0);
  });
});
