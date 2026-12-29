// The API's client (D11 F3): openapi-fetch over the types generated from the
// contract (schema.gen.ts, `npm run gen:api`; never edit it by hand). Every
// page reaches the API through here, at the same address (D8: /api/v1).
import createClient from "openapi-fetch";
import { noteNetworkFailure, noteNetworkSuccess } from "../outbox/connection";
import type { components, paths } from "./schema.gen";

export type Schemas = components["schemas"];
export type HomeView = Schemas["HomeView"];
export type SessionView = Schemas["SessionView"];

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

/** A 401 seen by something that doesn't go through this client (the outbox's own sends, phase 26). */
export function reportSignedOut(): void {
  signedOutHandler?.();
}

const answersItsOwn401 = ["/session", "/crash-reports", "/health"];

api.use({
  onResponse({ request, response }) {
    noteNetworkSuccess(); // an answer of any kind: the server can be reached
    if (response.status !== 401) return undefined;
    const path = new URL(request.url).pathname.slice(baseAddress.length);
    if (!answersItsOwn401.includes(path)) signedOutHandler?.();
    return undefined;
  },
  onError() {
    noteNetworkFailure(); // the request never got an answer (phase 26: the page says it is offline)
    return undefined;
  },
});

export function problemFrom(status: number, body: unknown): ApiProblem {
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
export type ReadingSessionSave = Schemas["ReadingSessionSave"];
export type StoryStatusNow = Schemas["StoryStatusNow"];

/** What became of a save. `invalid` and `conflict` are answers, not crashes; the page says so in words. */
export type SaveResult<T> = { kind: "saved"; data: T } | { kind: "invalid" } | { kind: "conflict" };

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

/** What a save on the Reading Queue's page became, in the same three ways (phase 43). */
export type QueueResult =
  | { kind: "saved"; data: Schemas["QueueSaved"] }
  | { kind: "meanwhile"; words: string }
  | { kind: "invalid"; problems: Record<string, string> };

export interface Answer<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

export function savedOrWhy<T>({
  data,
  error,
  response,
}: Answer<T>):
  | { kind: "saved"; data: T }
  | { kind: "meanwhile"; words: string }
  | { kind: "invalid"; problems: Record<string, string> } {
  if (data !== undefined) return { kind: "saved", data };
  if (typeof error === "object" && error !== null) {
    if (response.status === 409 && "title" in error && typeof error.title === "string") {
      return { kind: "meanwhile", words: error.title };
    }
    if (response.status === 422 && "errors" in error && Array.isArray(error.errors)) {
      const problems: Record<string, string> = {};
      for (const e of error.errors as Schemas["FieldError"][]) problems[e.field] ??= e.message;
      return { kind: "invalid", problems };
    }
  }
  throw problemFrom(response.status, error);
}

// --- The Reading Queue (phase 43) --------------------------------------------------------------

export type QueueView = Schemas["QueueView"];

/** The queue; `seen` (the last answer's) asks what another device changed since. */
export async function fetchQueue(seen?: string): Promise<QueueView> {
  const { data, error, response } = await api.GET("/views/queue", { params: { query: { seen } } });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

export const queueItem = (item: string) => ({ params: { path: { item } } });

export async function moveInQueue(item: string, body: Schemas["QueueMove"]): Promise<QueueResult> {
  return savedOrWhy(await api.PUT("/queue/items/{item}/place", { ...queueItem(item), body }));
}
