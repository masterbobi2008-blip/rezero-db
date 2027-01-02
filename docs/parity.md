# Parity: is everything of gen 1 in gen 2?

Made on 31 Dec 2026 for phase 75 (`ROADMAP.md`), from `docs/spec/03`, `04`, `06`, `06b`, `07` and gen 1's 24 screens. Every line was looked up in gen 2's code. The pages were also opened in the built app with a made-up journey, at laptop width (1280 px) and phone width (360 px); that shows what is there, not that saving works, which CI's browser tests check. Pull, the log and a story's chapter map were looked up in the code only. Nothing was fixed here: that is phase 76. Whether the **numbers** are the same is not this list's job but the comparison's (`docs/runbook.md`, "The comparison").

**What the words mean**
- `there`: it does the same.
- `changed`: it does the same job in another way, because Bobi picked it; the file with the pick is named.
- `dropped`: left out on purpose; the file with the decision is named.
- **`missing`**: gen 1 has it, gen 2 doesn't, and no decision says so.

Nothing on this list waits for a later phase. **Phases 75 to 78 are done: Bobi switched on 1 and 2 Jan 2027** (`docs/switch.md`).

## Missing

**All three were built in phase 76 (31 Dec 2026).** The table says how it was before; in the lists below, `missing` 1 to 3 are there now.

| # | What gen 1 does | Gen 2 today | How much it matters |
| --- | --- | --- | --- |
| 1 | **Set a volume's own cover** (Volumes, "Edit"). | A volume shows the cover that was moved from gen 1. There is no button to add or change one: `Edit` on a volume has edition, pages, first text page and notes, and the API has a cover route for stories only. The roadmap says under phase 49 that it came with phase 45; it didn't. | **Needed.** The covers of the volumes ahead can't be added when he gets there. Spines can (Settings, "Covers and spines"). |
| 2 | **Every page says when the sheet is behind**: a dot in the menu, and a red banner with Retry after a failed push. | The app asks again by itself, but only Settings says so (the line at the top, and the Google Sheet room). The dot on the gear means What's new and nothing else. `GEN2-DECISIONS.md` (D9) wants a failed job to show "like gen 1's sheet dot and error banner"; `settings-picks.md` (3B) puts the line in Settings only. | **Bobi decides**: is the line in Settings enough, or should the gear's dot turn red as well? The same question holds for a backup that failed. |
| 3 | **Settings shows the address the sheet must be shared with** (shortened). | The window for linking says `Share the sheet with the app first, as Editor.` but not with which address. | Small. It is needed once, when linking the real sheet (phase 78). |

## Everywhere

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| Top menu with four drop-downs | Home, Reading, Side content, Explore, and the gear. Rankings opens from Side content (`See rankings`), Rubric and How it's calculated stand under Explore | `changed`, `section-pages-picks.md` |
| Log reading in the menu, a round button on the phone | A round `Log` button on the pages, `Log reading` on Home, Daily Log, the queue and each story | `changed`, `GEN2-DECISIONS.md` (phase 19) |
| Sheet dot and error banner | only in Settings | **`missing` 2** |
| Crash panel with an error ID and Reload; an ID in every failure | the same, and the ID is found in Settings, "Open the log" | `there` |
| Empty states and loading placeholders | on every page | `there` |
| Row density, in Settings and on each list | in Settings and on Side content, where a third view shows covers. The other pages have no plain rows any more | `changed`, `side-content-list-picks.md` (19), `settings-picks.md` |
| A page reloads when a session is logged elsewhere | it asks again when you come back to the tab; the queue marks what changed on another device | `there` |
| A photo on every page | twelve drawn scenes that follow the season and the time of day | `changed`, `GEN2-DECISIONS.md` (G1) |
| "Page not found" | the same | `there` |

## Home

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| Greeting, day number, date | the same, larger | `there` |
| Currently reading: cover, line, ribbon, chapter, Log pages | `Now reading`, with all of it | `there` |
| Up next | the same | `there` |
| "Queue finishes …" under it | on Reading Queue only | `dropped`, `concept-3-picks.md` |
| Shelf with every volume | the last five finished volumes and the current one; each opens its volume | `changed`, `concept-3-picks.md` |
| Side-story stack and the dashed next volume on the shelf | not on the shelf | `dropped`, `concept-3-picks.md` |
| This week, Monday to Sunday, today outlined, a line about it | the same | `there` |
| Four section links | the menu | `dropped`, `concept-3-picks.md` |

