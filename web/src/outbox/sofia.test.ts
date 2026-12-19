import { describe, expect, it } from "vitest";
import { dayBefore, sofiaToday } from "./sofia";

// Sofia's date on the device (phase 26, D15 N1): fixed when a session is logged, in Sofia's
// time whatever zone the device is in, with summer time and month ends right.

describe("Sofia's date", () => {
  it("a session logged at 23:50 in Sofia is that day; at 00:10 it is the next", () => {
    // Winter: Sofia is UTC+2.
    expect(sofiaToday(new Date("2026-12-19T21:50:00Z"))).toBe("2026-12-19"); // 23:50
    expect(sofiaToday(new Date("2026-12-19T22:10:00Z"))).toBe("2026-12-20"); // 00:10
  });

  it("follows summer time (UTC+3)", () => {
    expect(sofiaToday(new Date("2026-07-01T20:59:00Z"))).toBe("2026-07-01"); // 23:59
    expect(sofiaToday(new Date("2026-07-01T21:00:00Z"))).toBe("2026-07-02"); // 00:00
  });

  it("is right on both days the clocks change", () => {
    // 29 Mar 2026: 03:00 becomes 04:00 (at 01:00 UTC).
    expect(sofiaToday(new Date("2026-03-28T21:59:00Z"))).toBe("2026-03-28");
    expect(sofiaToday(new Date("2026-03-28T22:00:00Z"))).toBe("2026-03-29");
    expect(sofiaToday(new Date("2026-03-29T20:59:00Z"))).toBe("2026-03-29");
    expect(sofiaToday(new Date("2026-03-29T21:00:00Z"))).toBe("2026-03-30");
    // 25 Oct 2026: 04:00 becomes 03:00 (at 01:00 UTC).
    expect(sofiaToday(new Date("2026-10-24T20:59:00Z"))).toBe("2026-10-24");
    expect(sofiaToday(new Date("2026-10-24T21:00:00Z"))).toBe("2026-10-25");
    expect(sofiaToday(new Date("2026-10-25T21:59:00Z"))).toBe("2026-10-25");
    expect(sofiaToday(new Date("2026-10-25T22:00:00Z"))).toBe("2026-10-26");
  });

  it("is the same whatever zone the device is in", () => {
    const before = process.env.TZ;
    try {
      for (const zone of ["Pacific/Auckland", "America/Los_Angeles", "UTC"]) {
        process.env.TZ = zone;
        expect(sofiaToday(new Date("2026-12-19T22:10:00Z"))).toBe("2026-12-20");
      }
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  });
});

describe("the day before", () => {
  it.each([
    ["2026-12-20", "2026-12-19"],
    ["2026-12-01", "2026-11-30"],
    ["2027-01-01", "2026-12-31"],
    ["2026-03-01", "2026-02-28"],
    ["2024-03-01", "2024-02-29"], // a leap year
    ["2026-03-29", "2026-03-28"], // the day the clocks go forward
    ["2026-10-26", "2026-10-25"], // the day after they go back
  ])("%s is the day after %s", (date, before) => {
    expect(dayBefore(date)).toBe(before);
  });

  it("refuses text that isn't a date", () => {
    expect(() => dayBefore("yesterday")).toThrow();
  });
});
