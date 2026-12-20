import { fileURLToPath } from "node:url";

/** Where the one sign-in (sign-in.setup.ts) keeps its cookie: outside git, gone with the runner. */
export const authFile = fileURLToPath(new URL("../.auth/state.json", import.meta.url));
