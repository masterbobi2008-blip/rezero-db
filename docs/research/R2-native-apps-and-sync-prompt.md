# Research prompt R2: native apps and sync

Paste everything below the line into a new chat with the Research feature turned on. Keep the finished report in the repo under `docs/research/`.

---

I'm planning a personal app and need a current (December 2026), well-sourced comparison to choose how to add native apps and offline sync **later**. Please research and write a report.

## The app
- A single-user personal web app: a reading journal and a database of ratings for side stories of a light-novel series. One user (me), one admin account, no other users ever.
- Small data: about 3,000 rows across about 20 tables, growing slowly; plus about 50 cover images and some PDFs (mostly under 1 MB, at most about 16 MB).
- The most common action on the phone: logging a reading session (date, which book, page from, page to). Less often: editing an entry, rating a story (four decimal values), reordering a reading queue.
- Many numbers shown are computed from the data (scores with exact decimal rounding, streaks, day counts, forecasts). These rules live in one place on the server and are checked by test files with expected values.

## The stack already chosen
- **Web app:** React + TypeScript, installable as a PWA.
- **API:** Go, REST with an OpenAPI contract, running as **Vercel serverless functions** (Hobby plan). No long-running server processes and no always-on worker.
- **Media service and scheduled jobs:** Python, also on Vercel.
- **Database:** PostgreSQL on **Neon** (Free plan; compute sleeps after 5 idle minutes).
- **Files:** Vercel Blob.
- **Devices:** a Windows laptop and an Android phone (Samsung Galaxy S26). Maybe a desktop app on the laptop later.
- **Rule: everything must be free.** Flag anything that costs money or needs a payment card, including "free" tiers that require a card, app store fees and code-signing certificates.

## Part A: native apps (Android first, maybe Windows desktop)
1. Compare, as they stand in late 2026:
   - an installed PWA (what it still can't do on Android and Windows: storage limits, background sync, file access, notifications);
   - wrapping the existing React app: Capacitor, Tauri 2 (desktop and mobile), Electron;
   - React Native / Expo (and React Native for Windows);
   - Kotlin with Jetpack Compose, and Compose Multiplatform (Android + desktop);
   - Flutter.
   C# options (.NET MAUI, Avalonia) are out of scope.
2. For each: how much code is shared with the existing React/TypeScript web app; which new language it needs; local storage options (SQLite and others); how it calls a Go REST API (can the client be generated from the OpenAPI contract?); maturity and momentum in 2025–2026; app size; how hard it is for a beginner.
3. Free distribution: sideloading an Android APK without the Play Store (signing, updates); a Windows app without a paid code-signing certificate (what SmartScreen does with unsigned apps); auto-update options that cost nothing.

## Part B: offline use and sync
4. Compare these approaches for this setup (serverless Go API, Neon Postgres, no always-on server of my own):
   - online-only with an offline **outbox**: writes made offline are queued on the device and sent when back online;
   - **local-first with a sync engine** (for example PowerSync, ElectricSQL, Zero / Replicache, RxDB, or newer ones). For each: does it work with Neon and serverless functions, does it need its own always-on service, and is that free (and without a card)?
   - **CRDT libraries** (Automerge, Yjs): useful here or overkill?
   - **custom sync through the API**: change logs, updated-at timestamps, version numbers, tombstones for deletes.
5. **Conflicts:** the same day logged on two devices while both were offline; the same entry edited on two devices; a delete on one device and an edit on the other. How each approach detects and resolves them, and what the user should see.
6. **Filtered sync:** the server hides some rows and fields from the user until a condition is met (the user's reading progress reaches a point). The preferred design sends a device only what may be shown. Which sync engines support per-user filtered subsets ("sync rules", "shapes", "buckets" or similar)? When an action taken offline changes the condition (logging the last page of a book), how do newly allowed rows arrive later? If a device must hold hidden rows, how do apps keep them out of every screen?
7. **Computed numbers offline:** the rules live in Go on the server. Options for showing correct numbers offline: show the last numbers the server sent; reuse the Go code on the device (gomobile, Go compiled to WebAssembly, TinyGo); or reimplement the rules in the app's language and check them against the same expected-value test files. How feasible is each in 2026?
8. **Exact decimals on the device:** SQLite has no exact decimal type. Best practice (integers in hundredths, text, or a library)? Rounding must be half away from zero.
9. **Dates:** "today" must always be the date in Europe/Sofia, whatever time zone the device or server is in. Pitfalls for offline logging?

## What I want back
- A comparison table for Part A and one for Part B.
- A recommended path in stages: what to do now with the web app (for example, a small offline outbox in the PWA), and what to do later for an Android app and a desktop app.
- Every cost or card requirement clearly flagged.
- Sources with dates; prefer official documentation; say what changed in 2025–2026 and where sources disagree or are uncertain.

Rules: this is technical research only. Don't include any story content, character names or plot from any book series, and no copyrighted artwork.