## Daily Log

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| Reading days out of days; Today, Streaks, Days, Pages | the same four | `there` |
| Heatmap from 1 Jul in four shades | one small calendar per month, and as a table | `changed`, `daily-log-picks.md` (8 to 11) |
| Sessions as a diary, 20 days at a time, with chapters | a timeline; older months folded | `changed`, `daily-log-picks.md` (12 to 15) |
| Edit and delete a session | press the row; a deleted one stays 30 days under `Recently deleted` | `changed`, `daily-log-picks.md` (14, 16) |

## Log reading

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| Opens on the item logged last, or the one it was opened from, at its next page | the same | `there` |
| Ribbon, current chapter, live line | the same; the bar can be dragged, too | `there` |
| +5, +10, +20, To the end | the same | `there` |
| Re-read, estimated, notes under More options | the same | `there` |
| Item list in the fixed order, "Something else" at its end | behind `Change`, with search | `changed`, `log-reading-picks.md` (6) |
| "Set Completed?", then back to where he came from | the same | `there` |

## Journey

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| Two tabs, Volumes and Timeline | one page with one picture | `changed`, `journey-picks.md` |
| Arc chart: first to last day, reading days, chapter finishes, side stories | the picture itself | `changed`, `journey-picks.md` (1 to 7) |
| Volume table with an arc total | `Everything in numbers`, folded | `changed`, `journey-picks.md` (16, 18) |
| Blocks table, days in own-arc and overall numbering | `Day numbers` in what is opened, with a switch between the two | `changed`, `journey-picks.md` (13, 14) |
| Blocks and volumes not reached, faint | only the next volume | `changed`, `journey-picks.md` (15) |
| Edit pages, first text page, edition | on the volume's page | `changed`, `journey-picks.md` (16) |
| Edit the cover | nowhere | **`missing` 1** |

## Volumes and the chapter map

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| "6 of 30 volumes read", the shelf by arc | the same | `there` |
| One row per volume, arcs not started folded | the same | `there` |
| A volume: facts, ribbon, chapters with pages, days and pace, total | the same; chapters are tiles, one open at a time | `changed`, `volumes-picks.md` |
| Side stories read after it, with Move and Add | `After Volume N`, one list with what is planned | `changed`, `volumes-picks.md` |
| Scheduled after it, with dates and "#N in your Reading Queue" | the same | `there` |
| More details: edition, pages, first text page, notes, Edit | the same | `there` |
| Its cover: add or change | shown only | **`missing` 1** |
| A volume past reach shows its number, pages and plan only | the same | `there` |
| `/volumes#volume-N` | `/volumes/N` | `changed`, `volumes-picks.md` |
| Chapter map: kind, number, title, start, end, up, down, delete | the same; Undo instead of a question | `changed`, `chapter-editor-picks.md` |
| All start pages at once | `All in one line` | `there` |
| Problems in a red box, Save waits | each problem at its row, Save waits | `changed`, `chapter-editor-picks.md` |
| Track chapters, attach a parked map | the switch, and `Use parts from a book` | `there` |

## Reading Queue

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| The forecast as the title; the current item with its reading days | the same | `there` |
| Items grouped by volume, folding, with a label | grouped by volume. A label can be typed only for items before the first volume; the others stand under their volume. The old labels are kept and still go to the sheet | `changed`, `reading-queue-picks.md` |
| Per item: score, pages, status, days needed, day and date | name, score, pages and date; the rest when it is opened | `changed`, `reading-queue-picks.md` (4C) |
| Drag, and up and down | the same, and `Move to…` | `there` |
| Side panel: finish date, pace, add | the sentence under the title with the pace, and `Add` under every volume | `changed`, `reading-queue-picks.md` |
| A typed item with pages | the same | `there` |
| What was read, in the queue | `Read so far`, a shelf | `changed`, `reading-queue-picks.md` |
| Remove finished | never | `dropped`, `reading-queue-picks.md` |

## Stats

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| Pages in days, four figures | the same | `there` |
| Pages per week, total pages, scores by group | one stage with the three, each also as a table | `changed`, `stats-picks.md` |
| More stats, each linked to its list | the same | `there` |
| The eight best stories still to read | the best three, and a link to all | `changed`, `stats-picks.md` (15B) |

## Side content

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| Search, statuses and arcs with counts, all filters, Add entry | the same | `there` |
| Row: name, source, score, status, pages, placement, characters, camp, "to confirm" | the same; most columns sort | `there` |
| Cover on hover | the same | `there` |
| Arc headings with count and average | the same | `there` |
| Phone cards that open a sheet | the same | `there` |

