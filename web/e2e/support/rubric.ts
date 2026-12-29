// Rubric as the made-up data can't show it (phase 60): a Draft, a story kept at 10.00, no ratings,
// another formula. The page's own tests use the same stand-in.
import type { Page } from "@playwright/test";

export * as made from "../../src/pages/rubric/fixture.ts";

export const rubricView = "**/api/v1/views/rubric";

/** The page of one version (phase 63): a Draft can only be seen with stand-ins. */
export * as versions from "../../src/pages/rubric/version/fixture.ts";

export const rubricVersionView = "**/api/v1/views/rubric/*";

interface Rubric {
  code: string;
  versions: { code: string; name: string; status: string; stamp: string }[];
}

const rubricNow = async (page: Page): Promise<Rubric> =>
  (await (await page.request.get("/api/v1/views/rubric")).json()) as Rubric;

/** v3 is Current again and no Draft a test added is left: the others share this database. */
export async function tidyVersions(page: Page): Promise<void> {
  const opId = () => crypto.randomUUID().replace(/^(.{14})4/, (_, head: string) => `${head}7`);
  let rubric = await rubricNow(page);
  const v3 = rubric.versions.find((v) => v.code === "v3");
  if (rubric.code !== "v3" && v3 !== undefined) {
    await page.request.put("/api/v1/rubric/versions/v3/current", {
      data: {
        opId: opId(),
        stamp: v3.stamp,
        now: rubric.code,
        undo: false,
        undated: false,
        draft: false,
      },
    });
    rubric = await rubricNow(page);
  }
  for (const v of rubric.versions.filter((x) => x.code.startsWith("e2e-"))) {
    await page.request.delete(`/api/v1/rubric/versions/${v.code}?stamp=${v.stamp}&opId=${opId()}`);
  }
}
