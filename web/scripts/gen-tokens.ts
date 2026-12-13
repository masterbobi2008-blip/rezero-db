// `npm run gen:tokens`: writes src/design/tokens.gen.css and report.gen.json
// from src/design/tokens.ts (phase 17). Node runs this file as it is (it strips
// the types), so there is nothing to install. The tests and CI run the same
// builders and fail if the committed files differ.
import { writeFileSync } from "node:fs";
import { buildCss, buildReport, serializeReport } from "../src/design/tools/build.ts";

const dir = new URL("../src/design/", import.meta.url);
const report = buildReport();
writeFileSync(new URL("tokens.gen.css", dir), buildCss());
writeFileSync(new URL("report.gen.json", dir), serializeReport(report));

const { gated, passed, failed, decoration } = report.totals;
console.log(
  `tokens.gen.css and report.gen.json written: ${String(passed)} of ${String(gated)} checks pass, ${String(failed)} fail, ${String(decoration)} decoration rows shown.`,
);
for (const c of report.checks.filter((x) => x.gated && !x.pass)) {
  console.log(
    `  FAIL ${c.theme}/${c.scene ?? "-"} ${c.name}: ${c.shown} (needs ${String(c.need)})`,
  );
}
for (const b of report.bands) {
  for (const g of b.gaps.filter((x) => !x.pass)) {
    console.log(
      `  FAIL bands ${b.theme} ${g.vision} ${String(g.from + 1)}→${String(g.from + 2)}: ${g.shown} (needs ${String(b.need)})`,
    );
  }
}
if (failed > 0) process.exitCode = 1;
