# Log reading: design brief (for Claude in the desktop app)

Written by Claude Code on 17 Dec 2026, for Claude in the desktop app, working with Bobi. Bobi's answers are in `log-reading-picks.md`.

## Who and what
Bobi is rebuilding his personal reading app for the Re:Zero light novels ("Re:Zero DB", generation 2: React with TypeScript, Go and Postgres, installable on his phone). It records reading sessions for the main volumes and the side stories. **This chat designs one page: Log reading**, where he records a session. The design can be three versions that he picks from, or a direct pick made with you. Claude Code builds the picked design in the real app afterwards, so the result has to be precise: layouts for the phone and the laptop, components, words, states and motion.

## The spoiler rule (most important)
Bobi has finished **Volume 6** and not started Volume 7. You know the whole series; he doesn't. **Never write a name, event, place, ability, relationship or summary from a later volume**: not in chat, mockups, sample data or file names. Use **made-up titles and names only**, with no volume above 6. Don't copy official artwork, and don't use a colour or symbol tied to something he hasn't met yet. If unsure, leave it out and ask.

## How to work with Bobi
- He often dictates by voice: work out garbled words, or ask.
- Discuss first: for each open question give 2 or 3 options with a recommendation, and wait for his choice. Short discussions once a plan is set.
- He judges by using things: build **clickable artifacts** (HTML, or React, with the made-up data below), sized for his **Samsung S26 (412 px wide)** and a **laptop (about 1280 to 1440 px)**.
- English UI, a decimal point (5.08), dates as "28 Nov 2026".

