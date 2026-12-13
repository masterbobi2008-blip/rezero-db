# web/: TypeScript and React code rules

The web app (D5, D11): everything Bobi sees. It talks only to the API. The root `CLAUDE.md` and `docs/GEN2-DECISIONS.md` still apply, above all the spoiler rules. The introduction for Bobi: `docs/typescript-react-intro.md`.

## Layout
- **Vite + React, a single-page app** (D11 F1), built by `npm run build` into `dist/`, which Vercel serves next to the Go API (`vercel.json`: Go's routes first, then every other address gets `index.html`, except `/assets/`). `vite.config.ts` also holds Vitest's settings and the laptop's proxy to `go run ./server/cmd/serve`.
- `src/main.tsx`: the entry: the query client, the router, the crash listeners. `src/router.tsx`: the router and the query client's settings.
- `src/routes/`: **file-based routes** (TanStack Router, D11 F2). One file per page (`index.tsx` is `/`, `dev.crash.tsx` is `/dev/crash`, `__root.tsx` is the frame). Keep route files thin: the page itself lives in `src/pages/`. `src/routeTree.gen.ts` is **generated** by the router plugin on every build or `npm run dev`: never edit it; it's committed, and CI fails when it's stale.
- `src/api/`: `schema.gen.ts` is **generated from the contract** (`npm run gen:api`, openapi-typescript): never edit it; CI fails when it's stale. `client.ts` is the one client (openapi-fetch) and `ApiProblem`; `queries.ts` the query definitions; `cache.ts` drops views made for an earlier reading position.
- `src/format/`: **the one formatting module** (D7 R2, 03 "Words and numbers").
- `src/crash/`: error IDs, crash reports, the crash panel and its boundaries.
- **The design concepts** (phases 14 to 16) are throwaway clickable Homes: after phase 16 the pick is kept and the rest deleted. `__root.tsx` lets `/concept/…` use the full width. Progress (a bar, an orbit) is scaled by CSS from the two numbers the API sends, never by React.
  - `src/pages/concepts/`: what they share. `sample.ts` holds the made-up data in `HomeView`'s shape (five samples) and `step.ts` the entrance-delay helper.
  - `src/pages/concept1/` (phase 14): concept 1, "the atlas", with its own styles (`atlas.css`) and routes `concept.1*.tsx`.
  - `src/pages/concept2/` (phase 15): concept 2, "the observatory", with its own styles (`observatory.css`), routes `concept.2*.tsx`, the sky's fixed geometry (`sky.ts`) and its one font file (`fonts/`, Space Grotesk, OFL).
  - `src/pages/concept3/` (phases 16 and 16.1): concept 3, "spirit lights through the year", with its styles (`spirit.css`), routes `concept.3*.tsx` (Home, the stand-in volume page and the stand-in journey page), the twelve scenes (`scenes/`, one lazy module each, drawn with the tools in `scenes/kit.tsx`; `scenes.ts` lists them), the season's falling particles (`Motes.tsx`, inside the scene only) and its four font files (`fonts/`, Alegreya, Alegreya Sans and Bodoni Moda, OFL). The scene is chosen by `?scene=`, with no clock yet; it also sets the deck's colours (`data-scene` on `.spirit`, twelve sets of ground, raised and border in `spirit.css`). Its progress bar is scaled by CSS from `--done` and `--total`; sections come in on scroll with CSS animation timelines, where supported.
  - Concepts 2 and 3 are the users of the **Motion** module (`motion/react`, through `LazyMotion` and `m.*`): concept 2's springy stars and orbit moon, concept 3's springy spines and weekday spirits. If neither is picked, remove the module with them.
- `src/pages/`: the pages (`WhatsNew.tsx`, phase 13: the release notes the API sends, each phase a native `<details>`; `LoadFailed.tsx`: what a page shows when its data didn't load, shared with Home). `src/styles.css`: Tailwind and the colour variables.

## Rules
- **No maths in React** (D5 S4, D7 R2). The API sends every number worked out and every decimal with its `shown` text; React shows it. **Never round:** ESLint refuses `Math.round`, `floor`, `ceil`, `trunc`, `toFixed`, `toPrecision`. A count of things the API sent (a list's length) is fine; a rule of `03` is never worked out here.
- **Every number and date on screen goes through `src/format/format.ts`.** Dates are the contract's plain dates (`"2026-11-28"`) shown with our own month names ("Sep", never the browser's "Sept"); times are shown in Sofia's time whatever the device's zone (D15). "Today" comes from the API, never from the device's clock (until the outbox phase, which uses Temporal for Sofia's date, D15). File sizes wait for the media phase: the API will send them ready to show.
- **No content in the bundle** (D8): no names, titles, colours or lists of anything from the story. Gated vocabularies (camps, places) arrive as data. CI searches the build for canaries and runs the spoiler guard over it (`scan --dir web/dist`).
- **Test data uses made-up values only**, never a name from the story.
- **Every API call goes through `src/api/client.ts`**, typed from the contract. A contract change: `cd web; npm run gen:api`, then fix what the type check reports. Never write a type by hand that the contract already gives (`Schemas["HomeView"]`).
- **Views are keyed under `"views"`** in TanStack Query (`queryKey: ["views", …]`), so `cache.ts` can drop them when the reading position moves (D8). Nothing is stored between visits (no persisted cache); pages refetch when the tab comes back (A5).
- **A 404 from a view is "not there"**, never a crash. An `ApiProblem` with an `errorId` is already in the log: show that ID, don't report it again.
- **Sign-in** (phase 12): every route but sign-in needs a session cookie the browser sends by itself; React never sees or stores it. A locked route's `beforeLoad` is `requireSignIn` (`auth/guard.ts`). **A 401 from a locked route** is handled in one place (`onSignedOut` in `api/client.ts`, wired in `main.tsx`): the cache is emptied and the page goes to `/sign-in`; `GET /session`, `POST /session` and crash reports answer their own 401 and never trigger it. `next` after sign-in goes through `safeNext` (the app's own paths only). Never store a passphrase or token anywhere; the sign-in form keeps a visible name field and `autocomplete` values so password managers work, and never blocks paste. A crash while signed out is held in sessionStorage (codes only) and sent after sign-in.
- **Crashes** (phase 11): every route's error boundary is `RouteCrash`; uncaught errors and unhandled promises go through `crash/global.ts`. The browser makes the error ID (`crash/errorId.ts`, same alphabet as Go). A report holds **codes only**: the ID, the kind, the built-in error type, the route's pattern (`/stories/$id`, never the address) and the build's commit; **never the error's message or stack, the address, or anything from the page** (D8: logs record IDs, never names or titles).
- **Accessibility:** WCAG 2.2 AA, 44 px touch targets (`min-h-11`), visible focus, a heading per page, `lang="en"`. Menus, dialogs, tabs and pickers come from **React Aria Components** (chosen in phase 11, pick 7a; installed with the first component in phase 18), never hand-rolled.
- **No third-party requests** (SEC-8): fonts and images are served with the app. The page's CSP (`vercel.json`) allows only the app's own files: no inline scripts or `<style>` elements (React's `style` property is fine).
- **Strict TypeScript** (`tsconfig.json`), plus `noUncheckedIndexedAccess`: an array's item may be missing, so handle it.

## Modules (phase 11, pick 3a)
- Exact versions only (`save-exact`), and a new release is installed only once it's **7 days old** (`.npmrc`'s `min-release-age`); no install scripts run (`ignore-scripts`); nothing comes from git. Dependabot waits 7 days too.
- **Ask Bobi before adding a module.** Only well-known, free, open-source ones. `npm audit` runs in CI.
- **TypeScript stays below 6.1** until typescript-eslint supports more (pick 1a); Dependabot holds it back. openapi-typescript asks for TypeScript 5; `package.json`'s `overrides` lets it run on ours (CI's stale-code check would catch a difference).

## Commands (PowerShell, from `web/`)
| What | Command |
| --- | --- |
| Install (exactly the lockfile) | `npm ci` |
| Run the app on the laptop (with `go run ./server/cmd/serve` in another window) | `npm run dev` → http://127.0.0.1:5173 |
| Every test | `npm test` |
| Types / lint / format check | `npm run check` / `npm run lint` / `npm run format:check` |
| Format every file | `npm run format` |
| Regenerate the client after a contract change | `npm run gen:api` |
| Build as Vercel does | `npm run build` |
