import { afterEach, describe, expect, it } from "vitest";
import { fakeServer } from "../test-server";
import { errorTypeOf, forgetReports, kindOf, pagePattern, reportCrash, TestCrash } from "./report";

afterEach(forgetReports);

const report = {
  errorId: "E-7K2QXM",
  kind: "render",
  errorType: "TypeError",
  page: "/stories/$id",
} as const;

describe("what a report holds", () => {
  it("names only built-in error types", () => {
    expect(errorTypeOf(new TypeError("x"))).toBe("TypeError");
    expect(errorTypeOf(new RangeError("x"))).toBe("RangeError");
    class MadeUpError extends Error {
      override name = "MadeUpError";
    }
    expect(errorTypeOf(new MadeUpError("x"))).toBe("other");
    expect(errorTypeOf("a thrown text")).toBe("other");
  });
  it("tells a test crash and a failed download apart", () => {
    expect(kindOf(new TestCrash("x"), "render")).toBe("test");
    expect(
      kindOf(new TypeError("Failed to fetch dynamically imported module: /assets/a.js"), "render"),
    ).toBe("chunk");
    expect(kindOf(new Error("x"), "promise")).toBe("promise");
  });
  it("sends a route pattern, never an address", () => {
    expect(pagePattern("/stories/$id")).toBe("/stories/$id");
    expect(pagePattern("__root__")).toBe("/");
    expect(pagePattern("/side?status=Read")).toBe("/");
    expect(pagePattern(undefined)).toBe("/");
  });
});

describe("sending", () => {
  it("sends codes only and takes the ID the API keeps", async () => {
    const sent = fakeServer({
      "POST /api/v1/crash-reports": { status: 200, body: { errorId: "E-ABCDEF" } },
    });
    expect(await reportCrash(report)).toEqual({ reported: true, errorId: "E-ABCDEF" });
    expect(sent).toEqual([
      {
        method: "POST",
        path: "/api/v1/crash-reports",
        body: { ...report, webCommit: __WEB_COMMIT__ },
      },
    ]);
  });
  it("sends each ID once", async () => {
    const sent = fakeServer({
      "POST /api/v1/crash-reports": { status: 200, body: { errorId: "E-7K2QXM" } },
    });
    await Promise.all([reportCrash(report), reportCrash(report)]);
    expect(sent).toHaveLength(1);
  });
  it("stops after five reports in one page load", async () => {
    const sent = fakeServer({
      "POST /api/v1/crash-reports": { status: 200, body: { errorId: "E-7K2QXM" } },
    });
    for (const c of "234567") await reportCrash({ ...report, errorId: `E-${c.repeat(6)}` });
    expect(sent).toHaveLength(5);
  });
  it("says not reported when offline or refused", async () => {
    fakeServer({ "POST /api/v1/crash-reports": "offline" });
    expect(await reportCrash(report)).toEqual({ reported: false });
    forgetReports();
    fakeServer({}); // production before sign-in: 404 (pick 4c)
    expect(await reportCrash(report)).toEqual({ reported: false });
  });
});
