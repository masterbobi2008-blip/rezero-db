# 3. Rules and maths

Every calculation the app does, stack-neutral. Each section names the gen-1 file it comes from (under `src/ReZeroDb.Core/` unless said otherwise), so the C# can be read when a detail is unclear. Gen 1 tested all of this (1,092 tests); `10-golden-checks.md` lists the numbers any rebuild must hit.

## Numbers

- **Exact decimals, never binary floats**, for component values, scores, Yield, Shift, pace. 5.075 can't be held exactly in a float.
- **Calculate unrounded; round only for display or when comparing a displayed value.**
- **Rounding is half away from zero**, as Google Sheets does: 5.075 → 5.08, 0.125 → 0.13, −0.275 → −0.28. (Gen 1: `Scoring/Rounding.cs`.)
- Where the sheet's own floating-point maths gave a different answer, the exact result wins: two Shift values (Lone Wolf, Before and After Pleiades) are ±0.28 in the app, ±0.27 in the sheet.

What that means per language in gen 2:

| Language | Exact type | Half away from zero |
| --- | --- | --- |
| C# | `decimal` | `Math.Round(x, n, MidpointRounding.AwayFromZero)` (the default rounds to even: wrong) |
| TypeScript / JS | none built in: `decimal.js` / `big.js`, or integers in hundredths | `Decimal.ROUND_HALF_UP` in decimal.js (it rounds half away from zero); `Math.round` and `toFixed` are wrong |
| Python | `decimal.Decimal` (build from strings, not floats) | `quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)`; `round()` is wrong (half to even) |
| Go | `shopspring/decimal` | `Round(n)` rounds half away from zero |
| Rust | `rust_decimal` | `round_dp_with_strategy(n, MidpointAwayFromZero)` |
| Java / Kotlin | `BigDecimal` | `RoundingMode.HALF_UP` |
| SQL databases | `NUMERIC` / `DECIMAL` | check each engine's `ROUND`; safer to round in code |

JSON has no decimal type: send scores as strings ("5.075") or as already-rounded display strings, never as JSON numbers that a JS client parses into floats and then re-rounds.

## Scoring

### v3, "Sidecontent Rating Index v3" (Current since 28 Nov 2026) — `Scoring/V3Calculator.cs`
Components: Character, World, Reach (0 to 5 each), Craft (−3 to +1).
1. Sort Character, World, Reach high to low: Top, Mid, Low.
2. **Yield = (5 × Top + 2 × Mid + Low) ÷ 4**
3. **Uncapped = Yield + Craft**
4. **Score = clamp(Uncapped, 0, 10)**, shown with 2 decimals.
5. **Worth it = No only when Craft ≤ −2 and the unrounded Yield < 3**; Yes otherwise.
6. A rating with any component missing has no score (unscored).

Example: The Awkward Duo, Character 2.5, World 1.1, Reach 2.6, Craft 0.3 → Top 2.6, Mid 2.5, Low 1.1 → Yield = (13 + 5 + 1.1) ÷ 4 = 4.775 → Score 5.075 → shows **5.08**.

v3 component definitions (stored text, shown on the Rubric page):
- Character: items weighted 0.50 / 0.75 / 1.00 / 1.25 / 1.50: Focus, Interiority, New (canon), Pressure, Origin. Plus Substance: −0.25 + 0.5 × page share.
- World: items weighted 0.50 / 0.75 / 1.00 / 1.25 / 1.50: Detail, Explained, New (canon), History, Rules. Plus Substance.
- Reach: items weighted 0.50 / 0.75 / 1.00 / 1.25 / 1.50: Anchored, Linked, Bridges, Reframes, Required (all but Anchored need canon). Plus Substance.
- Craft: Amplified +0.5, Elevated +0.5 (needs Amplified), trope share −2 × share (max −1.0), out of character −1.0, fanservice premise −1.0. Translation quality never counts.

The app stores only the four component totals; the item-level scoring happens in Bobi's head (or the sheet).

