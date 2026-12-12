// The API's client (D11 F3): openapi-fetch over the types generated from the
// contract (schema.gen.ts, `npm run gen:api`; never edit it by hand). Every
// page reaches the API through here, at the same address (D8: /api/v1).
import createClient from "openapi-fetch";
import type { components, paths } from "./schema.gen";

export type Schemas = components["schemas"];
export type HomeView = Schemas["HomeView"];

export const api = createClient<paths>({
  // Same address as the page (D8): the absolute form works in tests too.
  baseUrl: `${window.location.origin}/api/v1`,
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

/**
 * Home's view, or "locked": on production every view answers 404 until
 * sign-in (phase 9, pick 3a; phase 11, pick 5a).
 */
export type HomeAnswer = { locked: true } | { locked: false; view: HomeView };

export async function fetchHome(): Promise<HomeAnswer> {
  const { data, error, response } = await api.GET("/views/home");
  if (data !== undefined) return { locked: false, view: data };
  if (response.status === 404) return { locked: true };
  throw problemFrom(response.status, error);
}

/** The API's version (health is open for good, and answers it even when unhealthy). */
export async function fetchVersion(): Promise<string> {
  const { data, error, response } = await api.GET("/health");
  if (data !== undefined) return data.version;
  if (typeof error === "object" && "version" in error) return error.version;
  throw problemFrom(response.status, error);
}