## Story page

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| Title, status, score, "to confirm", Log reading, Edit | the same | `there` |
| Confirm entry | the same | `there` |
| Rating with a bar per part, Yield, Worth it, date, other versions with Shift | the same | `there` |
| Reading: ribbon, facts, sessions, queue place | the same | `there` |
| Chapters, with the switch to track them | the same | `there` |
| Set, change, remove the cover; whom it is shared with | the same, and `From a link` | `there` |
| Files: attach, open, remove, "File missing"; up to 100 MB | the same, up to 50 MB (his largest was about 16) | `changed`, `docs/phase-notes/38.md` |
| People and places as links to the filtered list, notes | the same | `there` |
| "+ N names not met yet" | nothing says there are any | `dropped`, `GEN2-DECISIONS.md` (D8, 1a) |
| Delete at the end | the same; it says what stands in the way, and has Undo | `there` |

## Add entry and Edit story

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| Name, arc, status, pages, placement, source, book, when it happens | the same, the last three under `More details` | `there` |
| Characters with a role, places, camp | the same | `there` |
| Fill from Focus | the names in the focus note are buttons | `changed`, `add-edit-entry-picks.md` (6) |
| Rating with the live line, date, both notes, a block per Draft | the same, with sliders | `there` |
| Tick box to confirm | `Save and confirm` | `changed`, `add-edit-entry-picks.md` (7) |
| "Safe after" | kept, not shown; gen 1 never used it | `dropped`, `add-edit-entry-picks.md` |
| Delete in the form | on the story page only | `changed`, `add-edit-entry-picks.md` |

## Rankings

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| Rank, name and line, chip with the uncapped score, status | the same; the first three on a podium, a shared rank in one block | `changed`, `rankings-picks.md` |
| Filters by arc, status, camp | the same | `there` |
| Density | one size | `changed`, `rankings-picks.md` |
| Footnote on ties at 10.00 and on stories without a score | the same | `there` |

## Characters, Locations, Camps

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| Rows with a monogram | plates with the whole name, the first ones large | `changed`, `characters-picks.md` |
| Pages bar, read and to read, average, best | the bar and the average on the large plates, all of it when opened | `changed`, `characters-picks.md` (4) |
| Other names, first seen, Main and Supporting, its stories | in the opened name | `changed`, `characters-picks.md` (6 to 10) |
| A name opens the filtered list | `See them on Side content` in the opened name | `changed`, `characters-picks.md` |
| Volume ladder on Locations | the opened place says where it was first seen; its stories say after which volume | `changed`, `locations-picks.md` |
| Add, rename, merge, other names, hide, "Hidden by you" | behind the three dots | `changed`, `characters-picks.md` (12) |
| Count of names not met | nothing says there are any | `dropped`, `GEN2-DECISIONS.md` (D8, 1a) |
| Camps: a strip, the five camps, other camps, no camp yet | a shelf for each, every story a book on it | `changed`, `camps-picks.md` |
| Camps: read, to read, bypassed or dropped; pages read of pages | filled, empty and dashed books; the pages when opened | `changed`, `camps-picks.md` |

## Rubric and How it's calculated

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| The formula, how a score is built, each part's meaning | `The rules`, in words or with a story in it | `changed`, `rubric-picks.md` |
| Five figures, a range chart per part, scores by group, the unscored list with reasons | `Your scoring` | `changed`, `rubric-picks.md` |
| Add a Draft, edit parts, Make Current, delete a Draft | `Versions`, with Undo where it can be undone | `there` |
| A version's page: its text, the dot chart with Shift, every rating | the same facts, grouped by Shift | `changed`, `rubric-version-picks.md` |
| 14 topics, each with an example from today's real numbers | the same 14, with a drawing each and a search | `there` |
| Open all, Fold all | one long page, nothing to unfold | `changed`, `how-its-calculated-picks.md` (1C) |

