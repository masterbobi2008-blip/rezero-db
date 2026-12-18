import { describe, expect, it } from "vitest";
import { newOpId } from "./opId";

describe("newOpId", () => {
  it("makes a UUIDv7 the contract accepts", () => {
    const id = newOpId();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("starts with the time, so IDs sort in the order they were made", () => {
    const a = newOpId(1_700_000_000_000);
    const b = newOpId(1_700_000_000_001);
    expect(a < b).toBe(true);
    expect(a.startsWith("018bcfe5-6800")).toBe(true);
  });

  it("is different each time", () => {
    expect(newOpId(5)).not.toBe(newOpId(5));
  });
});
