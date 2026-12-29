import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { signIn } from "../api/calls";
import { fetchHome, fetchSession, onSignedOut } from "../api/client";
import { fakeServer } from "../test-server";
import { watchForSignOut } from "./watch";

const problem = (status: number, extra: object = {}) => ({
  status,
  body: { type: "urn:x", title: "x", status, ...extra },
});

afterEach(() => {
  onSignedOut(undefined);
});

describe("a session that ends mid-page", () => {
  it("goes to sign-in and empties the cache when a locked route answers 401", async () => {
    fakeServer({ "GET /api/v1/views/home": problem(401) });
    const client = new QueryClient();
    client.setQueryData(["views", "home"], { readingPosition: 6 });
    client.setQueryData(["views", "side-content"], "a view");
    const goToSignIn = vi.fn(() => Promise.resolve());
    watchForSignOut(client, goToSignIn);

    await expect(fetchHome()).rejects.toMatchObject({ status: 401 });
    await vi.waitFor(() => {
      expect(goToSignIn).toHaveBeenCalledTimes(1);
      expect(client.getQueryData(["views", "side-content"])).toBeUndefined();
    });
    expect(client.getQueryData(["views", "home"])).toBeUndefined();
  });

  it("leaves the routes that answer 401 as part of their job alone", async () => {
    fakeServer({
      "GET /api/v1/session": problem(401),
      "POST /api/v1/session": problem(401),
      "POST /api/v1/crash-reports": problem(401),
    });
    const goToSignIn = vi.fn(() => Promise.resolve());
    watchForSignOut(new QueryClient(), goToSignIn);

    expect(await fetchSession()).toBeNull();
    expect(await signIn("made-up", "a made-up passphrase here")).toEqual({
      ok: false,
      why: "wrong",
    });
    await Promise.resolve();
    expect(goToSignIn).not.toHaveBeenCalled();
  });

  it("goes to sign-in once however many requests were refused", async () => {
    fakeServer({ "GET /api/v1/views/home": problem(401) });
    const goToSignIn = vi.fn(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
    watchForSignOut(new QueryClient(), goToSignIn);
    await Promise.allSettled([fetchHome(), fetchHome(), fetchHome()]);
    await vi.waitFor(() => {
      expect(goToSignIn).toHaveBeenCalledTimes(1);
    });
  });
});

describe("what sign-in answers", () => {
  it("passes Go's own words for a wait", async () => {
    fakeServer({
      "POST /api/v1/session": problem(429, { detail: "Too many tries. Try again in 2 minutes." }),
    });
    expect(await signIn("made-up", "x")).toEqual({
      ok: false,
      why: "slow",
      wait: "Too many tries. Try again in 2 minutes.",
    });
  });
  it("says offline when the server can't be reached", async () => {
    fakeServer({ "POST /api/v1/session": "offline" });
    expect(await signIn("made-up", "x")).toEqual({ ok: false, why: "offline" });
  });
  it("is ok on 204", async () => {
    fakeServer({ "POST /api/v1/session": { status: 204 } });
    expect(await signIn("made-up", "x")).toEqual({ ok: true });
  });
});
