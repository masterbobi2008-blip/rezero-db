// The test every spec uses: Playwright's, plus a guard that runs around each test (phase 30, D12 S2).
// After the test it fails it when the page threw an uncaught error, logged a console error (a
// refused script or style, which is the site's security policy at work, included), lost a request
// to the app's own address, got a server error, showed the crash panel, or held a hidden value's
// marker in what it showed, sent, received or kept on the device. A test that expects one of these
// says so on purpose: `guard.allowOffline()`, `guard.allowConsole(/…/)`, `guard.allowCrash()`.
import { expect, test as base, type Page } from "@playwright/test";
import { findCanaries, holdsCanary } from "./spoilers.ts";

export interface Guard {
  /** The connection is cut or an answer dropped on purpose: failed requests are expected. */
  allowOffline(): void;
  /** A console error the test expects (for example the browser's line for a 401 it provokes). */
  allowConsole(pattern: RegExp): void;
  /** The crash panel is what this test is about. */
  allowCrash(): void;
  /** Look for hidden values' markers on the page now (the wording never holds the value). */
  scan(label: string): Promise<void>;
}

// KNOWN FINDING (phase 30): React Aria’s press handling adds one <style> rule (touch-action on pressable
// elements) and the site’s CSP has no style-src, so the browser blocks it and logs this line on every page
// with a button. It is that exact text only (the hash); any other inline style still fails. Bobi decides the
// fix (a style-src hash in vercel.json, or our own rule in styles.css); then this line goes.
const reactAriaStyleHash = "sha256-38RhXrc7EdReTKsOm23ZPOCUgniTUUcjky8QOOrQx6o=";

export const test = base.extend<{ guard: Guard }>({
  guard: [
    async ({ page, baseURL }, use) => {
      const origin = new URL(baseURL ?? "http://127.0.0.1:4173").origin;
      const problems = new Set<string>();
      const pending: Promise<void>[] = [];
      const allowed: RegExp[] = [];
      // One object, so the checks below see what the test sets later (a plain `let` is narrowed to false).
      const state = { offline: false, crash: false };

      page.on("pageerror", (error) => {
        // KNOWN FINDING (phase 30): when a page change starts while another view transition is still
        // running, the browser skips the first one and rejects its promise with an AbortError nobody
        // handles. Only that, by its words; any other uncaught error fails the test.
        if (error.name === "AbortError" && /transition/i.test(error.message)) return;
        problems.add(`an uncaught error in the page (${error.name})`);
      });
      page.on("console", (message) => {
        const text = message.text();
        if (holdsCanary(text)) {
          problems.add("a hidden value's marker in the console");
          return;
        }
        if (message.type() !== "error" || state.crash) return;
        if (state.offline && /Failed to load resource|net::ERR|Failed to fetch/i.test(text)) return;
        if (allowed.some((pattern) => pattern.test(text))) return;
        if (text.includes(reactAriaStyleHash)) return; // a known finding, see below
        problems.add(`a console error: ${text.slice(0, 160)}`);
      });
      page.on("requestfailed", (request) => {
        const reason = request.failure()?.errorText ?? "";
        if (!request.url().startsWith(origin) || state.offline || state.crash) return;
        if (reason.includes("ERR_ABORTED")) return; // a page change or a cancelled query
        problems.add(
          `a request to the app failed: ${request.method()} ${new URL(request.url()).pathname} (${reason})`,
        );
      });
      page.on("request", (request) => {
        if (holdsCanary(request.postData())) {
          problems.add("a hidden value's marker in a request the page sent");
        }
      });
      page.on("response", (response) => {
        const path = new URL(response.url()).pathname;
        if (!path.startsWith("/api/")) return;
        if (response.status() >= 500) {
          problems.add(
            `the API answered ${String(response.status())}: ${response.request().method()} ${path}`,
          );
        }
        pending.push(
          response
            .text()
            .then((body) => {
              if (holdsCanary(body)) {
                problems.add(
                  `a hidden value's marker in an answer: ${response.request().method()} ${path}`,
                );
              }
            })
            .catch(() => undefined), // the page moved on before the body was read
        );
      });

      const guard: Guard = {
        allowOffline() {
          state.offline = true;
        },
        allowConsole(pattern) {
          allowed.push(pattern);
        },
        allowCrash() {
          state.crash = true;
        },
        async scan(label) {
          const where = await findCanaries(page);
          expect.soft(where, `A hidden value's marker was found on ${label}`).toEqual([]);
        },
      };

      await use(guard);

      await Promise.allSettled(pending);
      if (!page.isClosed()) {
        if (!state.crash) {
          const panel = page.getByRole("heading", { name: "Something went wrong on this page." });
          if ((await panel.count().catch(() => 0)) > 0) problems.add("the crash panel is showing");
        }
        const where = await findCanaries(page).catch(() => [] as string[]);
        if (where.length > 0) problems.add(`a hidden value's marker in ${where.join(", ")}`);
      }
      expect
        .soft(
          [...problems],
          "Nothing may go wrong in the page, and no hidden value may show or be kept",
        )
        .toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** The phone's layout: the page is 700 CSS pixels wide or less (the app's own line, shell/AppShell.tsx). */
export function isPhoneLayout(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1280) <= 700;
}
