import { describe, expect, it } from "vitest";
import { settle } from "./snap";

const thread = {
  snap: [
    { from: 128, to: 132, page: 130 },
    { from: 198, to: 202, page: 200 },
  ],
};

describe("settle", () => {
  it("lands on the chapter end the server's table names", () => {
    expect(settle(thread, 128)).toBe(130);
    expect(settle(thread, 131)).toBe(130);
    expect(settle(thread, 200)).toBe(200);
  });

  it("leaves a page the table doesn't list where it is", () => {
    expect(settle(thread, 140)).toBe(140);
    expect(settle({ snap: [] }, 77)).toBe(77);
  });
});
