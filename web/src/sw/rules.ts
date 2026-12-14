// What the service worker may touch (phase 20, D11, D8, D15). The rules are plain
// functions, so a test can check them without a browser. The worker keeps only the
// app's own static files: the page shell, /assets/*, the icons and the manifest.
// Nothing from the API, nothing from another origin, nothing that isn't a GET.

/** How a request is answered: from the cache first, from the network first with the cache as a fallback, or not at all. */
export type Strategy = "assets" | "shell" | "static" | "pass";

/** The parts of a request the rules look at (a real `Request` fits). */
export interface RequestLike {
  url: string;
  method: string;
  mode: string;
}

/** The paths the worker never touches: the API and the two pages Go draws. */
const neverTouch = ["/api", "/golden", "/dev/views"];

/** The cache key of the page shell: every address in the app answers with this one file. */
export const shellKey = "/index.html";

/** One cache per build, so a new deploy starts clean and the old one is deleted. */
export const cachePrefix = "rezero-app-";

function under(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`);
}

export function strategyFor(request: RequestLike, origin: string): Strategy {
  if (request.method !== "GET") return "pass";
  const url = new URL(request.url);
  if (url.origin !== origin) return "pass";
  if (neverTouch.some((base) => under(url.pathname, base))) return "pass";
  if (url.pathname.startsWith("/assets/")) return "assets";
  if (url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest") {
    return "static";
  }
  if (request.mode === "navigate") return "shell";
  return "pass";
}

/** The parts of a response the rules look at (a real `Response` fits). */
export interface ResponseLike {
  ok: boolean;
  status: number;
  type: string;
  redirected: boolean;
  headers: { get(name: string): string | null };
}

/**
 * Whether an answer may be kept: a plain 200 from our own origin, not a redirect,
 * and never one that says `no-store` (the API says so on every answer, D8).
 */
export function mayKeep(response: ResponseLike): boolean {
  if (!response.ok || response.status !== 200) return false;
  if (response.type !== "basic" || response.redirected) return false;
  const control = response.headers.get("cache-control") ?? "";
  return !/\b(no-store|private)\b/i.test(control);
}

/** The shell is kept only if it really is the page (a navigation to a file or an error page isn't). */
export function isPage(response: ResponseLike): boolean {
  return (response.headers.get("content-type") ?? "").toLowerCase().startsWith("text/html");
}
