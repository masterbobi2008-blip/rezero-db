// The accessibility scan (phase 30, TEST-3, D12 S2): axe-core on the open page against WCAG 2.2 AA
// (A and AA of 2.0, 2.1 and 2.2). ANY violation fails, whatever its impact. What axe cannot decide
// ("needs review", mostly text over the painted scenes) goes into the report and the job summary and
// does not block; phase 16 and 17 measured those contrasts by hand. A known exception is written in
// a11y-exceptions.ts with its reason, and a test fails when one no longer matches anything.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { exceptions } from "./a11y-exceptions.ts";
import { exceptionsUsedFile } from "./paths.ts";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** The exceptions that matched something in this run (a stale one is a failure, see staleExceptions). */
const usedKey = (project: string, rule: string, selector: string) =>
  `${project} ${rule} ${selector}`;

export interface Violation {
  rule: string;
  impact: string;
  help: string;
  where: string[];
}

/** What axe finds on the page now that no recorded exception covers. */
export async function findViolations(
  page: Page,
  project: string,
): Promise<{ violations: Violation[]; review: string[] }> {
  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  const violations: Violation[] = [];
  for (const v of results.violations) {
    const nodes = v.nodes.filter((node) => {
      const selector = node.target.map(String).join(" ");
      const match = exceptions.find(
        (e) =>
          e.rule === v.id &&
          selector.includes(e.selector) &&
          (e.html === undefined || node.html.includes(e.html)) &&
          (e.projects === undefined || e.projects.includes(project)),
      );
      if (match !== undefined) {
        mkdirSync(dirname(exceptionsUsedFile), { recursive: true });
        appendFileSync(exceptionsUsedFile, `${usedKey(project, match.rule, match.selector)}\n`);
      }
      return match === undefined;
    });
    if (nodes.length === 0) continue;
    violations.push({
      rule: v.id,
      impact: v.impact ?? "unknown",
      help: v.help,
      where: nodes.slice(0, 3).map((n) => n.target.map(String).join(" ")),
    });
  }
  const review = results.incomplete.map((v) => `${v.id} (${String(v.nodes.length)})`);
  return { violations, review };
}

/** The scan as a check: every violation is listed at once (a soft check, so one run shows them all). */
export async function checkAccessibility(
  page: Page,
  label: string,
  project: string,
): Promise<void> {
  const { violations, review } = await findViolations(page, project);
  expect
    .soft(
      violations.map((v) => `${v.rule} (${v.impact}): ${v.help} → ${v.where.join(" | ")}`),
      `Accessibility (WCAG 2.2 AA) on ${label}`,
    )
    .toEqual([]);
  if (review.length > 0) {
    test
      .info()
      .annotations.push({ type: "needs-review", description: `${label}: ${review.join(", ")}` });
  }
}

/** Exceptions that matched nothing in this run: remove them (they were fixed). */
export function staleExceptions(project: string): string[] {
  const used = new Set(
    existsSync(exceptionsUsedFile) ? readFileSync(exceptionsUsedFile, "utf8").split("\n") : [],
  );
  return exceptions
    .filter((e) => e.projects === undefined || e.projects.includes(project))
    .filter((e) => !used.has(usedKey(project, e.rule, e.selector)))
    .map((e) => `${e.rule} ${e.selector}`);
}
