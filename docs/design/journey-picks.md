# Journey: Bobi's picks (28 Dec 2026)

Settled in the Claude desktop app from the brief "Chapter map editor, Journey and Stats" (28 Dec 2026, phase 48). All 19 questions were drawn in the chat, three options each, on the laptop and the phone. After that came one quick round and one prototype with a Device switch (laptop, tablet, phone, 320 px), 15 states, a Scene switch (4 scenes), a Theme switch (dark, light) and a Motion switch. It is in Bobi's Claude account and is private: https://claude.ai/artifact/Qv3YwDpcwCHy4hbwmJp7L9. All sample data is made up. Volumes above 6 appear only as numbers, arcs above 3 only as "Arc 4".

## How it was settled
- **Nineteen questions in six rounds**, then ten small ones in one go, then the prototype. Bobi changed one thing after trying it: the big days also stand above the list of side stories on the phone and tablet.
- **The old two tabs are gone.** Journey is one page. Two questions of the brief were not asked: moving through a long journey (every arc fits into the picture, so there is nothing to jump to) and the arc chart (it is the picture).
- Where this file and the prototype differ, **this file wins**. The differences are listed near the end.

## What is built in which phase
- **Phase 49, the picture**: the server's timeline (arcs, blocks, days, breaks), the top, the picture, the key, the arc that is open on arrival, `Everything in numbers`, the opening animation, day 1, loading, error, offline. Pressing an arc's name works.
- **Phase 50, looking closer**: opening a volume and side stories, the enlarged days, the tip and the day's window, `Day numbers`, stepping from day to day, the address.
- Gen 1's numbers stay exactly as they are; `journey-timeline` in the golden files is the check for the blocks (49) and their day lists (50).

## Bobi's answers
**A. The page and the picture**
1. **One picture, and what you press opens under it** (C). One line per arc, all starting at the left, like the shelf on Volumes.
2. **The top: the day number, big** (A).
3. **A day: volumes tall, side stories half, brighter with more pages** (A).
4. **A volume: its spine, standing where it starts** (B). The real spines, small.
5. **The oldest arc on top** (A).
6. **Long breaks are cut short** (C), with a cut mark and their length.
7. **A small light under the day a chapter was finished** (B).
15. **The line ends with today, and the next book leaning after it** (C).

**B. What a press does**
8. **A day opens a small window** (A), a sheet on the phone.
9. **A volume opens as the same days, enlarged** (B), with its numbers beside them.
10. **On the laptop the spine opens the volume and a day opens its window; on the phone a press opens the volume, and the big days open the window** (C).
11. **Side stories open as a list** (C). *Changed after the prototype:* on the phone and tablet the big days stand above the list, because there is no other way to press one day there.
12. **An arc says how its days were spent, as one bar** (C).
17. **Your arc is open on arrival** (A).

**C. The numbers**
13. **The day lists: in each opened volume, folded** (A), and in the arc and the side stories in the same place.
14. **One numbering, with a switch** (B): `Whole journey` or `Arc 3`.
16. **An opened volume keeps its reading numbers and a link, and the whole table stands folded at the end of the page** (C). Editing stays on Volumes.
18. **That folded table is the picture as a table** (B). It also has the side stories. No extra button.

**D. Motion**
19. **Time runs through it** (A).

## The quick round (all yes)
1. One quiet line under the picture explains the marks.
2. A break is cut from 7 days on. A break you are in right now is cut the same way and says `19 days so far`.
3. On the laptop, resting on a day shows its date and pages in a small tip; a press opens the window.
4. If what opens lies below the edge of the screen, the page glides down just enough to show it.
5. Pressing the same thing again, or Escape, brings the arc back.
6. Enlarged days stand 31 per line on the laptop, 21 on the phone; longer ones continue on the next line.
7. Side stories show the first 8, then `Show all 14 stories`. Pressing a story opens its page.
8. `Day numbers` is folded at first. The app remembers which numbering was chosen.
9. An arc not started isn't in the picture. It gets its line on the day it begins.
10. What is open is in the address, so Back returns to what was open before.

