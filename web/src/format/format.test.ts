import { describe, expect, it } from "vitest";
import {
  formatAsOf,
  formatCount,
  formatDate,
  formatDateRange,
  formatDecimal,
  formatExact,
  formatLongDate,
  formatNearDate,
  formatNumber,
  formatPages,
  formatRange,
  formatShortDate,
  formatSigned,
  formatTime,
  formatWeekday,
  formatWhole,
} from "./format";

// 03, "Words and numbers": every example it gives is a case here.

describe("dates", () => {
  it("writes a date as 28 Nov 2026", () => {
    expect(formatDate("2026-11-28")).toBe("28 Nov 2026");
    expect(formatDate("2026-07-01")).toBe("1 Jul 2026");
  });
  it("writes September as Sep, not Sept", () => {
    expect(formatDate("2026-09-05")).toBe("5 Sep 2026");
  });
  it("has a short and a near form", () => {
    expect(formatShortDate("2026-11-18")).toBe("18 Nov");
    expect(formatNearDate("2026-11-18", "2026-12-11")).toBe("18 Nov");
    expect(formatNearDate("2025-11-18", "2026-12-11")).toBe("18 Nov 2025");
  });
  it("has a long form with the weekday", () => {
    expect(formatLongDate("2026-12-03")).toBe("Thursday, 3 Dec 2026");
    expect(formatWeekday("2026-12-03")).toBe("Thursday");
    expect(formatWeekday("2026-12-03", "short")).toBe("Thu");
    expect(formatLongDate("2027-06-30")).toBe("Wednesday, 30 Jun 2027");
  });
  it("writes ranges, in full across years", () => {
    expect(formatDateRange("2026-07-01", "2026-07-12")).toBe("1 Jul – 12 Jul 2026");
    expect(formatDateRange("2026-12-28", "2027-01-03")).toBe("28 Dec 2026 – 3 Jan 2027");
    expect(formatDateRange("2026-07-01", "2026-07-01")).toBe("1 Jul 2026");
  });
  it("refuses what isn't a real date", () => {
    expect(() => formatDate("2026-02-30")).toThrow();
    expect(() => formatDate("28 Nov 2026")).toThrow();
  });
});

describe("times, shown in Sofia", () => {
  it("moves a UTC moment to Sofia's clock, winter and summer", () => {
    expect(formatTime("2026-11-28T12:05:00Z")).toBe("28 Nov 2026, 14:05");
    expect(formatTime("2026-07-01T21:30:00Z")).toBe("2 Jul 2026, 00:30");
  });
  it("crosses midnight into Sofia's next day", () => {
    expect(formatTime("2026-12-31T22:10:00Z")).toBe("1 Jan 2027, 00:10");
  });
});

describe("numbers", () => {
  it("puts commas in thousands and never rounds", () => {
    expect(formatWhole(2032)).toBe("2,032");
    expect(formatWhole(1234567)).toBe("1,234,567");
    expect(formatDecimal("2032.5")).toBe("2,032.5");
    expect(formatDecimal("5.075")).toBe("5.075");
    expect(formatNumber({ exact: "5.075", shown: "5.08" })).toBe("5.08");
  });
  it("uses a true minus", () => {
    expect(formatDecimal("-0.28")).toBe("−0.28");
    expect(formatWhole(-3)).toBe("−3");
    expect(formatDecimal("-0.00")).toBe("0.00");
  });
  it("signs a value", () => {
    expect(formatSigned(1)).toBe("+1");
    expect(formatSigned(-3)).toBe("−3");
    expect(formatSigned(0)).toBe("0");
    expect(formatSigned("0.25")).toBe("+0.25");
  });
  it("counts with nouns", () => {
    expect(formatCount(1, "page")).toBe("1 page");
    expect(formatCount(2032, "page")).toBe("2,032 pages");
    expect(formatCount(1, "story", "stories")).toBe("1 story");
    expect(formatCount(2, "story", "stories")).toBe("2 stories");
    expect(formatCount(0, "page")).toBe("0 pages");
  });
  it("writes ranges", () => {
    expect(formatRange("0", "5")).toBe("0 to 5");
    expect(formatRange("0", "4.5")).toBe("0 to 4.5");
    expect(formatRange("-3", "1")).toBe("−3 to +1");
  });
  it("writes page spans", () => {
    expect(formatPages(26)).toBe("p. 26");
    expect(formatPages(4, 10)).toBe("p. 4–10");
    expect(formatPages(1200, 1234)).toBe("p. 1,200–1,234");
  });
  it("drops trailing zeros from exact values", () => {
    expect(formatExact("4.7750")).toBe("4.775");
    expect(formatExact("5.000")).toBe("5");
    expect(formatExact("120")).toBe("120");
  });
  it("refuses what isn't a number", () => {
    expect(() => formatDecimal("5,08")).toThrow();
    expect(() => formatWhole(2.5)).toThrow();
  });
});

describe("formatAsOf (phase 26)", () => {
  it("says when a kept answer was made, in Sofia's time", () => {
    expect(formatAsOf("2026-12-19T12:05:00Z")).toBe("As of 19 Dec 2026, 14:05");
    expect(formatAsOf("2026-07-01T20:59:00Z")).toBe("As of 1 Jul 2026, 23:59");
  });
});
