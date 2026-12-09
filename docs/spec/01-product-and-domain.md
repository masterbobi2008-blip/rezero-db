# 1. Product and domain

## Who and what
Re:Zero DB is a single-user app for Bobi. It tracks his reading of the *Re:Zero* light novels, one page at a time since **1 Jul 2026 (journey day 1)**, and his ratings of the side stories (short stories, EX volumes, IF routes, prequels and other extras published around the main volumes).

It replaced a Google Sheet. Gen 1 imported the sheet, proved it computed the same numbers, then became the master (2 Dec 2026). The sheet is now a live mirror where Bobi experiments; ratings he writes there come back to the app only through a reviewed Pull.

The app answers:
- Where am I? (journey day, current volume or story, chapter, pages left, the shelf of finished volumes)
- How am I reading? (daily log, streaks, best day, pace, weekly pages, the timeline of arcs)
- What next? (the Reading Queue with projected finish dates)
- Which side stories are worth it? (ratings with a rubric, rankings, scores by camp, character, location)
- How is each number worked out? (an explanation page with worked examples from today's data)

It must never spoil anything past Bobi's reading position (see the spoiler rules in `03`).

## Words used everywhere

| Word | Meaning |
| --- | --- |
| **Arc** | A story arc. Arcs 1–10 in the app. Volumes belong to arcs: Arc 1 = Vol 1; Arc 2 = 2–3; Arc 3 = 4–9; Arc 4 = 10–15; Arc 5 = 16–20; Arc 6 = 21–25; Arc 7 = 26–33; Arc 8 = 34–38; Arc 9 = 39–43; Arc 10 = 44–46 |
| **Volume** | A main light-novel volume, 1 to 46. Has pages and a **first text page** (13 for Volume 2, 14 for Volume 3, else 1), because page numbers in the log are the book's own |
| **Mainline** | Reading a main volume |
| **Side story / side content / entry** | Anything outside the main volumes: Tanpenshuu (short story collections), Shouhenshuu, EX volumes, IF routes, prequels, bonus stories. 106 entries in the app |
| **Banner group / section** | The arc a side story is listed under (from the sheet's banner rows): Arc 1 (9), Arc 2 (60), Arc 3 (37) |
| **Placement** | Where the sheet suggests reading a story: "After Volume N", or none |
| **Chronological placement / story period** | When the story happens: Prequel, Arc 1, Between Arc 1 and 2, Arc 2, Arc 2.5, Arc 3, Arc 4, Arc 4.5, Arc 5–10, IF route |
| **Read around / read after** | The volume a story was actually read after, worked out from the log (not the sheet's placement) |
| **Source** | The kind of publication (13 values, e.g. Tanpenshuu, EX volume, Web novel) |
| **Source book** | The actual book a story is in ("Re:Zero Tanpenshuu Volume 3"), spoiler-free name. Gives the story its cover |
| **Status** | Upcoming, Reading, Completed, Bypassed (skipped on purpose), Dropped |
| **Draft / to confirm** | An imported entry Bobi hasn't checked yet. Counts everywhere, only tagged |
| **Camp** | The faction a story centres on: Emilia, Crusch, Felt, Priscilla, Anastasia, or Other (typed name) |
| **Character, location** | Linked to stories. Characters have a role per story: Main or Supporting |
| **Master list** | The full list of characters and locations with the volume each first appears in. Holds later-volume names; only "met" names are shown |
| **Met** | A name Bobi has encountered (rule in `03`). Unmet names are never shown |
| **Reading position** | The last main volume whose last page is logged. Volume 6 on 7 Dec 2026 |
| **Reached** | Up to the reading position + 1 (the volume being read or next). Covers and chapter titles show only for reached books |
| **Rubric / rubric version** | The scoring method. v3 "Sidecontent Rating Index v3" is Current (since 28 Nov 2026); v2 "The Observer's Refined Index v2" is Archived; Drafts can be tried |
| **Component** | One rated value of a rubric version (v3: Character, World, Reach, Craft) |
| **Yield, Craft, Score** | v3: Yield from the three content components; Craft is a modifier; Score = Yield + Craft clamped 0–10 |
| **Uncapped score** | Yield + Craft before the cap at 10. Shown beside any 10.00 and breaks ties |
| **Worth it** | Yes/No verdict from Craft and Yield |
| **Shift** | Difference between the Current score and another version's |
| **Score band** | One of seven colour bands for a score (0–1.99 … 9–10) |
| **Session** | One logged reading: date, item, page from, page to. Kinds: Mainline, Side content, Re-read, Other |
| **Journey day** | Days since 1 Jul 2026, counting it as day 1. Always live (today), never typed |
| **Block** | A part of the Journey timeline: "Volume N" or "Side content after Volume N" |
| **Reading day / rest day** | A day with / without any pages logged |
| **Streak** | Consecutive reading days |
| **Queue** | The Reading Queue: what Bobi plans to read in order, with projected finish dates. Also keeps the history of what was read |
| **Bridge label** | A heading in the queue above a run of items ("Read after Volume 6") |
| **Planning pace** | Pages per day the queue uses: measured, or a typed override |
| **Chapter map** | The parts of a book (Prologue, Chapter N, Interlude, Epilogue, Other) with the page each starts on |
| **Push / Pull** | App → sheet mirror after each save / ratings from the sheet into the app, after a preview |
| **Cutover** | 2 Dec 2026: the moment the app became master |

## The numbers today (gen 1 data, 5–6 Dec 2026)
- Journey began 1 Jul 2026. 110 reading days, longest streak 21, best day 65 pages (10 Aug 2026), 2,032 pages logged, 18.5 pages per reading day, 12.9 pages per day over all days (5 Dec).
- Reading position: Volume 6 finished (Arc 3). Being read: EX Volume 1 (10 of 197 pages). Then Volume 7.
- 106 side stories, 102 scored with v3, 4 unscored. Six are tied at 10.00; uncapped they range from 10.05 to 10.59.
- 46 volumes in the database, 30 out in English (the Volumes page lists those).
- Queue: 46 history items (Volume 1 to EX Volume 1, in reading order).
- 30 volume chapter maps and 8 story maps (titles from research, start pages still to type).
- 42 + 3 covers (Volumes 1–30, EX 1–6, Tanpenshuu 1–6, Shouhenshuu 1–3).

## Conventions
- English UI, sentence case, no ALL CAPS.
- Numbers with a decimal point (5.08) and thousands separator (2,032). Real minus sign in ranges (−3 to +1).
- Dates "28 Nov 2026"; short "18 Nov"; long "Thursday, 3 Dec 2026"; ranges "1 Jul – 12 Jul 2026".
- Count words agree: "1 page", "2 pages", "1 story" (never "page(s)").
- Page spans: "p. 26", "p. 4–10".
- The time of day uses Sofia time (Europe/Sofia), never the server's or US time.
