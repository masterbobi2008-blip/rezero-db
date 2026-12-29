import { expect, it } from "vitest";
import { sumLine } from "./sumLine";

it("keeps a date and the answer in one piece", () => {
  expect(sumLine("11 Dec 2026 − 1 Jul 2026 + 1 = 164")).toBe(
    "11\u00a0Dec\u00a02026 − 1\u00a0Jul\u00a02026 + 1 =\u00a0164",
  );
  expect(sumLine("17 + 0 = 17")).toBe("17 + 0 =\u00a017");
});
