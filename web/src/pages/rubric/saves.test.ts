import { QueryClient } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { dropAllViews, keyOf } from "../../api/kept";
import { openStore } from "../../sw/store";
import { fakeServer } from "../../test-server";
import { sampleRubric } from "./fixture";
import { madeCurrent } from "./saves";

afterEach(async () => {
  vi.unstubAllGlobals();
  await dropAllViews();
});

it("renews the copies kept for offline use, so none shows a score of the version before", async () => {
  const store = await openStore();
  const at = "2026-12-01T10:00:00Z";
  const keep = async (...key: string[]) => store.putView({ key: keyOf(key), data: "old", at });
  await keep("views", "stats");
  await keep("views", "story", "one");
  const sent = fakeServer({
    "GET /api/v1/views/rubric": { status: 200, body: sampleRubric },
    "GET /api/v1/views/stats": { status: 200, body: "new" },
  });

  await madeCurrent(new QueryClient(), { code: "v4", message: "v4 is Current" });

  await vi.waitFor(async () => {
    expect((await store.getView(keyOf(["views", "stats"])))?.data).toBe("new");
  });
  // A single story's copy is made again when it is opened; a list never kept isn't asked for.
  expect(await store.getView(keyOf(["views", "story", "one"]))).toBeUndefined();
  expect(sent.map((s) => s.path)).toEqual(["/api/v1/views/stats"]);
});