## Claude's choices (Bobi saw the list and said ok)
1. **A small lilac booklet marks where each stretch of side stories starts, on the laptop.** Pressing it opens them, because they have no spine and a press on a day opens the day. (Asked; yes.)
2. **The tablet works like the phone**, because it is used with a finger.
3. **In an opened volume, `P`, `1`, `2` … `E` under the light say which chapter was finished.**
4. **A volume being read has the ember outline** on its spine, as on Volumes.
5. **The names in the table can be pressed** and open in the picture.
6. **A young journey doesn't stretch**: the scale is never wider than 60 days to a line.

## The page on the laptop (above 1000 px; designed at 1280 × 800)
Content column max 1264 px with 40 px side padding. `Reading` is current in the top bar.

1. **Scene band**, 380 px, fading into ground.
2. **The top**, 28 px under the bar, on the shade: `170` (Bodoni Moda 500, 120, line 0.86, lining figures), 20 px beside it, at its foot, `Day of your journey` (Alegreya 500, 28) and `17 Dec 2026, started on 1 Jul 2026` (18, 500, text-2). Day 1: `It starts today, 1 Jul 2026`.
3. **The picture**, 28 px under it (see below).
4. **The key**, 14 px under it, one line (14, muted), 20 px apart: `Volume`, `Side stories`, `Not read`, `More pages` (the four shades), `Chapter finished`.
5. **What is open**, 22 px under it, after a 1 px line, 24 px of space.
6. **`Everything in numbers`**, a fold line, 34 px under it.
7. 110 px of space at the end. No round Log button, no slim bar.

### The picture
- **A line per started arc**, the oldest on top. Three zones: the name `Arc 3` (Alegreya 500, 22) in 96 px, the days, and 150 px at the end for words.
- **The scale is the same for all arcs**: the longest line fills the width, and no line is scaled wider than 60 days would be. At 120 days a day is about 8 px.
- **A day of a volume**: a column 50 px tall. **Side stories**: 25 px. **Both**: the volume's column behind, the side stories' half in front. **Not read**: a flat line, 2 px, in the line colour. 1.2 px between days.
- **Four shades by pages**: 1–9, 10–19, 20–34, 35 and more (see Colours).
- **Spines** 18 × 56, 5 px above the days, at the volume's first day, with the number at the foot (13, 500). A volume being read: 2.5 px ember outline.
- **Booklets** 13 × 24, lilac with a light line, just above the first half column of a stretch.
- **Lights** 5 px, text colour, 7 px under the line, one per day on which a chapter was finished.
- **Breaks of 7 days or more** take the room of 7 days: a flat line with a cut mark `//` in it and `19 days` (15, text-2) above. Too narrow for that: only `19`. The break he is in: `19 days` and `so far` on two lines.
  - The arc's own length always counts the real days, so a cut line can look shorter than its number says. That is what Bobi chose.
- **The end of a finished arc**: `36 days` (15, text-2), 10 px after its last day.
- **The end of his arc**: today's dotted ring (12 px, 1.5 px) while today isn't logged; it goes once it is. Then **the next book**, plain, leaning 5°, with its number, and `Volume 7` `is next`. While a volume is being read there is no next book, and the line ends with `2 days so far`.
- 22 px between arcs. **From five arcs on** everything is lower: days 36, spines 42, 14 px between them.
- **What is open has a cyan outline**: the arc's name, or the whole stretch with its spine (2 px, 7 px corners).

### Pressing in the picture (laptop)
- **An arc's name**: the arc. **A spine**: the volume. **A booklet**: the side stories. Resting on one shows its name and reading days in a tip.
- **A day**: resting shows the tip `13 Aug` `34 pages` (or `not read`, `not logged yet`) under the line; pressing opens the window and puts a 2 px marker on the day.

### An arc (12C)
Two columns, 330 px and the rest, 56 px apart.
- Left: `Arc 3` (h2, 30), `20 Aug – 17 Dec 2026, so far` (text-2), `120 days, 1,450 pages` (500).
- Right: **the bar**, 18 px, one piece per kind, as wide as its days, 4 px apart: volume, side stories, both (half and half), not read (only an outline). Under each piece its words: `35 with a volume`, `44 with side stories`, `1 with both`, `41 not read` (16, text-2). A kind with 0 days is left out.
- Then `Day numbers`.

