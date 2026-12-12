// Where to go after signing in (phase 12): back to the page asked for, but
// only inside this app, so nobody can send Bobi elsewhere through a link
// (an open redirect). Anything else goes Home.

/** The address to return to: the app's own paths only, never sign-in itself. */
export function safeNext(next: string | undefined): string {
  if (next === undefined || next.length > 500) return "/";
  // "//host" and "/\host" are other sites to a browser; control characters
  // and backslashes have no place in a path.
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/";
  for (let i = 0; i < next.length; i++) if (next.charCodeAt(i) < 32) return "/";
  const path = next.split(/[?#]/, 1)[0];
  if (path === "/sign-in") return "/";
  return next;
}
