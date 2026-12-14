// Vite builds the web app into dist/ (D11 F1): static files Vercel serves
// next to the Go API (vercel.json). Vitest reads its settings from here too.
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// The commit the app is built from, for crash reports (phase 11): Vercel's
// build has VERCEL_GIT_COMMIT_SHA, CI's GITHUB_SHA; the laptop says "local".
// The contract allows 7 hex characters or "local", nothing else.
const sha = (process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? "").slice(0, 7);
const webCommit = /^[0-9a-f]{7}$/.test(sha) ? sha : "local";

// Go's local server (go run ./server/cmd/serve) answers these on the laptop.
const goServer = "http://127.0.0.1:8080";

export default defineConfig({
  plugins: [
    // File-based routes in src/routes/, each page loaded only when opened.
    // It writes src/routeTree.gen.ts (committed; CI checks it's current).
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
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
    // The service worker is a second entry (phase 20): built to /sw.js, with no hash in
    // its name (the browser asks for that address) and no imports (src/sw/sw.test.ts).
    rolldownOptions: {
      input: { main: "index.html", sw: "src/sw/sw.ts" },
      output: {
        entryFileNames: (chunk) => (chunk.name === "sw" ? "sw.js" : "assets/[name]-[hash].js"),
      },
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    restoreMocks: true,
  },
});