### A volume (9B)
Two columns as above.
- Left: `Volume 5` (h2, 30), `6 Sep – 24 Sep 2026` (being read: `Since 20 Aug 2026, reading now`); the facts (label 14 muted, value 17, 500): `Days` `19`, `Read` `12`, `Not read` `7`, `Pages` `244`, `Pages a day` `20.3` (being read: `Days so far`, `Pages read`); the link `Open Volume 5` (cyan, 500).
- Right: **the enlarged days**, one button per day: a column 84 px tall in its shade, its pages above it (13, text-2), under it the light and `P`, `1` … `E` (13, 500; two on one day: `4 E`). A day not read is a flat line. Under each line its first and last date (14, muted); for an open volume the last one says `today`. At least 12 columns wide, so a short volume doesn't get giant days.
- Then `Day numbers`.

### Side stories (11C)
`Side stories after Volume 6` (h2, 30), `29 Oct – today, 50 days so far, 36 read`. A line per story, 50 px, in the order they were read: name (500), `29 Oct – 1 Nov`, `3 days read`, `52 pages`. The one being read has the ember dot and `Reading now, since 16 Dec`. The whole line opens the story. After 8: `Show all 14 stories` (secondary). Then `Day numbers`. Names follow the app's title rules.

### The day's window (8A)
340 px, raised, 16 px corners, shadow, 22 px under the line at the day, kept inside the column.
- `13 Aug 2026` (Alegreya 500, 22), `Thursday, day 44, 34 pages` (14, muted), Close.
- One block per item: its name (500), then `p. 158–191, 34 pages, finished Chapter 3` (text-2). A story has no page range. The last day of a book: `finished Volume 1`; of a story: `finished the story`.
- `Show this day in the Daily Log` (cyan, 500).
- At the foot `‹ 12 Aug` and `14 Aug ›`, which step through the days and move the window with them.
- Not read: `Not read on this day.` Today: `Nothing logged yet today.` No link then.
- Escape, Close, a press outside or on the same day closes it.

### Day numbers (13A, 14B)
A fold line, 52 px. Open: the switch `Whole journey` / `Arc 3` (44 px, the chosen one with a 2 px cyan line), then two columns: `Read, 12 days` and `Not read, 7 days` (14, muted) with the lists under them: `68–70, 72–73, 75, 77–78, 80, 82, 84, 86`. An empty list is `–`. The choice is kept on the device and holds for every opened thing.

### Everything in numbers (16C, 18B)
A fold line, closed at first. Open: a real table, per arc its volumes and side stories in order, then the arc's total (500). Columns: name, `Dates`, `Days`, `Read`, `Not read`, `Pages`, `Pages a day`. Side stories are called `Side stories`; the row stands right after its volume. Names are links: they close nothing, go to the top and open that thing.

## The page on a tablet (700 to 1000 px; designed at 820)
28 px side padding, band 360 px. The picture as on the laptop with 74 px for names and 112 px at the end, no booklets. The two columns stand under each other. Pressing works as on the phone.

## The page on the phone (700 px and below; designed at 412 × 860)
20 px side padding, headings 24, body 16, meta 14.

1. **The top**, 52 px down: `170` at 84, `Day of your journey` (22), `since 1 Jul 2026` (15).
2. **The picture**: names in 48 px (17), days 44 px tall and about 2.5 px wide, spines 13 × 40 with 11 px numbers, lights 3 px, 32 px at the end for the ring and the next book, without its words. The longest arc's length isn't written beside it; it stands in the opened part. From five arcs on: days 28, spines 32. **Seven arcs fit on one screen** at 412 × 860.
3. **The key** wraps to two lines.
4. **Pressing**: the whole stretch of a volume, spine and days, is one button; so is a stretch of side stories. Arc names are 44 px. No booklets, no tip.
5. **A volume**: name and dates, the enlarged days (70 px tall, 21 per line, about 18 px wide), the facts, the link.
6. **Side stories**: name and dates, **the enlarged days in lilac (42 px tall)**, then the list: name with its dates under it, pages at the right.
7. **An arc**: the bar, and its words as a short list with a colour square each.
8. **The day's window is a bottom sheet** with the same contents. Opened from an enlarged day.
9. **The table**: name with its dates under it, `Days`, `Read`, `Pages`.
10. **Bottom bar**: `Reading` current, the usual `Log`.

