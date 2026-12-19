import { renderHook, act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { openStore } from "../sw/store";
import { ApiProblem } from "./client";
import { dropAllViews, dropViewsExcept, kept, showingACopy, useAsOf } from "./kept";

// The copies kept on the device for offline (phase 26, D15 N5).

const home = ["views", "home"] as const;
const log = ["views", "log", "", ""] as const;
const offline = () => Promise.reject(new TypeError("Failed to fetch"));
const later = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("a kept view", () => {
  it("gives the answer and keeps it", async () => {
    expect(await kept(home, () => Promise.resolve({ day: 164 }))).toEqual({ day: 164 });
    await later();
    expect((await (await openStore()).getView("views|home"))?.data).toEqual({ day: 164 });
    expect(showingACopy()).toBe(false);
  });

  it("gives the copy, and says when it was made, when the server can't be reached", async () => {
    await kept(home, () => Promise.resolve({ day: 164 }));
    await later();
    const { result } = renderHook(() => useAsOf(home));
    expect(result.current).toBeUndefined();
    let answer: unknown;
    await act(async () => {
      answer = await kept(home, offline);
    });
    expect(answer).toEqual({ day: 164 });
    expect(result.current).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(showingACopy()).toBe(true);
    // The server is back: the live answer takes over and the label goes.
    await act(async () => {
      await kept(home, () => Promise.resolve({ day: 165 }));
    });
    expect(result.current).toBeUndefined();
    expect(showingACopy()).toBe(false);
  });

  it("fails as before when there is no copy yet", async () => {
    await expect(kept(home, offline)).rejects.toThrow("Failed to fetch");
  });

  it("never replaces an answer from the API with a copy", async () => {
    await kept(home, () => Promise.resolve({ day: 164 }));
    await later();
    await expect(
      kept(home, () => Promise.reject(new ApiProblem(500, "E-ABCDEF"))),
    ).rejects.toBeInstanceOf(ApiProblem);
    expect(showingACopy()).toBe(false);
  });

  it("keeps only what is worth keeping", async () => {
    await kept<{ name: string } | null>(["session"], () => Promise.resolve(null), {
      keep: (s) => s !== null,
    });
    await later();
    expect(await (await openStore()).getView("session")).toBeUndefined();
  });
});

describe("dropping copies", () => {
  it("a new reading position drops every view but the one that reported it, and not the session", async () => {
    await kept(home, () => Promise.resolve(1));
    await kept(log, () => Promise.resolve(2));
    await kept(["session"], () => Promise.resolve({ name: "x" }));
    await later();
    await dropViewsExcept(home);
    const store = await openStore();
    expect(await store.getView("views|home")).toBeDefined();
    expect(await store.getView("views|log||")).toBeUndefined();
    expect(await store.getView("session")).toBeDefined();
  });

  it("signing out drops every copy", async () => {
    await kept(home, () => Promise.resolve(1));
    await kept(["session"], () => Promise.resolve({ name: "x" }));
    await later();
    await dropAllViews();
    const store = await openStore();
    expect(await store.getView("views|home")).toBeUndefined();
    expect(await store.getView("session")).toBeUndefined();
    await expect(kept(home, offline)).rejects.toThrow();
  });
});
