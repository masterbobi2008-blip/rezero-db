import { createFileRoute } from "@tanstack/react-router";
import { TestCrash } from "../crash/report";

// /dev/crash (04, "Developer page"): breaks on purpose to show the crash
// panel; in no menu. Its report is kind "test". On production the report
// is refused until sign-in (pick 4c), so the panel says "Not reported".
export const Route = createFileRoute("/dev/crash")({
  staticData: { title: "Crash page" },
  component: DevCrash,
});

function DevCrash(): never {
  throw new TestCrash("A crash on purpose (/dev/crash).");
}
