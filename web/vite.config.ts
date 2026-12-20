// Vite builds the web app into dist/ (D11 F1): static files Vercel serves
// next to the Go API (vercel.json). Vitest reads its settings from here too.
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

// Go's local server (go run ./server/cmd/serve) answers these on the laptop.
const goServer = "http://127.0.0.1:8080";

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
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: { "/api": goServer, "/golden": goServer, "/dev/views": goServer },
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
