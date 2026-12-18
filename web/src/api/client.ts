// The API's client (D11 F3): openapi-fetch over the types generated from the
// contract (schema.gen.ts, `npm run gen:api`; never edit it by hand). Every
// page reaches the API through here, at the same address (D8: /api/v1).
import createClient from "openapi-fetch";
import type { components, paths } from "./schema.gen";

export type Schemas = components["schemas"];
export type HomeView = Schemas["HomeView"];
export type SessionView = Schemas["SessionView"];
export type WhatsNew = Schemas["WhatsNew"];
export type WhatsNewPhase = Schemas["WhatsNewPhase"];
export type WhatsNewItem = Schemas["WhatsNewItem"];

/** The API's address, which every route's path leaves out (D8). */
const baseAddress = "/api/v1";

export const api = createClient<paths>({
  // Same address as the page (D8): the absolute form works in tests too.
  baseUrl: `${window.location.origin}${baseAddress}`,
  // Looked up on each call, so tests can stand in for the server.
  fetch: (request) => globalThis.fetch(request),
});

/**
 * The API answered with a problem (D8). A problem with an error ID is
 * already in the log: the crash panel shows that ID and reports nothing.
 */
export class ApiProblem extends Error {
  readonly status: number;
  readonly errorId: string | undefined;
  constructor(status: number, errorId?: string) {
    super(`The API answered ${String(status)}`);
    this.name = "ApiProblem";
    this.status = status;
    this.errorId = errorId;
  }
}

// What happens when a locked route answers 401 (phase 12): the web app
// registers it once (main.tsx). These routes answer 401 as part of their job,
// so they never trigger it: sign-in (wrong passphrase), the session check
// (the sign-in guard asks it), crash reports (held until sign-in), health.
let signedOutHandler: (() => void) | undefined;

/** Says what to do when a session ends mid-page; the last one registered wins. */
export function onSignedOut(handler: (() => void) | undefined): void {
  signedOutHandler = handler;
}

const answersItsOwn401 = ["/session", "/crash-reports", "/health"];

api.use({
  onResponse({ request, response }) {
    if (response.status !== 401) return undefined;
    const path = new URL(request.url).pathname.slice(baseAddress.length);
    if (!answersItsOwn401.includes(path)) signedOutHandler?.();
    return undefined;
  },
});

function problemFrom(status: number, body: unknown): ApiProblem {
  const id =
    typeof body === "object" &&
    body !== null &&
    "errorId" in body &&
    typeof body.errorId === "string"
      ? body.errorId
      : undefined;
  return new ApiProblem(status, id);
}

