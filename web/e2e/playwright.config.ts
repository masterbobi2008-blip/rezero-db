// The browser tests (phase 30, D12 S2, TEST-2, TEST-3, A11Y-5). They open the BUILT app
// (`npm run build`, then `vite preview` on 127.0.0.1:4173, with the site's real security headers)
// against the Go API on 127.0.0.1:8080 and the made-up data, signed in with the throwaway account
// `serve -ci-session -ci-passphrase` makes. CI's "Browser" job does all of it; on the laptop there is
// no database, so `npm run e2e` stops with a plain message (docs/runbook.md, "The browser tests").
import { defineConfig, devices } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { authFile } from "./support/paths.ts";

const ci = (process.env.CI ?? "") !== "";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** The phone: Chrome on Android at the Galaxy's usual width (D4), with touch and mobile layout. */
const phone = {
  ...devices["Pixel 7"],
  viewport: { width: 360, height: 780 },
  deviceScaleFactor: 3,
};

/** Every flow that signs in uses the saved cookie and the device's reduced-motion setting (the app counts it as Off). */
const signedIn = {
  storageState: authFile,
  reducedMotion: "reduce" as const,
  colorScheme: "dark" as const,
};

export default defineConfig({
  testDir: ".",
  testMatch: /.*\.(spec|setup)\.ts/,
  globalSetup: "./global-setup.ts",
  // One browser at a time: every test shares one database and the position must not move (e2e/CLAUDE rules in web/CLAUDE.md).
  workers: 1,
  fullyParallel: false,
  forbidOnly: ci,
  // One retry in CI; a test that passes only on the retry is reported as flaky (ci.yml writes it to the summary).
  retries: ci ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 7_000 },
  reporter: ci
    ? [
        ["list"],
        ["html", { open: "never", outputFolder: here("../playwright-report") }],
        ["json", { outputFile: here("../test-results/results.json") }],
        ["github"],
      ]
    : [["list"], ["html", { open: "never", outputFolder: here("../playwright-report") }]],
  outputDir: here("../test-results/files"),
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    video: "retain-on-failure",
    screenshot: "only-on-failure",
    serviceWorkers: "allow",
  },
  webServer: {
    // The built app (CI runs `npm run build` first). Reuses one already running, so a replay is quick.
    command: "npm run preview",
    cwd: here(".."),
    url: "http://127.0.0.1:4173/",
    reuseExistingServer: !ci,
    timeout: 60_000,
  },
  projects: [
    // The one real sign-in, through the form. It records nothing: it types a passphrase.
    {
      name: "setup",
      testMatch: /.*\.setup\.ts/,
      use: { ...devices["Desktop Chrome"], trace: "off", video: "off", screenshot: "off" },
    },
    // The flows, at laptop size and at phone size.
    {
      name: "laptop",
      dependencies: ["setup"],
      testMatch: /(flows|sweep)[\\/].*\.spec\.ts|checks\.spec\.ts/,
      testIgnore: /speed\.spec\.ts|reflow\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, ...signedIn },
    },
    {
      name: "phone",
      dependencies: ["setup"],
      testMatch: /(flows|sweep)[\\/].*\.spec\.ts/,
      testIgnore: /reflow\.spec\.ts/,
      use: { ...phone, ...signedIn },
    },
    // WCAG 1.4.10 (A11Y-5): 320 CSS pixels wide, and a laptop window at 200 % zoom (1280 x 800 / 2).
    {
      name: "reflow-320",
      dependencies: ["setup"],
      testMatch: /sweep[\\/]reflow\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 320, height: 640 }, ...signedIn },
    },
    {
      name: "zoom-200",
      dependencies: ["setup"],
      testMatch: /sweep[\\/]reflow\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 640, height: 400 },
        deviceScaleFactor: 2,
        ...signedIn,
      },
    },
  ],
});
