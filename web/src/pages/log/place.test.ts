import { describe, expect, it } from "vitest";
import type { LogForm, Thread } from "./model";
import { placed } from "./place";

// The light goes to the page just chosen before the server answers (phase 78, Part 3). Go's
// `TestTheThreadIsOneStepPerPage` holds the server's own answers to the same line.

/** 100 pages, "Pages from" 21, nothing chosen yet: a page is one percent of the track. */
const open: Thread = {
  min: 21,
  max: 100,
  value: 21,
  progress: "20",
  stretchStart: "0",
  stretchScale: "0",
  stretchOpacity: "1",
  light: "20",
  lightSet: false,
  ticks: ["50"],
  labels: [],
  sliderStart: "21",
  sliderWidth: "79",
  valueText: "not set yet, starts at page 21",
  back10: 21,
  forward10: 31,
  snap: [],
  bubbleChapter: "",
  bubbleShift: "-50",
  hint: "Drag the light.",
};
const form: LogForm = {
  work: "work-v5",
  from: "21",
  to: "",
  dateMode: "today",
  otherDate: "",
  reread: false,
  estimated: false,
  notes: "",
  otherTitle: "",
  otherPages: "",
};

describe("the thread before the answer", () => {
  it.each([
    ["21", 21, "0.01"],
    ["60", 60, "0.4"],
    ["100", 100, "0.8"],
  ])("puts the light at the end of page %s and the stretch behind it", (to, light, scale) => {
    const now = placed(open, { ...form, to }, "work-v5");
    expect(Number(now.light)).toBeCloseTo(light, 6);
    expect(Number(now.stretchStart)).toBeCloseTo(20, 6);
    expect(Number(now.stretchScale)).toBeCloseTo(Number(scale), 6);
    expect([now.value, now.lightSet, now.valueText]).toEqual([light, true, `page ${to}`]);
    expect(now.hint).toBe(open.hint); // the words stay the server's
  });

  it("leaves the server's own answer alone once it is there", () => {
    const answered: Thread = { ...open, value: 60, lightSet: true, light: "60.001" };
    expect(placed(answered, { ...form, to: "60" }, "work-v5")).toBe(answered);
  });

  it.each([
    ["nothing typed", { to: "" }],
    ["a page past the last one", { to: "101" }],
    ["a page before the first", { to: "20" }],
    ["something that isn't a page", { to: "6o" }],
    ["another Pages from", { from: "30", to: "60" }],
    ["another item", { work: "work-new", to: "60" }],
  ])("waits for the answer with %s", (_, change) => {
    expect(placed(open, { ...form, ...change }, "work-v5")).toBe(open);
  });

  it("waits when there is only one page left", () => {
    const last = { ...open, min: 100, sliderStart: "100", sliderWidth: "0" };
    expect(placed(last, { ...form, from: "100", to: "100" }, "work-v5")).toBe(last);
  });
});
