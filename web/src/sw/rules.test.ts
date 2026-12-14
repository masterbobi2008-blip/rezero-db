import { describe, expect, it } from "vitest";
import { isPage, mayKeep, strategyFor, type RequestLike, type ResponseLike } from "./rules";

const origin = "https://app.example";
const get = (path: string, mode = "cors"): RequestLike => ({
  url: `${origin}${path}`,
  method: "GET",
  mode,
});

describe("which requests the worker may touch", () => {
  it("never touches the API, the golden page or the views page", () => {
    for (const path of [
      "/api/v1/session",
      "/api/v1/views/home",
      "/api",
      "/api/",
      "/golden",
      "/dev/views",
      "/dev/views/anything",
    ]) {
      expect(strategyFor(get(path), origin), path).toBe("pass");
      expect(strategyFor(get(path, "navigate"), origin), `${path} (a navigation)`).toBe("pass");
    }
  });

  it("never touches a request that isn't a GET", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]) {
      expect(strategyFor({ ...get("/assets/main.js"), method }, origin), method).toBe("pass");
      expect(strategyFor({ ...get("/reading", "navigate"), method }, origin), method).toBe("pass");
    }
  });

  it("never touches another origin", () => {
    for (const url of [
      "https://other.example/assets/main.js",
      "http://app.example/assets/main.js",
      "https://app.example:8443/assets/main.js",
      "https://fonts.example/font.woff2",
    ]) {
      expect(strategyFor({ url, method: "GET", mode: "cors" }, origin), url).toBe("pass");
    }
  });

  it("keeps the app's own files cache-first, and its pages and icons network-first", () => {
    expect(strategyFor(get("/assets/main-abc123.js"), origin)).toBe("assets");
    expect(strategyFor(get("/assets/Alegreya-400.woff2"), origin)).toBe("assets");
    expect(strategyFor(get("/reading", "navigate"), origin)).toBe("shell");
    expect(strategyFor(get("/", "navigate"), origin)).toBe("shell");
    expect(strategyFor(get("/icons/icon-192.png"), origin)).toBe("static");
    expect(strategyFor(get("/manifest.webmanifest"), origin)).toBe("static");
  });

  it("leaves everything else to the browser", () => {
    expect(strategyFor(get("/sw.js"), origin)).toBe("pass");
    expect(strategyFor(get("/anything-else"), origin)).toBe("pass");
  });
});

const answer = (over: Partial<ResponseLike> = {}, headers: Record<string, string> = {}) => ({
  ok: true,
  status: 200,
  type: "basic",
  redirected: false,
  headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
  ...over,
});

describe("which answers may be kept", () => {
  it("keeps a plain 200 from our own origin", () => {
    expect(mayKeep(answer())).toBe(true);
    expect(mayKeep(answer({}, { "cache-control": "public, max-age=31536000, immutable" }))).toBe(
      true,
    );
  });

  it("keeps nothing that failed, redirected, came from elsewhere or isn't a whole answer", () => {
    expect(mayKeep(answer({ ok: false, status: 500 }))).toBe(false);
    expect(mayKeep(answer({ status: 206 }))).toBe(false);
    expect(mayKeep(answer({ redirected: true }))).toBe(false);
    expect(mayKeep(answer({ type: "cors" }))).toBe(false);
    expect(mayKeep(answer({ type: "opaque" }))).toBe(false);
  });

  it("keeps nothing that says no-store or private (every API answer does, D8)", () => {
    expect(mayKeep(answer({}, { "cache-control": "private, no-store" }))).toBe(false);
    expect(mayKeep(answer({}, { "cache-control": "no-store" }))).toBe(false);
    expect(mayKeep(answer({}, { "cache-control": "private" }))).toBe(false);
  });

  it("takes the shell only when the answer is a page", () => {
    expect(isPage(answer({}, { "content-type": "text/html; charset=utf-8" }))).toBe(true);
    expect(isPage(answer({}, { "content-type": "application/json" }))).toBe(false);
    expect(isPage(answer())).toBe(false);
  });
});
