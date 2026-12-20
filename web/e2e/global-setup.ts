// Runs once before the suite: the suite needs the Go API on 127.0.0.1:8080 with the made-up data and
// the throwaway account's passphrase in a file (CI's "Browser" job starts both, .github/scripts/browser.sh).
// The laptop has no database, so without them the suite stops here, with the way to read a CI run instead.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { exceptionsUsedFile } from "./support/paths.ts";

const api = "http://127.0.0.1:8080/api/v1/health";

export default async function globalSetup(): Promise<void> {
  // A new run starts with no exception counted as used.
  mkdirSync(dirname(exceptionsUsedFile), { recursive: true });
  writeFileSync(exceptionsUsedFile, "");
  const why: string[] = [];
  try {
    const answer = await fetch(api, { signal: AbortSignal.timeout(3_000) });
    if (!answer.ok) why.push(`the API answered ${String(answer.status)} at ${api}`);
  } catch {
    why.push(`there is no API at ${api}`);
  }
  const passphrase = process.env.E2E_PASSPHRASE_FILE ?? "";
  if (passphrase === "" || !existsSync(passphrase)) {
    why.push("E2E_PASSPHRASE_FILE is not set to a file (the file `serve -ci-passphrase` writes)");
  }
  if (why.length > 0) {
    // A plain message and a stop, not a stack trace: this is what the laptop shows.
    console.error(
      [
        "The browser tests need the Go API with the made-up data, and a throwaway account:",
        ...why.map((line) => `  - ${line}`),
        'They run in CI (the "Browser" job). To read a CI run instead: docs/runbook.md, "The browser tests".',
        "Never point them at the dev or production database: they write sessions.",
      ].join("\n"),
    );
    process.exit(1);
  }
}
