import { fileURLToPath } from "node:url";

/** Where the one sign-in (sign-in.setup.ts) keeps its cookie: outside git, gone with the runner. */
export const authFile = fileURLToPath(new URL("../.auth/state.json", import.meta.url));

/** The accessibility exceptions that matched something, one line each (kept in a file: a failed test restarts Playwright’s worker, which would lose a list kept in memory). */
export const exceptionsUsedFile = fileURLToPath(
  new URL("../.auth/a11y-exceptions-used.log", import.meta.url),
);
