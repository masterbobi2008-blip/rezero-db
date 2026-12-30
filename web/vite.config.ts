// Vite builds the web app into dist/ (D11 F1): static files Vercel serves
// next to the Go API (vercel.json). Vitest reads its settings from here too.
import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { build, type Plugin } from "vite";
import { defineConfig } from "vitest/config";

// The commit the app is built from, for crash reports (phase 11): Vercel's
// build has VERCEL_GIT_COMMIT_SHA, CI's GITHUB_SHA; the laptop says "local".
// The contract allows 7 hex characters or "local", nothing else.
const sha = (process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? "").slice(0, 7);
const webCommit = /^[0-9a-f]{7}$/.test(sha) ? sha : "local";

// The version and what the app is built with, for Settings (phase 68): read from the projects' own
// files, so they are always the build's.
const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
const pack = JSON.parse(read("./package.json")) as {
  version: string;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};
const version = pack.version.replace(/\.0$/, "");
const short = (text: string | undefined) => /\d+(?:\.\d+)?/.exec(text ?? "")?.[0] ?? "";
const builtWith = [
  `React ${short(pack.dependencies.react)}`,
  `TypeScript ${short(pack.devDependencies.typescript)}`,
  `Go ${short(/^go (.+)$/m.exec(read("../server/go.mod"))?.[1])}`,
  `Python ${short(/^requires-python = "(.+)"$/m.exec(read("../media/pyproject.toml"))?.[1])}`,
].join(", ");

// The service worker (phase 20, 26) is built on its own, right after the app: one plain script
// at /sw.js with no hash in its name (the browser asks for that address) and nothing left to
// import (src/sw/sw.test.ts and CI check). It is told this build's own files in /assets/, so it
// can keep them all at install and the app opens offline right after a deploy (D15 N1).
function serviceWorker(): Plugin {
  let files: string[] = [];
  return {
    name: "rezero-service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      files = Object.keys(bundle)
        .filter((name) => name.startsWith("assets/"))
        .sort()
        .map((name) => `/${name}`);
    },
    async closeBundle() {
      await build({
        configFile: false,
        publicDir: false,
        logLevel: "warn",
        define: {
          __WEB_COMMIT__: JSON.stringify(webCommit),
          __PRECACHE__: JSON.stringify(files),
        },
        build: {
          emptyOutDir: false, // the app is already in dist/
          sourcemap: false,
          lib: {
            entry: "src/sw/sw.ts",
            formats: ["iife"],
            name: "rezeroWorker",
            fileName: () => "sw.js",
          },
        },
      });
    },
  };
}

// Go's local server (go run ./server/cmd/serve) answers these on the laptop, and the media
// service (python -m rezero_media, phase 38) the covers and files. The media line comes first.
const goServer = "http://127.0.0.1:8080";
const mediaServer = "http://127.0.0.1:8081";
// The jobs service (python -m rezero_jobs serve, phase 73): the page asks it only for the export.
const jobsServer = "http://127.0.0.1:8082";

// The security headers vercel.json gives the site's static files (the policy above all). The
// browser tests (phase 30) open the built app with `vite preview`, which sends none of
// vercel.json's headers by itself; giving it the same ones makes the real browser enforce the
// real policy, so a script, style or request it forbids fails a test and not only the live site.
function staticHeaders(): Record<string, string> {
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  // The rule for every address but Go's own (api/, golden, dev/views): the first one.
  const rule = config.headers.find((entry) =>
    entry.headers.some((h) => h.key === "Content-Security-Policy"),
  );
  if (rule === undefined) throw new Error("vercel.json has no Content-Security-Policy rule");
  return Object.fromEntries(rule.headers.map((h) => [h.key, h.value]));
}

export default defineConfig({
  plugins: [
    // File-based routes in src/routes/, each page loaded only when opened.
    // It writes src/routeTree.gen.ts (committed; CI checks it's current).
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    serviceWorker(),
  ],
  define: {
    __WEB_COMMIT__: JSON.stringify(webCommit),
    __APP_VERSION__: JSON.stringify(version),
    __BUILT_WITH__: JSON.stringify(`${builtWith} and Postgres`),
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "/api/v1/media": mediaServer,
      "/api/v1/jobs": jobsServer,
      "/api": goServer,
      "/golden": goServer,
      "/dev/views": goServer,
    },
  },
  // `npm run preview` serves the build (dist/) on its own port, for the browser tests (phase 30,
  // web/playwright.config.ts). It sends Go's routes to the same local server as `npm run dev`
  // (server.proxy is its default) and the site's own security headers. No CORS headers: Vercel
  // sends none, and Vite's would add `Vary: Origin`, which makes the service worker's kept copy
  // of a script miss when the browser asks for it as a module (so the app would not open offline).
  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
    cors: false,
    headers: staticHeaders(),
  },
  build: {
    // No source maps are published: the source is on GitHub anyway, and the
    // built files are what the canary scan checks (D8).
    sourcemap: false,
    // The list of what each page needs (dist/.vite/manifest.json): the speed budget (phase 29,
    // PERF-5, scripts/speed-budget.ts) reads it to find what Home loads before it is usable.
    manifest: true,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["src/test-setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    restoreMocks: true,
  },
});