At **320 px**: the number is 58 px, everything else follows. Nothing scrolls sideways.

## States (the preview switch)
| State | What shows |
| --- | --- |
| Normal | day 170, logged; Arc 3 open; Volume 7 leans at the end |
| Today not logged yet | day 171, the dotted ring before the next book; `121 days`, today counts as not read |
| A volume open | Volume 5 |
| Side stories open | after Volume 6, 8 of 14 stories |
| A day's window | 13 Aug 2026; on the phone inside Volume 3 |
| Day numbers open | Volume 5, whole journey |
| Everything in numbers | the table open |
| A long break in the middle | 19 days in Arc 3, cut |
| In a long break now | `19 days so far`, then the ring and the next book |
| An arc just started | day 52, Arc 3 on its second day, Volume 4 being read (ember), `2 days so far` |
| Day 1, nothing read | `1`, `It starts today, 1 Jul 2026`; Arc 1 with the ring and Volume 1 leaning; `Nothing read yet`, `Your first session draws the first day.`, `Log reading` (primary). No key, no table |
| Day 600, seven arcs | the lower picture |
| Offline | the banner `You're offline. This is the copy saved on this device.`, `As of 17 Dec 2026, 21:40` under the top. Everything still opens; links to pages not saved behave as elsewhere in the app |
| Loading | `Journey` (hidden h1), skeletons for the number, three lines and the opened part; hidden `Loading…` status |
| Couldn't load | `Couldn't load your journey`, `Check your connection and try again.`, `Try again`, `Error ID: E-4F9RTA`; role alert |

## The address
`/journey`; `?open=arc-2`, `?open=volume-5`, `?open=after-6`; `?day=44` for a window. Opening adds a step, so Back returns to what was open; stepping from day to day replaces the step. His own arc is the plain `/journey`. The folds are not in the address. Tab title `Journey · Re:Zero DB`. Home's day number leads to `/journey`.

## Colours
Tokens only, plus one new set for side-story days:

| Value | Used for |
| --- | --- |
| `heat.steps` (dark `#1D5566` `#1D8C9E` `#22C3D3` `#2EF2FF`; light `#9FDBE2` `#3FB6C4` `#0A8796` `#00606B`) | volume days, the volume part of the bar (step 3) |
| **new, `heatSide.steps`**: dark `#574F86` `#7D6FB4` `#9F8BD8` `#B9A0F0`; light `#CFC4EC` `#A896DA` `#7F69BD` `#5B459C` | side-story days, booklets (step 2 with a step 4 line), the side-story part of the bar (step 3). The brightest dark one is spirit 4 |
| `line` | days not read, breaks |
| `reading` / `readingEdge` | the ember outline of a volume being read, the ember dot |
| raised mixed 18% towards text, 1 px text-2 | the next book, as on Volumes |

- **The shades start at 10, 20 and 35 pages, exactly as in the Daily Log's calendar**, so a day has the same shade on both pages. (The prototype starts the brightest at 30, only because its made-up best day has 34 pages.)
- **The steps are close to each other in lightness for some eyes, so nothing rests on them**: kind is also height, pages are written in the tip, the window, the enlarged days and the table.
- High contrast and Black and white need their own `heatSide` steps; take the greys of `heat` there, height tells the kind. Not drawn.
- The build measures the number and its two lines on the 12 painted scenes.

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Opening, first time in a visit | the number rises (650 ms glide); from 250 ms the days grow from the line, one after the other from the first day to today (300 ms each, about 1.9 s in all, whatever the number of days); each spine and booklet drops 40 px when its first day comes (420 ms spring), lights fade in 150 ms after their day, names and words with their day; at the end the ring fades in and the next book leans over (700 ms spring). What is open rises from 400 ms, its bar grows from the left (600 ms) | everything fades in, 300 ms | none |
| Later in the visit | the page fades in and rises 12 px, 650 ms | fade | none |
| Opening something | the outline fades in, the part rises 12 px (500 ms), the enlarged days grow from the line, 12 ms apart (420 ms) | fade | at once |
| The window / the sheet | from 94% (260 ms) / slides up (420 ms) | fade | none |
| Gliding down to what opened | smooth scroll | jump | jump |
| Folds, tip, stepping | at once | at once | at once |
| Scene, buttons, skeletons | as on the other pages | as there | as there |