## What the page must do (fixed: from the spec and the roadmap)
1. **Open on the item logged most recently** (or the one in the address: `?story=…` or `?volume=…`), with **"pages from" already set to the next page**.
2. Show the item's **ribbon** (progress): "10 / 197 pages · next page 11 · last page 197", and, when the item has a chapter map, the **current chapter** and the pages to its end ("Chapter 3 of 6, 12 pages to its end").
3. Fields: **what you read** (the item), **date** (today by default, never before day 1 or after today), **pages from** and **pages to**.
4. **Quick buttons +5, +10, +20, To the end**: they set "pages to"; never past the last page; "To the end" is off when the last page is unknown.
5. A **live line** that updates as you type: **"N pages read · pages a–b · X / Y after this"**, plus the chapters the session covers and finishes ("Chapter 2, Chapter 3 · finishes Chapter 2"). The server works these out; the page only shows them.
6. **More options**, folded by default: **re-read** (a re-read never changes progress or status), **estimated** (the pages are a guess), **notes**.
7. **The item list order:** being read first; then unfinished volumes and stories; then finished ones; then **"Something else"** (a typed title with its own page count; it never moves anyone's progress).
8. **After Save:** the **status automation** (a side story that was Upcoming, Bypassed or Dropped becomes **Reading**, and the page says so); if the session reached the last page, the question **"Set Completed?"** (the app asks, it never sets it itself); a short confirmation ("Session logged"); then **back to the page it came from** (`?from=`, only the app's own pages; Home otherwise). Cancel goes back too, saving nothing.
9. **Duplicate and overlap warning:** if a session for the same item on the same day already covers some of these pages, or the session looks like one already logged, warn before saving, in plain words, with a choice (for example save anyway, change the pages, or cancel).
10. **Problems in plain words**, next to the field: "Pages to" before "pages from", past the last page, a missing item, a date out of range. Save waits until they're fixed. Never colour alone: an icon and words.
11. Later (phase 26, design for it now): the page will also work **offline**. A session saved offline waits on the device and shows a small "pending" mark until it's sent. Leave room for that mark and an offline banner.

## Where the page lives (the app around it)
- **Laptop / browser tab:** a sticky top bar (Home, Reading, Side content, Explore, then a Settings gear). The page sits below it in a content column (max about 1264 px).
- **Phone in a browser tab:** a menu button opens the sections.
- **Installed app on the phone:** a bottom bar (Home, Reading, **Log** raised in the middle, Side content, Explore), plus the gesture bar and the camera cut-out to keep clear of.
- The round floating **Log** button (bottom right) leads here and is **hidden on this page**. Home also has a cyan **"Log reading"** pill that leads here.
- Page changes slide and settle (Full motion), fade (Reduced) or just switch (Off).

## The design language (concept 3, "spirit lights through the year"), already built
- **Mood:** a painted nature scene for each season and time of day (12 scenes) over a dark, calm "spirit lights" deck. The whole app takes the current scene's palette. Default scene: **summer evening**.
- **Scene palettes (dark; ground / raised / line):** summer evening `#1C1B3A / #25244A / #4A477E`; winter night `#0B1228 / #121B36 / #2E3F6E`; autumn morning `#2B2018 / #382A20 / #6A4C34`; spring day `#0F2C2A / #153A37 / #2F6A63`. Design on summer evening, and check one warm and one cool scene too. Each also has a light partner (Light theme); design dark first.
- **Text (shared):** text `#EEF2F7`, secondary `#C9D3DE`, muted `#97A6B5`. Text only sits on ground or raised. "Line" (about 2:1) is decoration only. Control outlines use edge `#8A98AD` (3:1).
- **Action:** electric cyan `#2EF2FF`. **The primary button** is a deep fill `#0F3440` with a 1.5 px cyan edge, text `#C8F7FF`, and a soft cyan glow (`rgb(46 242 255 / 0.3)`). **Only the Log pill on Home is filled cyan** (dark text `#06202A`). Rule: **"filled shapes are scores"**, so no other control is filled with a bright colour; a chosen chip is an outline with a tick.
- **Other:** focus ring ember `#F0C86A`; "reading now" ember `#F0C86A`; danger `#F27D86` (words and an icon, never colour alone).
- **The seven spirit colours** (Home's progress bar from start to end): `#4F7CFF #BFDDF7 #9AA8FF #B9A0F0 #7CC8FF #4FE0E8 #2EF2FF`. Bobi's picked hex values are never changed; add an outline instead where contrast is short.
- **Home's progress bar:** 16 px, fully rounded, max 560 px on the laptop; the fill is a gradient through the seven spirit colours; liveliness grows with progress (saturation, a glow at the tip, sparkles near the end).
- **Fonts (self-hosted, SIL OFL):** **Alegreya** (headings and titles, 400 and 500), **Alegreya Sans** (everything else, 400 for text and 500 for labels), **Bodoni Moda 500 only for one big number**. No bold (the files have none).
- **Sizes, phone / laptop:** title 26/34 px; section 20/24; lead 16/20; body 16/17; label 13/14; the big number 96/144.
- **Components that exist** (React Aria underneath): buttons (primary, secondary, quiet, destructive; 12 px corners, at least 44 px tall), icon buttons, toggle buttons, filter chips, text fields, search field, select, checkbox, switch, radio group, ribbon (progress line), list rows, panels, empty, error and loading states, a snackbar, tooltips, Lucide icons. **No number spinner field.** Pills only for chips and the Log button.
- **Motion:** only transform and opacity animate. Three levels: Full (slide, settle, a spring), Reduced (fades only), Off (none). The device's reduce-motion setting means Off. Easing: glide `cubic-bezier(0.2, 0.8, 0.2, 1)`, spring `cubic-bezier(0.2, 0.9, 0.3, 1.15)`; press 160 ms, hover 200, enter 650.
- **Words (voice and tone):** plain, warm, short, never cute. Buttons are a verb plus an object ("Log reading", "Save session"), never "Submit" or "OK". Sentence case. A success is short and past tense ("Session logged"). Ask only before what can't be undone. Errors say what happened and what to do.
- **Access:** WCAG 2.2 AA; 4.5:1 for text; 3:1 for control edges; 44 px touch targets; visible focus; one heading per page; works at 320 px and at 200 % zoom.
- **Hard rules for the build:** no third-party fonts or images; no maths in the page (numbers come ready from the server, so a design that needs the page to calculate something should say so, and the server will send it); no official artwork.

## Gen 1's page (for reference, attached as a photo)
A page, not a dialog: a misty-lake photo across the top, "Log reading" with "Day 160 · Monday, 7 Dec 2026", one dark panel with the item drop-down, a thin ribbon, "10 / 197 pages · next page 11 · last page 197", date, pages from and to, the four quick buttons, a hint line ("Fill in the pages, or press +5, +10, +20 or To the end."), More options, Save and Cancel. It worked. Bobi wants the new one to fit concept 3 and to feel good on the phone.

## Made-up sample data (use these; add more only if invented)
Today is **day 170, Thursday, 17 Dec 2026** (the journey started 1 Jul 2026).
- **Volume 5** (being read): first text page 11, last page 258, 248 text pages; read up to page 120 (110 / 248 · next page 121). Chapter map: Prologue, Chapter 1 to Chapter 6, Epilogue; the current one is "Chapter 3" (pages 98–141, 21 pages to its end).
- **"The Lantern Keeper's Wager"** (side story, Upcoming, never logged): pages 1–64, no chapter map. Its first session sets it to Reading.
- **"Ashes on the Northern Road"** (side story, Reading): 142 / 156 pages, next page 143, last page 156. "To the end" reaches the last page, so "Set Completed?" appears.
- **"A Quiet Week at the Mill"** (side story, Completed): for a **re-read** (pages 1–30 again; progress and status unchanged).
- **"The Glass Orchard"** (side story, Reading): last page unknown, so "To the end" is off and the line says "pages 1–18" without "/ Y".
- **Volumes 1 to 4**: finished. **Volume 6**: not started.
- **Overlap case:** today a session on Volume 5 already logged pages 110–120; typing 115–130 overlaps 6 pages.
- **Something else:** a typed title, "Short essay collection", 40 pages.

## Open questions for Bobi (ask them; options plus a recommendation each)
1. **Three versions or one?** Build three clearly different clickable versions to compare, or settle one direction together straight away? (Recommendation: three, as the roadmap's design phases do, then refine the pick.)
2. **Phone first, laptop first, or equal weight?** (Recommendation: phone first. Logging mostly happens on the S26, and phase 25's check is "log a session on the phone".)
3. **Which states must every version show?** First page of a book or a story's first session (with Upcoming → Reading); a re-read; the overlap or duplicate warning; the last page with "Set Completed?"; an unknown last page; "Something else"; problems on fields; pending offline. (Recommendation: all, through a state switch on each artifact.)
4. **The scene on this page:** a short band of the current scene on top (like gen 1's photo), only the scene's palette, or the full first screen like Home?
5. **How "Set Completed?" asks:** a dialog, a bottom sheet on the phone, an inline question in the confirmation, or a small celebratory moment?
6. **Picking the item:** a drop-down (gen 1), a bottom sheet with search, or the last few items as chips plus "Something else"?
7. **The pages:** two fields plus quick buttons (gen 1), one big "to" number with the quick buttons as large thumb targets, or a visual chapter path where tapping a chapter's end fills "to"?
8. **Where Save sits on the phone:** at the end of the form, or stuck to the bottom above the gesture bar?
9. **After saving:** back at once with a snackbar, or a short summary screen first (pages, chapters finished, the new ribbon)?
10. **Date:** a date field, or "Today" / "Yesterday" chips with "Other date"?

## A starting idea for three directions (Bobi can change them)
- **V1 · Calm form:** gen 1's shape redone in concept 3: a short scene band on top and one panel; a drop-down for the item; "Set Completed?" as a dialog.
- **V2 · Thumb first:** the item as a header card with "Change" (a bottom sheet); a big Bodoni "to" page; large quick buttons in the thumb zone; the live line as a sentence; Save stuck to the bottom.
- **V3 · Spirit path:** the item's chapters as a path of spirit lights; this session's stretch glows as the pages change; tapping a chapter's end fills "to"; completing an item gets a short spirit-light moment (Full motion only).

## What to bring back to Claude Code
A file in the shape of the earlier `concept-3-picks.md`, to be saved as `docs/design/log-reading-picks.md`:
- Bobi's answers to the open questions above;
- whether phase 24 builds **three versions** in the app or **the one pick** (then phase 25 wires it to real data);
- per device: the layout from top to bottom, the components used, the exact words, the sizes and colours (tokens above; any new hex value named and contrast-checked);
- every state and how it looks; the motion at Full, Reduced and Off;
- anything the page would need the server to send ready-made (for example the quick buttons' targets);
- screenshots or the artifacts' code, if useful (made-up data only).

## Attach these (from the repository)
- this brief (`docs/design/log-reading-brief.md`);
- `docs/design/concept-3-picks.md` (Home's picks: the bar, the pill, the palettes);
- `web/src/design/tokens.ts` (every colour, size and motion value);
- `docs/voice-and-tone.md`;
- `docs/gen1-screens/screen-03-log-reading.jpg` (gen 1's page);
- optionally, screenshots of today's app: Home (`/concept/3`) and `/dev/components`, taken on the preview or production.