### v2, "The Observer's Refined Index v2" (Archived, comparison only) — `Scoring/V2Calculator.cs`
**Score = clamp(Psychology + Lore + Delivery, 0, 10)**, 1 decimal. Psychology 0 to 4.5, Lore 0 to 4.5, Delivery −3 to +1. No Yield, no Worth it. Example: a total of −1.5 shows 0.0 (uncapped −1.5).

### Draft versions — `Scoring/ScoreFormulas.cs`, `SumCalculator.cs`
A new Draft picks a built-in formula: "v3's formula" (starts from v3's four components, to tweak ranges and definitions) or "Sum of the components" (any components, total clamped 0–10). Anything else needs a new calculator in code, registered under a key. Draft and Archived ratings never feed official numbers: only Shift, the story page, version pages and the Rubric page.

### Version rules — gen 1 `Data/Services/RubricService`
- Exactly one Current version. **Make Current** works on any other version (so it can be undone): the old Current becomes Archived, "introduced on" is set if empty, and every official number (and the sheet's push) uses the new version.
- Code and formula are fixed once a version exists; components are fixed once it has ratings; a range can't be narrowed to exclude a stored value. Only Drafts can be deleted (with their ratings).
- A rating's values are all filled or none, each within its range. The rated-on date becomes today whenever the values change, unless Bobi picked a date; it is optional (imported ratings have none).

### Official numbers
Use the **Current** version only. A story without a Current rating is **unscored**: listed as such and left out of every average.

### Uncapped score and ties
Shown on one line beside the chip whenever the score is 10.00 ("10.00 · 10.59 uncapped"). Rankings and "top N" sort by **score, then uncapped**, both descending. Equal scores (same score and uncapped) share a rank.

### Shift — `Scoring/Shift.cs`
Shift = round(Current score − other score, 2), using the capped unrounded scores. Direction ▲ / ▼ / = follows the rounded value (a change too small to show is "="). On a Draft's page: Draft − Current. On an Archived page: Current − Archived.

### Score bands — `Scoring/ScoreBands.cs`
Seven bands, fixed everywhere (v2 included), picked from the **displayed (rounded)** score, so a chip reading "2.00" is never coloured as 1.99:

| Band | Name | Colour |
| --- | --- | --- |
| 0–1.99 | red | #EF6B73 |
| 2–3.99 | orange | #F4905A |
| 4–4.99 | amber | #F3B65A |
| 5–5.99 | yellow | #E3DB6B |
| 6–7.99 | lime | #B3DE6A |
| 8–8.99 | green | #6FD57A |
| 9–10 | emerald | #2FC9A0 |

Tooltip and screen-reader label: "Score band 5–5.99 (yellow)". The chip always shows the number. The Rubric page's distribution chart uses the same seven bands.

## The journey

### Day numbers — `Journey/JourneyCalculator.cs`
- **Journey day = date − start date + 1.** 1 Jul 2026 is day 1; 28 Nov 2026 is day 151; 5 Dec 2026 is day 158. Always computed for today (the local date in Sofia), never typed.
- Pages read in a session = to − from + 1.
- Pace = pages ÷ days (unrounded; empty with 0 days).
- Days not read between a first and last day = every day in that range without a session.

### Item progress (a volume or a side story) — `Journey/ItemProgress.cs`
- A volume counts only **Mainline** sessions; a story only **Side content** sessions. Re-reads and Other never move progress (they count in the daily stats only).
- Read Day = first session's day. Days Taken = distinct session days. Last day = latest session's day. Days not read = gaps between first and last.
- Pages read = sum of session pages (the log is the truth).
- Furthest page = highest "to". **Next page** = furthest + 1, or the first text page before any session.
- **Text pages = last page − first text page + 1** (Volume 2: 284 − 13 + 1 = 272).
- **Pages done = furthest − first text page + 1** (min 0): the "15" of "15 / 197". Pages left = text pages − pages done.
- Last page logged = furthest ≥ last page. The app then **asks** whether to set Completed; it never sets it itself.
- Pages / day = pages read ÷ Days Taken (Volume 2: 272 ÷ 12, not 284 ÷ 12).

### Status automation — gen 1 `Data/Services/SessionService`
- Logging a Side content session for a story that is Upcoming, Bypassed or Dropped sets it to **Reading**.
- Logging its last page asks "Set Completed?".
- Re-reads never change status or progress. Deleting a session leaves the status alone (it never reverses "Reading" or "Completed"), and so does restoring one.
- Bypassed and Dropped are set by hand; any status can be changed later.

### Deleting a session, the Trash and Restore (gen 2, phase 28, D10)
- **Delete** marks the session deleted (soft delete, D6). Every sum ignores it at once: the Daily Log, Home, the item's progress, the reading position and the overlap warning.
- **The Trash** keeps it for **30 days** (`store.TrashDays`) as "Recently deleted"; **Restore** brings it back as it was (same date, pages, note and place in the log order). After 30 days it is gone for good: the Trash is emptied **on write** (every delete and restore also removes what is 30 days old or more, in the same save); the Trash lists and restores only what is under 30 days either way.
- **Restore never refuses an overlap.** If the restored session shares a page with another session of the same item on the same day (the overlap rule of Log reading; "Something else" never warns) it is restored and the snackbar says so: "Session restored. Pages 5–9 of <title> now count twice."
- A session of an item that is itself in the Trash cannot be restored (not found).

### Session checks
No date before day 1 or after today. "Pages to" ≥ "pages from", and not past the book's last page when known. Exactly one of volume, story or typed title. Default "pages from" = the item's next page.

### Daily stats — `Journey/StreakCalculator.cs`
Every session kind counts here (pages are pages).
- One entry per day from "stats from day" (1) to today: pages that day, streak (grows on a reading day, 0 on a rest day).
- Reading days, rest days, days counted.
- **Current streak:** today's streak; if nothing is logged today yet, yesterday's streak (today doesn't break it until it's over).
- Longest streak = max streak.
- Total pages logged = every session (not limited to counted days).
- Pages per reading day = pages on reading days ÷ reading days.
- **Best day** = the counted day with most pages; on a tie, the earliest.
- Last 7 days pace = pages of today and the 6 days before ÷ 7 (always 7).
- Heatmap shades: rest day, 1–9, 10–19, 20–34, 35+ pages.

### Weeks — `Journey/WeeklyPages.cs`
Weeks run **Monday to Sunday**. One entry per week from the first counted day's week to today's, with no gaps (empty weeks have 0). A week with fewer than 7 counted days (the first, the current) is "partial" and drawn lighter. Home's week strip shows Monday to Sunday with future days empty, and a line: "23 pages today" or "No pages since 18 Nov, 12 days ago".

### The timeline (arcs and blocks) — `Journey/TimelineBuilder.cs`
Nothing is typed; all from the log. Only Mainline and Side content sessions are placed.
- A volume's days = its Mainline session days. A volume **starts** on its first session day.
- A **side-content day** belongs to "Side content after Volume N", where N is the latest volume **started on or before** that day. A side session before any volume started belongs to no block.
- An **arc starts** on the first session day of its first volume; **Arc 1 always starts on day 1**. An arc ends the day before the next arc starts; the current arc ends today (or its last session day if later).
- Arc offset = start day − 1. Own-arc day = overall day − offset.
- Every volume of a started arc gets its two blocks (Volume N, Side content after Volume N), even before it is read (empty, drawn faint).
- A day shared by two blocks counts in both blocks, but once in the arc's totals.
- Per block and arc: days read, days not read (between first and last), days active / inactive, from, to.
- Day lists are written as ranges: "7, 9–10, 16" (en dash on screen; hyphen "12-14" when written into the sheet's typed column). — `Journey/DayRangeFormatter.cs`

### Arc totals (Journey → Volumes)
Pages = sum of known pages; days read = sum of each volume's days; pages / day = pages read ÷ days read. An arc is **finished** when every volume's last page is logged.

### Read around a volume — `Journey/ReadAround.cs`
Which side stories were read after each volume, **from the log, not the sheet's placement**:
- Each volume's start = its first Mainline session (date, then session id = the log's order within a day).
- Each story's first Side content session (re-reads don't count).
- The story belongs to the **latest volume whose first session comes before the story's first session**. A story read between finishing Volume 5 and starting Volume 6 is "read after Volume 5"; one read while a volume is in progress belongs to that volume. Before any volume: none.
- A manual choice (the story's read-around volume) always wins. Manual stories with no session come after the logged ones, in id order.
- Volumes not started get nothing from the log.
- **Gen 2 adds (phase 45):** the manual choice may also be "no volume" (`core.side_story.read_after_none`, migration 00019); choosing the volume the log already gives clears the manual choice. An **unread** story that stands in the Reading Queue follows the queue instead: it belongs to the volume whose group it stands in (the last volume before it), and anything before the queue's first volume belongs to the volume before that one.

### Reading position and reach — `Journey/ReadAround.cs` (`VolumeReach`)
- **Reading position** = the highest volume whose last page is logged (Volume 6 today). Empty before any.
- **Reached** = volume number ≤ reading position + 1. A volume past that shows only its number, a placeholder and its pages (and the queue's plan); never cover, notes, edition, dates or chapter titles.

## Reading Queue — `Planning/QueueProjector.cs`, gen 1 `Data/Services/QueueService`
- An item **counts** unless it is a side story that is Completed, Bypassed or Dropped, or a finished volume. Volumes and typed items have no status and count (a volume counts until its last page is logged).
- **Gen 2 changes one thing (Bobi, 28 Dec 2026, phase 43):** a typed item counts only until its last page is logged, and once started only what it has left. In gen 1 it counted for ever, so it would have stayed the current item. Its pages are the override, else the page count it was logged with.
- Pages of a counted item = **pages left** (a started item counts only what it has left; a volume counts from its first text page). Typed items use their pages override; the override also stands in for a book with no page count. Unknown pages = no projection.
- **Pace** = the planning pace override, else the measured pace = (mainline + side pages read) ÷ today's journey day.
- Days needed = pages ÷ pace (**unrounded**; the sheet rounded each to 2 decimals first).
- Cumulative days = running sum over counted items.
- **Projected day = yesterday's journey day + ceil(cumulative days)** (today is the first projected day). Projected date = that day's date.
- Plan totals: pages left (sum of counted items), finish date (latest projected date), reading days (ceil of the final cumulative).
- Finished items stay in place, faint and unprojected (they are Bobi's reading history; never remove them without asking).
- Reordering renumbers positions 1…n. (Gen 1 did it in two writes because position is unique: first above every current position, then 1…n.)
- **Groups:** a volume starts a group; items before the first volume are titled by their bridge label, else "Up first". The current item is the first counted one; only its group opens by default. Folded heading: "N items · read" or "N items · X pages left · done by {date}".
- The current item shows "about N reading days".
- The overall finish date doesn't change when items are reordered (same total); each item's own date does.

## Home and Stats
- **Greeting** by Sofia time — `Formatting/Greeting.cs`: 05:00–11:59 "Good morning, Bobi"; 12:00–17:59 "Good afternoon, Bobi"; 18:00–22:59 "Good evening, Bobi"; otherwise "Up late, Bobi?". A matching line icon (sunrise, sun, sunset, moon).
- **Currently reading** = the item being read, with cover, a detail line ("Mainline · Arc 3", or "Side story · Arc 3 · after Volume 6 · Crusch camp"), ribbon and "Log pages".
- **Up next** = the first queue item still to read and not being read; else the first mainline volume not started.
- **Your shelf:** one spine per finished volume, height 96–180 px scaled by text pages (140 when unknown), labelled "Vol. N", its days under it; then a stack of lying books, one per 5 Completed side stories (1–8 books), "N side stories"; then the item being read with a fill and a bookmark ("10 / 197"); then the next volume dashed.
- **Stats** headline: "2,032 pages read in 159 days" (a sentence that is always true). Pages per week (Monday–Sunday), total pages over time labelled at each volume finish ("Vol. 3"), the score distribution.
- **Dashboard numbers** ("More stats"): still to read = Upcoming + Reading; average days per volume over finished volumes; pages per day = total pages read ÷ today's journey day; top 8 still to read by score then uncapped; counts by status; pages read and still to read; share read; average score of Completed and of still-to-read stories (Current version only).

## Indexes (Characters, Camps, Locations) — gen 1 `Data/Services/IndexService`
Built from the links set on each story (not from parsing the Focus text). Per name: entries (Main / Supporting), Completed, to read (Upcoming + Reading), pages, pages read (from the log), average and top Current score (1 decimal). Camps: the five camps, then each typed Other camp, then "No camp yet". A name opens the filtered Side content list.
- **Merge** (characters and locations): renaming to a taken name (case ignored) offers a merge; the merged name and its aliases become aliases of the other; a story linked to both keeps Main.
- **Aliases** are comma-separated; typing an alias on the form reuses that character. Search finds stories by alias. Aliases match only listed (met) names, so they never reveal one.
- **Monogram** — `Indexing/Monogram.cs`: initials of the first two words, else the first two letters; brackets skipped.
- **Fill from Focus** — `Indexing/FocusParser.cs`: on a draft, adds the characters (Supporting), locations and camp named in the Focus text ("Characters | setting"), reusing names and aliases, never removing. Group words ("manor household"), brackets other than "(+ …)", "IF route" and faction names are left out; Bobi checks before saving.

## Spoiler rules (the most important rules in the app)
Bobi has read to Volume 6. Nothing past his reading position may be shown. In gen 2, enforce these **in the API**: hidden data must not be in any response.

### Met names — `Indexing/NameVisibility.cs`
A character or location is **met** when any of:
- it is marked Met by hand (typed on a form, added, or loaded from the sheet as a side-story-only name), or
- its first volume ≤ reading position, or
- it is linked to a story that is Reading, Completed or Dropped.
**Listed** = met and not Hidden. Unmet names are left out of lists, suggestions, the alias map and the sheet mirror; a story shows "+ 3 names not met yet" instead. The edit form keeps unmet links and saves them back.
Master-list loading: names Bobi typed in his sheet that have **no** first volume (side stories only) load as Met; every other name loads as Auto.
**First seen** shows "Vol. N" only when Volume N is finished; otherwise "Side stories" (a master-list name) or a dash, so it never hints where a name appears later. The Locations volume ladder marks only finished volumes. Master-list names can't be deleted (they'd come back on load): hide them instead.

### Covers — `Media/CoverRules.cs`
- A volume's cover shows when it is **reached** (≤ reading position + 1).
- A book's cover (or a story's own) shows once any of its stories is started (Reading, Completed, Dropped), or placed after a finished volume, or none of its stories has a placement.
- Otherwise a placeholder ("Vol. 12", "Not reached yet"). "Show all covers" in Settings turns the rule off.
- A story uses its book's cover, else its main volume's (book "came with" Volume N), else its own.

### Chapter titles — `Journey/ChapterVisibility.cs`
- A volume's titles show when it is reached (same moment as its cover).
- A side story's titles show once it is started, or it is the next item to read in the queue, or it is placed after a finished volume.
- Until then only kind, number and pages show; titles and Other labels are dropped when the map is loaded (and left blank in the sheet). The editor keeps hidden titles when saving.

## Chapter maps — `Journey/ChapterMath.cs`
- Only **start pages** are stored. A part ends on the page before the next part's start; the last part ends on the book's last page. Pages use the log's numbering (text starts on the first text page).
- **Names:** "Chapter 3"; a kind or label that appears more than once gets a count ("Interlude 1", "Interlude 2").
- **Problems** (the map can't be saved): a gap before the first part (it starts after the first text page); a start before the first text page; a start past the last page; a start not after the previous one (overlap or out of order). Each problem is a plain sentence saying what to do.
- **State:** Empty, Pages to fill (some starts missing; saved as it is), Problems, Complete.
- **Reading a part from the log** (Mainline sessions for a volume, Side content for a story; re-reads don't count):
  - pages read in the part = overlap of each session's range with the part's range;
  - the part's days, with a day that spans two parts **split by pages** (a day's share = pages in the part ÷ all pages that day), so the parts' shares add up to the book's reading days;
  - finished day = the earliest day of a session that reaches the part's end page (one spanning it first, else any past it);
  - pages done = furthest page − start + 1, clamped to the part's size;
  - pace = pages read ÷ day share.
- **Current part** = the part holding the next page. Text: "Chapter 3 of 5 · 12 pages to its end" (or the part's name outside numbered chapters).
- **A session's parts:** covered = parts its range overlaps; finished = parts whose end lies inside its range. **Text (Daily Log, phase 28, Bobi's picks): "Chapter 2–3 · finishes Chapter 2"** (a list that is entirely a run of consecutive numbered chapters is a range; any other keeps its names with commas, "Interlude 1, Chapter 3 · finishes Interlude 1"). Gen 1 wrote "Chapter 2, Chapter 3 · finished Chapter 2"; the story page and the golden check (`10`) keep that older wording (`chapters.Map.SessionText`), the Daily Log uses `SessionLine`.
- **Ribbon marks:** where each part after the first starts, as a % of the text pages; only once the map is complete.
- Side stories show a map only with "Track chapters" on. Parked maps (books not in the database) can be attached from a story's editor.

## Story form rules — gen 1 `Data/Services/SideStoryService`
- Character and location names are matched ignoring case and reused; new names create rows (and become Met). A character is Main or Supporting, never both.
- A new story, or one moved to another banner group, goes to the end of that group.
- **Delete** (after a confirmation) removes the story, its ratings, links and chapter map; characters and locations stay. Refused when the story has logged sessions, is in the queue, or has attached files.
- Entries added in the app start confirmed; imported ones are drafts until "Confirm entry".

## Side content list
- An **All** view groups rows under a banner per arc and ends with faint "No stories yet" banners for arcs without stories (up to Arc 10). Arc views have no banners.
- Sorting keeps arcs in order and sorts inside each arc. Clicks cycle ascending, descending, sheet order. Score sorts by score, then uncapped.
- **Search** covers name, Focus text, characters (and aliases), locations and a typed camp; case, word order and apostrophes are ignored.
- Score filters compare the displayed (rounded) score.
- Filters in the address: `?status=A,B`, `?arc=N`, `?character=`, `?location=`, `?camp=Felt|Other|none`, `?q=`, `?confirm=todo`.
- Each row's source line: "Tanpenshuu · {book name}"; the tablet line: "After Volume 3 · {main characters} · Felt camp".

## Words and numbers — `Formatting/AppFormats.cs`
- Numbers: decimal point, thousands comma (2,032), rounded half away from zero to the decimals asked.
- Counts with nouns: "1 page", "2,032 pages", "1 story" / "2 stories".
- Signed: real minus "−3", "+1". Ranges: "0 to 5", "0 to 4.5", "−3 to +1" (exact values unless decimals are given).
- Page spans: "p. 26", "p. 4–10". Exact values for worked examples: up to 4 decimals, no trailing zeros (4.775).
- Dates: "28 Nov 2026"; short "18 Nov"; near ("18 Nov" this year, else full); long "Thursday, 3 Dec 2026"; weekday "Thu" / "Thursday"; range "1 Jul – 12 Jul 2026" (both full across years). File sizes in KB/MB.
- Timestamps stored in UTC and shown in local (Sofia) time.

## Navigation
Menu groups (each with its accent colour, see `05-look.md`):
- **Reading:** Daily Log `/log`, Journey `/journey`, Volumes `/volumes`, Reading Queue `/queue`, Stats `/stats`
- **Side content:** All side content `/side`, Rankings `/rankings`, Add entry `/side/new` (uses the Home accent)
- **Explore:** Characters `/characters`, Camps `/camps`, Locations `/locations`
- **Ratings:** Rubric v3 `/rubric`, v2 archive `/rubric/v2`, How it's calculated `/guide`
- Plus Home `/` (logo), Settings `/settings` (gear), Log reading `/log/new` (button).
A "from" return address is accepted only if it is a path inside the app (`Navigation/ReturnPaths.cs`).