Only transform and opacity animate. Nothing waits for the opening: everything can be pressed from the first moment, and a press ends it. The device's reduce-motion setting means Off.

## Access
- **Headings**: one h1, `Day 170 of your journey` (the big number is aria-hidden, the h1 says it). h2: the opened thing, the window's date.
- **The picture is aria-hidden**; over it lie real buttons named `Arc 3, 120 days so far`, `Volume 5, 12 reading days`, `Side stories after Volume 6, 36 reading days`.
- **The days of an arc are one tab stop** on the laptop (a slider named `Days of Arc 3`, its value text `13 Aug, 34 pages`): left and right move a day, up and down a week, Page Up and Page Down 30 days, Home and End to its ends, Enter opens the window.
- **Enlarged days** are buttons: `13 Aug: 34 pages, finished Chapter 3`. They are 18 to 24 px wide; the window's day before and after, and the table, are the other ways.
- **Opening** moves no focus; the opened part is announced (polite) by its heading. The window takes focus and gives it back; the sheet is modal.
- **The table** has a caption, column and row headers, and holds everything the picture shows except single days, which `Day numbers` and the Daily Log have.
- **Never colour alone**: kind is height, the next book leans, today is dotted, what is open has an outline and a heading.
- Focus ember, 2 px, 3 px out.
- **Checked in the prototype**: 15 states at 1280, 820, 412 and 320 px, no sideways page scroll, nothing cut off; every press and the keys above.

## What the server sends ready-made (no maths in the page)
- **The top**: the number and its line as words.
- **Per started arc**: name, dates and lengths as words, whether it is his, its **length on the scale** (breaks cut), and its days: date, day number in both numberings, kind (volume, side stories, both, not read), shade 1–4, **place on the scale**, whether a chapter was finished, the tip's words. The scale's full length for all arcs.
- **Per block** (a volume, or side stories after a volume; the blocks of `03`): id, name, first and last day, place on the scale, spine, being read, words for its button.
- **Breaks**: first and last day, place, length as words (long and short form), whether it is still going on.
- **The end**: whether today is logged, the next volume's number or none.
- **An opened arc**: its words, the bar's pieces (days, percent, words). **A volume**: its words, facts, link, per day the pages, shade and finished parts (short and long form). **Side stories**: its words, the stories in order with dates, days read, pages, being read, link (title rules apply).
- **A day**: the window's words, one block per item, the link into the Daily Log, the days before and after. Sent with the page, so it works offline.
- **Day numbers**: for every arc and block both lists, in both numberings, as ready ranges with their counts.
- **The table's rows.**
- Nothing about a later arc or volume except the next volume's number.

## Where the prototype differs
- **The server is imitated**: sums, dates, breaks, day lists and sentences are worked out in the page. The app does none of this in the page.
- **The days' pages** are made up so that they add up to the brief's weeks, months, volumes and arcs. The stories' names and pages don't match the other pages' samples.
- **The finished chapters** of Volumes 1 to 5 use made-up shares of the pages.
- **Later in a visit** the prototype always plays the full opening. The Motion switch and `Play the opening` replay it.
- Scenes, spines and covers are stand-ins. `Open Volume 5`, the stories and `Show this day in the Daily Log` lead nowhere.
- The browser's Back button isn't wired; the address line above the page shows what it would be.
- **Fonts are embedded** as base64. If the spoiler guard trips on random letters in them, delete the four `@font-face` lines.

## Not settled here
- **More than about ten arcs**: the picture gets taller than a screen. Nothing else changes.
- **An arc of more than about 250 days** makes a phone day about 1 px wide; the shape stays, single days are for the enlarged view.
- **The phone in a browser tab**, High contrast, Black and white: not drawn.

## Files in `journey-prototype/`
- `journey-prototype.html`: the prototype as one HTML file. The switches at the top are for previewing only. Use it for reference; don't copy it as it is.
- `journey-normal-laptop.png`, `journey-normal-phone.png`: day 170, summer evening.
- `journey-volume-open-laptop.png`: Volume 5 open under the picture.
