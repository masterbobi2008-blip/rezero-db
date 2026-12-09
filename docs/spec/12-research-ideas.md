# Re:Zero DB — Research ideas for generation 2

Saved 7 Dec 2026. Ideas for future runs of Claude's Research feature. Nothing here is decided; each topic becomes a full research prompt (kept in the repo under `docs/research/`) once Bobi picks it.

Rules every prompt must carry: everything free (no paid services), no spoilers past Bobi's reading position (see STATUS.md), and no copying official artwork.

## Software architecture

1. **Modern polyglot web rebuild.** A TypeScript frontend (React, Svelte or Vue with Vite) with a separate API backend in another language (Java/Kotlin with Spring, Go, Python with FastAPI, or C#), PostgreSQL, Docker. Compare the combinations for career value, how hard they are to learn, and running them for free.
2. **Other C# ways.** Blazor WebAssembly frontend + ASP.NET Core API, Blazor Auto render mode, .NET Aspire, or a C# API with a TypeScript frontend.
3. **Native apps.** Kotlin + Jetpack Compose (Android) and Compose Multiplatform (desktop), compared with .NET MAUI, Avalonia and Flutter. Focus: APK sideloading, desktop builds, code shared between the two.
4. **Sync between desktop, Android and web.** Local-first design, CRDTs, SQLite sync, or Google Drive as a free sync store; what happens when the same day is logged on both devices.

## Features: the reading journey

5. **Habit design and forecasting.** Streaks and rest days without guilt; finish-date forecasts shown as a likely range instead of one date.
6. **"Journey Wrapped" recaps.** How Spotify Wrapped, StoryGraph and Goodreads Year in Review present a year. Day 365 of the journey is 30 Jun 2027, so a first-anniversary recap would have a natural date.

## Features: Re:Zero

7. **Spoiler-gated companion info.** How Kindle X-Ray, fan wikis and reading apps reveal character and place details only up to where you've read; extends the "First seen" rule into a full system.
8. **Publication tracker.** Japanese and English release schedules, EX volumes and short-story collections, so the Queue knows when new books arrive. Release data only, no plot.
9. **Character and location pages that each feel one-of-a-kind.** Not one shared template: each character and place gets its own identity. Look at game codex and character screens (Hades, Persona 5, Genshin Impact, Honkai: Star Rail), editorial "art direction" (NYT, Bloomberg features) and official anime and visual novel character sites. Likely build approach: a theme kit per entity (palette, crest or monogram, typeface accent, signature quote, layout variant) feeding a few base layouts. Catches: a design can spoil just as text can (a colour or symbol tied to an ability not yet met), so the theme should unlock in stages by volume; original visual identity only, no official art.

## Claude's suggested starting picks
3 + 4 (architecture, since they fit the desktop + Android idea) and 5 + 7 (features). Not yet chosen by Bobi.

## Polyglot discussion (7 Dec 2026)
- Bobi: the polyglot idea is for Re:Zero DB generation 2. The reason is to build something at a scale he hasn't done before.
- Bobi reviews by manual QA on the live app, not by reading code, so the "can't review JavaScript" reason behind the generation 1 rule doesn't carry over.
- Not decided: which languages, and how the safety net replaces code review (automated tests per service, contract tests between services, CI).

## Open questions
- Topic 9: every character and location unique, or only the main cast and major places, with minor ones on a simpler shared design?
- Polyglot: which languages Bobi most wants to learn.
