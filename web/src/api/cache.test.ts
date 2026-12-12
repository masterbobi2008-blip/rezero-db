import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { followReadingPosition } from "./cache";

const home = (readingPosition: number) => ({ locked: false, view: { readingPosition } });

describe("the cache follows the reading position (D8)", () => {
  it("drops the other views when Home reports a new position", async () => {
    const client = new QueryClient();
    followReadingPosition(client);
    await client.query({ queryKey: ["views", "home"], queryFn: () => home(6) });
    await client.query({ queryKey: ["views", "side-content"], queryFn: () => "a view" });
    await client.query({ queryKey: ["health", "version"], queryFn: () => "0.11" });
    await client.query({ queryKey: ["views", "home"], queryFn: () => home(6), staleTime: 0 });
    expect(client.getQueryData(["views", "side-content"])).toBe("a view");

    await client.query({ queryKey: ["views", "home"], queryFn: () => home(7), staleTime: 0 });
    expect(client.getQueryData(["views", "side-content"])).toBeUndefined();
    expect(client.getQueryData(["views", "home"])).toEqual(home(7));
    expect(client.getQueryData(["health", "version"])).toBe("0.11");
  });
});
