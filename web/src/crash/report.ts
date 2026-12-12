// Crash reports (D13 O2, phase 11). The report holds fixed codes only (D8:
// logs record IDs, never names or titles): the ID, the kind of crash, the
// built-in error type, the page's route pattern and the build's commit.
// Never the error's message or stack, the address, or anything on the page;
// those stay in this device's console.
import { api, type Schemas } from "../api/client";
import { errorIdPattern } from "./errorId";

export type CrashKind = Schemas["CrashReport"]["kind"];
export type ErrorType = Schemas["CrashReport"]["errorType"];

/** Thrown on purpose by /dev/crash: reported as kind "test". */
export class TestCrash extends Error {}

const builtInTypes: readonly ErrorType[] = [
  "Error",
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "URIError",
  "EvalError",
  "AggregateError",
  "DOMException",
];

/** The built-in kind of error, or "other": never the error's own text. */
export function errorTypeOf(error: unknown): ErrorType {
  if (!(error instanceof Error)) return "other";
  const name = error.name as ErrorType;
  return builtInTypes.includes(name) ? name : "other";
}

// The browsers' words for a part of the app that failed to load: after a
// deploy, an open tab asks for files that are gone (Reload fixes it).
const chunkFailure =
  /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i;

/** The kind of crash: test, chunk, or the kind the catcher gives. */
export function kindOf(error: unknown, caughtAs: CrashKind): CrashKind {
  if (error instanceof TestCrash) return "test";
  if (error instanceof Error && chunkFailure.test(error.message)) return "chunk";
  return caughtAs;
}

const pageShape = /^\/[a-z0-9/$._-]*$/;

/** The route's pattern as the contract takes it ("/stories/$id"); "/" when unsure. */
export function pagePattern(routeId: string | undefined): string {
  if (routeId === undefined || routeId === "__root__" || routeId.length > 100) return "/";
  return pageShape.test(routeId) ? routeId : "/";
}

/**
 * What became of a report: the ID the log has, not reported, or held (the
 * API takes reports from a signed-in session only, so a crash while signed
 * out waits in this tab and goes out right after sign-in, phase 12).
 */
export type ReportOutcome = { reported: true; errorId: string } | { reported: false; held?: true };

/** At most this many reports per page load: a crash that repeats sends once. */
const maxReports = 5;
const sent = new Map<string, Promise<ReportOutcome>>();

export interface CrashReport {
  errorId: string;
  kind: CrashKind;
  errorType: ErrorType;
  page: string;
}

/** Sends a report once per ID; never throws. */
export function reportCrash(report: CrashReport): Promise<ReportOutcome> {
  const earlier = sent.get(report.errorId);
  if (earlier !== undefined) return earlier;
  if (sent.size >= maxReports) return Promise.resolve({ reported: false });
  const outcome = send(report);
  sent.set(report.errorId, outcome);
  return outcome;
}

async function send(report: CrashReport): Promise<ReportOutcome> {
  try {
    const { data, response } = await api.POST("/crash-reports", {
      body: { ...report, webCommit: __WEB_COMMIT__ },
      keepalive: true, // finishes even if the page reloads
    });
    if (data !== undefined && errorIdPattern.test(data.errorId)) {
      return { reported: true, errorId: data.errorId };
    }
    if (response.status === 401 && hold(report)) return { reported: false, held: true };
  } catch {
    // No connection: the panel says so; the ID still shows.
  }
  return { reported: false };
}

// Held reports: codes only (the same fields a report always has), kept in
// this tab's sessionStorage (gone when the tab closes), at most `maxReports`.
const heldKey = "rezero.held-crash-reports";

function held(): CrashReport[] {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(heldKey) ?? "[]");
    return Array.isArray(parsed) ? (parsed as CrashReport[]) : [];
  } catch {
    return [];
  }
}

function hold(report: CrashReport): boolean {
  try {
    const all = held().filter((r) => r.errorId !== report.errorId);
    if (all.length >= maxReports) return false;
    all.push(report);
    sessionStorage.setItem(heldKey, JSON.stringify(all));
    return true;
  } catch {
    return false; // storage refused: the panel says "Not reported"
  }
}

/** Sends the reports held while signed out (right after sign-in); never throws. */
export async function flushHeldReports(): Promise<void> {
  const all = held();
  if (all.length === 0) return;
  try {
    sessionStorage.removeItem(heldKey);
  } catch {
    return;
  }
  for (const report of all) {
    // A report the API refuses again (still signed out) is held again.
    await send(report);
  }
}

/** Forgets every report sent (tests only). */
export function forgetReports(): void {
  sent.clear();
}