/** Home's view (the API answers 401 when signed out; see `onSignedOut`). */
export async function fetchHome(): Promise<HomeView> {
  const { data, error, response } = await api.GET("/views/home");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** What each finished phase built, newest first (phase 13). Locked like Home. */
export async function fetchWhatsNew(): Promise<WhatsNew> {
  const { data, error, response } = await api.GET("/whats-new");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** The API's version (health is open for good, and answers it even when unhealthy). */
export async function fetchVersion(): Promise<string> {
  const { data, error, response } = await api.GET("/health");
  if (data !== undefined) return data.version;
  if (typeof error === "object" && "version" in error) return error.version;
  throw problemFrom(response.status, error);
}

/**
 * Who is signed in, or null when nobody is (401). The one place a 401 is an
 * ordinary answer, so it never triggers `onSignedOut`.
 */
export async function fetchSession(): Promise<SessionView | null> {
  const { data, error, response } = await api.GET("/session");
  if (data !== undefined) return data;
  if (response.status === 401) return null;
  throw problemFrom(response.status, error);
}

/** What became of a sign-in try; the words are the page's. */
export type SignInResult =
  { ok: true } | { ok: false; why: "wrong" | "slow" | "fill" | "offline"; wait?: string };

/** Signs in (D8 A3): the cookie arrives with the answer; the page never sees it. */
export async function signIn(name: string, passphrase: string): Promise<SignInResult> {
  try {
    const { response, error } = await api.POST("/session", { body: { name, passphrase } });
    if (response.ok) return { ok: true };
    if (response.status === 401) return { ok: false, why: "wrong" };
    if (response.status === 429) {
      // Go says the wait in words ("2 minutes"): React never rounds.
      const detail =
        typeof error === "object" && "detail" in error && typeof error.detail === "string"
          ? error.detail
          : undefined;
      return { ok: false, why: "slow", wait: detail };
    }
    if (response.status === 422) return { ok: false, why: "fill" };
    throw problemFrom(response.status, error);
  } catch (e) {
    if (e instanceof ApiProblem) throw e;
    return { ok: false, why: "offline" };
  }
}

/** Ends this device's session. */
export async function signOut(): Promise<void> {
  const { response, error } = await api.DELETE("/session");
  if (!response.ok && response.status !== 401) throw problemFrom(response.status, error);
}

/** Ends every session, this one included. */
export async function signOutEverywhere(): Promise<void> {
  const { response, error } = await api.DELETE("/sessions");
  if (!response.ok && response.status !== 401) throw problemFrom(response.status, error);
}

// --- Log reading (phase 25) ------------------------------------------------------------------

export type LogView = Schemas["LogView"];
export type LogPreview = Schemas["LogPreview"];
export type LogPreviewRequest = Schemas["LogPreviewRequest"];
export type ReadingSessionSave = Schemas["ReadingSessionSave"];
export type ReadingSessionSaved = Schemas["ReadingSessionSaved"];
export type ReadingSessionView = Schemas["ReadingSessionView"];
export type ReadingSessionChange = Schemas["ReadingSessionChange"];
export type ReadingSessionChanged = Schemas["ReadingSessionChanged"];
export type StoryStatusNow = Schemas["StoryStatusNow"];

/** The log's opening view; `story` or `volume` (the address's choice) says which item. A 404 is `ApiProblem` with status 404: "not there". */
export async function fetchLogView(story?: string, volume?: string): Promise<LogView> {
  const { data, error, response } = await api.GET("/views/log", {
    params: { query: { story, volume } },
  });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** The answer to the form as it stands (every change, and on opening). */
export async function previewLog(body: LogPreviewRequest): Promise<LogPreview> {
  const { data, error, response } = await api.POST("/previews/log", { body });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** What became of a save. `invalid` and `conflict` are answers, not crashes; the page says so in words. */
export type SaveResult<T> = { kind: "saved"; data: T } | { kind: "invalid" } | { kind: "conflict" };

/** Logs a session. The same `opId` sent again gets the first answer and writes nothing (D15 N1). */
export async function saveSession(
  body: ReadingSessionSave,
): Promise<SaveResult<ReadingSessionSaved>> {
  const { data, error, response } = await api.POST("/reading-sessions", { body });
  if (data !== undefined) return { kind: "saved", data };
  if (response.status === 422) return { kind: "invalid" };
  if (response.status === 409) return { kind: "conflict" };
  throw problemFrom(response.status, error);
}

/** A saved session, as the edit page opens it. A 404 is "not there". */
export async function fetchReadingSession(id: string): Promise<ReadingSessionView> {
  const { data, error, response } = await api.GET("/reading-sessions/{id}", {
    params: { path: { id } },
  });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** Saves a change to a logged session. `conflict` means it changed elsewhere. */
export async function changeReadingSession(
  id: string,
  body: ReadingSessionChange,
): Promise<SaveResult<ReadingSessionChanged>> {
  const { data, error, response } = await api.PATCH("/reading-sessions/{id}", {
    params: { path: { id } },
    body,
  });
  if (data !== undefined) return { kind: "saved", data };
  if (response.status === 422) return { kind: "invalid" };
  if (response.status === 409) return { kind: "conflict" };
  throw problemFrom(response.status, error);
}

/** The answer to "Set Completed?": the story's status, saved. */
export async function changeStoryStatus(
  id: string,
  baseVersion: number,
  status: Schemas["StoryStatus"],
): Promise<SaveResult<StoryStatusNow>> {
  const { data, error, response } = await api.PATCH("/side-stories/{id}/status", {
    params: { path: { id } },
    body: { baseVersion, status },
  });
  if (data !== undefined) return { kind: "saved", data };
  if (response.status === 409) return { kind: "conflict" };
  throw problemFrom(response.status, error);
}