## Settings

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| Row density, volumes out in English, "v3 current since", show all covers | the same | `there` |
| Folders for files, covers and backups | there are none on a server | `dropped`, `GEN2-DECISIONS.md` (D6) |
| Sheet: how it is, last push, Push now, Pull with tick boxes | the same, plus last pull and a switch for pushing after each save | `there` |
| The address to share the sheet with | not shown | **`missing` 3** |
| Import, and the switch to "the app leads" | done once in gen 1 | `dropped`, `docs/spec/04` calls both done and refused |
| Sync history with every report | a plate per job with its last result, and the log of 30 days. Gen 1's runs were moved without their reports | `changed`, `settings-picks.md` (12B), `docs/move-translation.md` |
| Backups: list, Back up now, daily, the keep rule | the same, every night on the server | `there` |
| Verify | `Check this backup` | `there` |
| Restore with a typed word | a command on the laptop, into an empty database | `changed`, the run file of phases 72.1 to 74.1 (74, point 2) |
| Delete a backup | the nightly ones go by the keep rule; one made by hand stays | `dropped`, the same file (73, point 6) |
| Second folder | the laptop's own copies | `changed`, the same file (73, point 1) |
| Everything as Excel | Excel or JSON, with what the app may show; the whole database is in the backup | `changed`, the same file (73, point 10) |
| About: versions, log folder | version and what it is built with; the log is a page | `changed`, `settings-picks.md` |
| Credits: photos and fonts | fonts and icons; there are no photos | `changed`, `settings-picks.md` |

## Behind the pages

| Gen 1 | Gen 2 | |
| --- | --- | --- |
| Rules and maths (`03`) | the same, held by 487 golden checks on every push | `there` |
| The eight `app_` tabs, and the cells in his own four | the same, held by the write rule. Until the switch only into the test copy | `there` |
| Names, titles and covers hidden by position | the same or stricter | `there` |
| Conflicts: the version from the other device is never overwritten | the same, and the rows show both values | `there` |
| Logs kept 30 days, without names | the same | `there` |
| The PC as the server, Tailscale | on the web, behind sign-in | `changed`, `GEN2-DECISIONS.md` |

A note on a queue item is kept and still goes to the sheet, but gen 2 shows it nowhere. The description of gen 1's page doesn't mention it either, so it isn't counted above.

## What only Bobi can judge

Open both apps side by side: gen 1 on the laptop, gen 2 on the laptop and then on the phone. At most three things per page; anything that bothers you goes to phase 76 in one sentence.

| Page | Laptop | Phone |
| --- | --- | --- |
| **Home** | 1. Is something gone that you looked at every day? 2. Are five volumes on the shelf enough? | 1. Do you reach Log reading with your thumb? 2. Is the day number readable outside, in the sun? |
| **Daily Log** | 1. Do you find a day in the calendar as fast as before? 2. Does a session say enough without opening it? | 1. Does pressing one day hit the right one? 2. Is folding by month pleasant? |
| **Log reading** | 1. Is logging as fast as in gen 1? 2. Is the right item open when you arrive? | 1. Log one real session: number keyboard, bar, Save. 2. Does dragging the bar hit the page you mean? |
| **Journey** | 1. Do you understand the picture without the key? 2. Do you miss the table being open? | 1. Can you read the narrow days? 2. Do you find the enlarged days? |
| **Volumes** | 1. Do the days and pages per chapter feel right? 2. Is what comes after a volume clear? | 1. Does the shelf scroll well? 2. Do the chapter tiles stay readable? |
| **Reading Queue** | 1. Do you miss the status and the days in the row? 2. Do the dates sound right? | 1. Move one item and undo it. 2. Is a long queue still easy to follow? |
| **Stats** | 1. Is one chart at a time enough? 2. Is a number gone that you used? | 1. Are the bars wide enough to press? |
| **Side content** | 1. Do you find a story as fast as in gen 1? 2. Which of the three views stays? | 1. Is what the card shows enough? 2. Do the filters fit under your thumb? |
| **Story page, Edit** | 1. Are the things you look for at the top? 2. Rate one story: sliders or typing? | 1. Do the sliders hit the value? 2. Does a picture from the phone upload as a cover? |
| **Rankings** | 1. Is the podium worth its room? 2. Is a shared rank clear? | 1. Can you tell 10.00 with and without uncapped apart? |
| **Characters, Locations** | 1. Do you find a person without the monogram? 2. Is the opened panel enough? | 1. Are the small plates big enough to press? |
| **Camps** | 1. Do the books say at once how far you are? | 1. Can you press one thin book? |
| **Rubric, How it's calculated** | 1. Does the formula look right? 2. Is one long page all right? | 1. Is the formula readable? |
| **Settings** | 1. Is the line at the top the right place for a problem (**`missing` 2**)? 2. Is everything said in words you would use? | 1. Does a room open and close as you expect? |

Colours, movement and how fast it feels are yours to judge on every page. No test can.
