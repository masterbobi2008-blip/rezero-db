# Volumes: Bobi's picks (28 Dec 2026)

Settled in the Claude desktop app from the brief "Rankings, Volumes and Reading Queue" (27 Dec 2026, phase 44). All 11 questions were drawn in the chat, three options each, on the laptop and the phone. After that came one prototype with a Device switch (laptop, tablet, phone, 320 px), 14 states, a Scene switch (4 scenes), a Theme switch (dark, light) and a Motion switch. It is in Bobi's Claude account and is private: https://claude.ai/artifact/RTGNUyxKqnq9DoqereynZe. All sample data is made up. Volumes above 6 appear only as numbers.

## How it was settled
- **Eleven questions in four rounds.** The brief's question about one list or two for the stories was dropped, because pick 7 answers it.
- **Pick 4 is Bobi's own mix** of two options (see below).
- Bobi said yes to the prototype and to the Claude's choices below, and yes to "adding a story you haven't read also puts it in the queue".
- **Claude Code builds this one pick** (phase 45): laptop, tablet and phone, every state below.
- Where this file and the prototype differ, **this file wins**. The differences are listed near the end.

## Bobi's answers
**A. The overview**
1. **One long shelf is the hero** (A). All 30 volumes on one shelf against the painting; the list follows below, by arc.
2. **Empty places** (C). A volume not reached isn't a book yet, only its number on the shelf. The next one is a plain book leaning against the last one. The one being read is in colour, leans and glows in ember.
3. **The phone: one plank you swipe** (B). The books keep their height, it opens where you are, and a line under it shows how far along you are.
4. **The row: his own mix.** The name, then only the status and the pages under it (from C's simplicity), and B's progress bar while it is being read. No dates, days, pace or stories here; they live on the volume's page.
5. **Only your arc is open** (B). Finished arcs fold to their totals, and everything ahead is one line.

**B. One volume**
6. **It opens under the shelf** (C). The shelf stays, the chosen book is pulled out, and its page takes the place of the list. The books are the way to another volume. Same on the phone.
7. **One line of time** (B). Chapters, and beside them everything after the volume in order: finished, reading, then what the queue has.
8. **A ribbon and one open chapter** (C). The rows only show pages; a pressed chapter opens with its days and pace.
9. **The top is a fact sheet** (A). Cover, name, and each fact with its own label.
10. **A menu on each story** (A). ⋮, then Move, then the volume's number. Adding opens a search.
11. **The next volume is an invitation** (C). One line, one button, and a small field for the pages. Chapters appear once it is started.

## Claude's choices (Bobi saw the list and said ok)
- **Buttons for the volume before and after** (`Volume 5`, `Volume 7`) at the top, because a spine is only 14 to 23 px wide.
- **The shelf is shorter** while a volume is open.
- **On the laptop and tablet the rows of the open arc stand in two columns**, read down the first, then the second.
- **`Arcs 4 to 7` opens into number tiles by arc**, not rows. When a later arc is reached, it leaves this line and gets its own heading.
- **A volume past the next one** shows its number, `Not reached yet`, `Add to queue` (or its place in the queue) and the pages field. Nothing else.
- **The open chapter**: the one being read, or the first in a finished volume. One is always open.
- **A chapter's title** shows once that chapter is started (the server sends it only then).
- **Two chapters can share a day**: the day one ends and the next begins shows on both.
- **Moving** offers the volumes read or being read, and `No volume`.
- **Adding** a story that isn't read yet also puts it in the queue, after this volume's last item. A finished story is only placed.
- **The full opening plays once per visit to the app.**

## The overview on the laptop (above 1000 px; designed at 1280 × 800)
Content column max 1264 px with 40 px side padding; the bars line up with it. `Reading` is the current item in the top bar.

1. **Scene band**, 510 px, as on Side content.
2. **Title**, 40 px under the bar, on the shade: `6 of 30 volumes read` (h1, Alegreya 500, 34), `Volume 7 is next · 1,370 mainline pages read` (18, 500, text-2). Nothing in front of it needs a button.
3. **The shelf**, 22 px under it, centred, arcs 54 px apart, books 2 px apart:
   - **Height**: 264 px for the thickest finished volume, 86% of that for the thinnest, scaled by pages; a volume without pages 95%. **Width: a twelfth of the full height (22 px)**, the proportion of the real spines.
   - **Finished**: the real spine, or the invented one (colour, band, number at the foot).
   - **Being read**: the same, leaning 5° to the left on its foot, with a 2.5 px ember outline (`readingEdge` in Light) and a soft ember glow.
   - **Next**: a plain book (raised mixed 18% towards text, 1 px text-2 line) with its number, leaning 5°. No picture, no colour of its own.
   - **Not reached**: its number in a small tile, 25 × 26, ground fill, 1 px line, standing on the plank.
   - **The plank**: 12 px, the wood tokens (top 3 px, front, dark foot), full width. Under it `Arc 1` … `Arc 7` (14, text-2), each at the start of its books.
   - Every item is a link to its volume, named `Volume 5, finished`. Resting on a book lifts it 6 px.
4. **The arcs**, 22 px under the shelf. Each is a full-width button line, 60 px, 1 px line under it: `Arc 1` (Alegreya 500, 24, text-2; text when open), `1 of 1 read · 198 pages · 9 days` (15, muted), a chevron. Your arc is open; the rest are folded. Then one line `Arcs 4 to 7` `Volumes 10 to 30 · not reached yet`.
   - "Your arc" is the arc of the volume being read, or else of the next one.
   - **Open**: rows in two columns, 40 px apart. **A row** is one link, at least 80 px: cover 40 × 60 (plain when not reached), `Volume 6` (18, 500), then the status dot and `Finished · 256 pages`, `Reading now · 142 of 256 pages`, `Next · 250 pages` (`Next` when the pages aren't known) or `Not reached yet` (15, text-2). Being read: the spirit ribbon, 6 px, under it, at most 420 px wide.
   - **`Arcs 4 to 7` open**: per arc a label (15, text-2) and its tiles (52 × 52, 10 px corners, edge outline, the number in Alegreya 500, 19).
5. 110 px of space at the end. No round Log button.

## One volume on the laptop
1. **Band** 360 px. **First row**, 40 px under the bar: `All volumes` (secondary, back arrow) at the left; `Volume 5` with a left chevron and `Volume 7` with a right one at the right (secondary, 8 px apart). Volume 1 has no "before", Volume 30 no "after".
2. **The shelf**, 14 px under it, books 192 px tall and 16 px wide, no arc labels. **The open volume** stands straight, pulled up 12 px, with a 2 px cyan outline (ember while it is being read) and 5 px of room on each side. A tile gets the same outline.
3. **The top** (9A), 28 px under the plank: cover 150 × 225; `Volume 6` (h1, 34); then the facts in one row, 44 px apart, label 14 muted, value 17, 500: `State` `Finished`, `Read` `3 Oct – 28 Oct 2026`, `Pages` `256`, `Days read` `14`, `Pages a day` `18.3`.
   - **Being read**: `Reading now · 142 of 256 pages` with the ember dot, the ribbon (10 px, at most 520 px), **`Log reading`** (secondary, plus), then `Started`, `Days read`, `Pages a day`, `Pages left`.
4. **Two equal columns**, 56 px apart: Chapters left, After Volume 6 right.
5. **More details**, folded, across the full width.

### Chapters (8C)
- `Chapters` (h2, 24) and `6 parts` (14, muted).
- **The ribbon**: one piece per part, 26 px tall, 6 px corners, 4 px apart, each as wide as its page count (at least 14 px), filled with one spirit colour per piece in order; an unread part shows the track. Inside: `P`, `1`, `2` …, `E` (14, 500; dark on a filled piece, muted on the track). The open part has a 2 px text outline. aria-hidden.
- **A row**: a button, at least 48 px, 1 px line: `Chapter 1` (500) `The Harbour Gate` (text-2), `52 pages` at the right (14, muted). Pressing opens it and closes the other.
- **The open part**: raised, 12 px corners, padding 14 / 16: `Chapter 3` and `p. 119–176` (14, muted); the title (Alegreya 500, 22); `58 pages in 3.2 days · 18.1 a day` (15, text-2); the **day marks**: a mark per day (26 × 26, 8 px corners, 1 px line, 14 px), the finishing day with a text-2 outline and a tick (`19 ✓`), the month after its days (`Oct`).
  - The part being read: the ember dot before its name, `24 of 58 pages · 34 pages to its end`, a 6 px progress line in `#7CC8FF`, the days so far. A part not started: `62 pages`, `Not read yet`, no title.
- `Total: 256 pages in 14 days · 18.3 a day` (500), finished volumes only.
- **No start pages**: plain lines `Chapter 1` `page to fill in`, then `Add the pages they start on to see your days and pace for each part.` and **`Fill in pages`** (secondary). No ribbon, no open part. **No chapters at all**: `No chapters yet`, `Add the parts and the pages they start on.`, `Fill in pages`.

### After Volume 6 (7B)
- `After Volume 6` (h2) and `5 stories` (or `3 in your queue` for a volume not started).
- **The line**: a 2 px line with a 12 px light per story and a 4 px ground ring: text-2 finished, ember reading, hollow in the queue. Rows at least 64 px, 1 px line under each.
- **A row**: the name (500) with, under it (14, muted), `Finished · 11 pages`; `Reading · 142 of 156 pages · done by 18 Dec 2026` (`Reading` in ember, 500); or `In the queue · 8 pages · 2 Jan 2027`. Name and line are one link to the story. Then the score chip (14) and ⋮ (44 × 44, `More for <name>`).
- **Order**: finished in the order they were finished, then reading, then the queue's order. A story stands here **once**.
- **An item typed by hand** has no link, no score and no Move.
- **`Add a story`** (quiet, plus) at the end. **None**: `No side stories after it.`

### The menu, moving and adding (10A)
- ⋮ opens a popover (350 px, raised, 16 px corners, shadow): `Move`, `Open story`, and `Open the queue` for a story that is in it.
- `Move` replaces the menu with `Move The Glass Orchard after volume…`, number tiles 46 × 46 (where it is now has a cyan outline) and `No volume` (quiet).
- A move happens at once: the row leaves, a snackbar says `Moved after Volume 5` (or `Moved to no volume`) with `Undo`; Undo says `Put back`.
- `Add a story` turns into a search in the same place: field `Search your stories`, at most four results at a time, each with its place now (`after Volume 4`, `no volume`) and `Add`; `Cancel` under it. `No story matches "zzz".` Then `Moved after Volume 6`, or `Added after Volume 6` when it had no volume, with `Undo`.
- Escape closes the menu or the search and returns focus to its button.

### More details
A button line (`More details`, `edition, first page, notes`), then label and value pairs: `Edition`, `Pages`, `First text page`, `Notes`, and **`Edit`** (secondary, pencil). A missing fact is left out.

### The slim bar
Once the top has scrolled under the top bar: 60 px, solid ground: a back arrow (`All volumes`), `Volume 6` (17, 500), `Finished` or `Reading now · 142 of 256 pages`, and `Log reading` while reading.

## The next volume, and one not reached
- **Next** (11C): centred, 38 px under the plank: `Volume 7 is next` (h1, 42; phone 30), `#4 in your Reading Queue · planned until 21 Jan 2027` (without pages just `#4 in your Reading Queue`; not in the queue: `Add to queue`, quiet), **`Log reading`** (primary), then `Pages` [92 × 44 field] `if you know them` `Save`. Saved: `250 pages` `Change`. Under it, After Volume 7 with `3 in your queue`, dates only when the pages are known. No Add there, no cover, no chapters.
- **Not reached**: `Volume 19`, `Not reached yet` (or `#12 in your Reading Queue`), `Add to queue` (secondary), the pages field. Nothing that says more exists.

## The page on a tablet (700 to 1000 px; designed at 820)
As the laptop, with 28 px side padding. Overview: books 228 px, arcs 9 px apart, tiles 22 px, band 460. Volume: books 180 px, facts 26 px apart, columns 32 px apart, the popover 320 px.

## The page on the phone (700 px and below; designed at 412 × 860)
20 px side padding. Titles 26, headings 20, body 16, meta 14.

1. **Overview**: the title 52 px down; the shelf (books 276 px, 23 px wide, arcs 16 px apart) runs to both screen edges and **scrolls sideways**, opening so that the volume being read (or the next one) stands at about 60% of the width. The plank stays still under it. 10 px under it **the line**: seven segments as wide as their arcs, 5 px, filled as far as you've read (aria-hidden). Then the arcs, rows in one column.
2. **Volume**: `All` (named `All volumes`), `5`, `7` (named `Volume 5`, `Volume 7`) as 44 px buttons; the shelf at 180 px, scrolled to the open volume; cover 100 × 150 with the name and state beside it (being read: ribbon and `Log reading`); the facts in two columns; then Chapters, After Volume 6, More details.
3. **⋮ and Add a story** open bottom sheets (the list's sheet rules): the story's name with the menu or the tiles; `Add a story after Volume 6` with the search.
4. **Slim bar** 104 px with the safe area: back, `Volume 6`, its state. **Bottom bar**: `Reading` current, the usual `Log`. The snackbar sits 126 px from the bottom.

At **320 px**: the cover is 84 px, tiles and the field's `Save` wrap to a second line. Only the shelf scrolls sideways.

## States (the preview switch)
| State | What shows |
| --- | --- |
| Overview | as above |
| Overview, reading Volume 7 | `Reading Volume 7 · 1,410 mainline pages read`; Volume 7 in colour, leaning, glowing; Volume 8 is the next book; the row has its ribbon |
| A finished volume | Volume 6 |
| The volume being read | Volume 6 at 142 of 256; Chapter 3 open; ember outline on the shelf |
| The next volume | Volume 7 without pages |
| A volume not reached | Volume 8 |
| No chapter pages | Volume 5 |
| No stories after it | Volume 4 |
| Moving a story / Adding a story | the popover and the search (laptop, tablet), the sheets (phone) |
| Changed elsewhere | the list updates by itself and a snackbar says `The Glass Orchard was moved to Volume 5 on another device.` No Undo |
| Loading | `Volumes` (h1), skeletons for the line, six books on the real plank, four rows; hidden `Loading…` status |
| Couldn't load | `Volumes`, then `Couldn't load your volumes`, `Check your connection and try again.`, `Try again`, `Error ID: E-4F9RTA`; role alert |
| Offline | the banner `You're offline. This is the copy saved on this device. You can make changes when you're back.` at the top; `As of 17 Dec 2026, 21:40` under the subtitle (volume: under its state). Unavailable (aria-disabled, 50%, reason as tooltip): Log reading, Move, Add a story, Add to queue, the pages field, Fill in pages, Edit. The shelf, arcs and chapters still work |

**A volume that doesn't exist** (`/volumes/31`): the app's own Page not found.

## The address
`/volumes` and `/volumes/6`. Opening a volume adds a step, so Back returns to the overview with its open arcs and scroll place; going from book to book replaces the step. The open chapter is not in the address. Tab titles `Volumes · Re:Zero DB`, `Volume 6 · Re:Zero DB`. Home's spines and the queue link straight to a volume.

## Colours
Tokens only. The wood tokens for the plank; `reading` and `readingEdge`; the spirits for the ribbons; the seven bands only on score chips. Added by this page:

| Value | Used for | Check |
| --- | --- | --- |
| bandShade, 72%, blurred 22 px, 26 px past the title at the sides, 14 px above and below (320 px: 10 px at the sides) | the shade behind the title | on the prototype's four stand-in skies: Dark title at least 6.97, subtitle 4.97; Light 7.87, 4.98 |
| raised mixed 18% towards text, 1 px text-2 | the next book | decoration; its number is text |
| ember outline 2.5 px, glow at 45% | the book being read | its state is also in its name and its row |
| `#040410` at 22% (Light: white at 55%) | tracks and fields | as on the Story page |

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Overview, first time in a visit | the finished books drop 46 px onto the plank and fade in (500 ms spring, 90 ms apart); from 620 ms the next one (or the one being read) comes in upright 26 px to the right and leans over (700 ms spring); from 700 ms the numbers appear (300 ms, 22 ms apart); from 900 ms the arcs rise 12 px and fade in (650 ms, 60 ms apart) | the shelf and the list fade in, 300 ms | none |
| Later in the visit | the list rises 12 px and fades in; the shelf is there at once | fade | none |
| Opening a volume | the shelf scales from its old size to the new one from its foot (420 ms glide); the book is pulled up 12 px (420 ms spring); the page rises 12 px and fades in part by part (650 ms, 50 ms apart); from 420 ms the ribbon's pieces fill from the left (500 ms, 110 ms apart) | the page fades in, 300 ms | none |
| From book to book | the old book sinks back, the new one is pulled up, the page changes as above; the phone's shelf scrolls to it | fade | at once |
| Back to all volumes | the shelf grows back, the list rises | fade | none |
| Moving, adding | the row fades out, the rest slide up (FLIP, 420 ms); a new row fades in | 300 ms fade | none |
| An arc or More details | opens at once, its content fades in, 200 ms | fade | none |
| A chapter | opens at once, its content fades in, 200 ms | fade | none |
| Slim bar, sheet, popover, snackbar, skeletons, scene, buttons | as on Side content and the Story page | as there | as there |

Only transform and opacity animate. Nothing waits for the opening. The device's reduce-motion setting means Off. A spine pressed on Home may grow into its place here (View Transition), as Home's picks say.

## Access
- **Headings**: one h1 (`6 of 30 volumes read`, `Volume 6`, `Volume 7 is next`). h2: each arc line, Chapters, After Volume 6, More details, message headlines, sheet titles. h3: the open chapter's title.
- **The shelf** is a nav named `The shelf`; each item is a link with its number and state (`Volume 7, next`); the open one has aria-current. On the phone it scrolls with the keyboard focus.
- **Narrow spines**: a spine is 15 to 23 px wide, so the shelf is never the only way: the arc rows and tiles, and the before and after buttons, are at least 44 px. The number tiles' press area reaches 20 px above them.
- **Arc lines, chapters and More details** are buttons with aria-expanded. The ribbon, covers, plank and position line are aria-hidden.
- **Never colour alone**: every state has its word; the finishing day has a tick (`19 October, finished`); reading has the word and the ember dot.
- **Move**: focus goes to the first tile; tiles are named `After Volume 5` and `After Volume 6, where it is now`. After a move focus goes to the next story's ⋮, and the snackbar is announced (polite).
- **Focus** ember, 2 px, 3 px out; scroll-padding clear of the bars. Checked in the prototype: 14 states at 1280, 820, 412 and 320 px, no sideways page scroll, nothing cut off.

## What the server sends ready-made (no maths in the page)
- **Overview**: the title and its line as words; per volume: number, state, pages words (`256 pages`, `142 of 256 pages`), the ribbon's percentage, the cover and spine (or their placeholder kinds, under the cover rule), the spine's height as a share from 86 to 100; per arc: label, its totals line, how many are read, which arc is open; the line for the arcs ahead.
- **One volume**: the facts as label and value; the volumes before and after; the queue's words (`#4 in your Reading Queue`, `planned until 21 Jan 2027`).
- **Chapters**: per part: name, title (only once started), `p. 119–176`, pages, the ribbon width and fill, days and pace words, **its reading days** as dates with the finishing one marked, whether it is the current one; for the current one its two progress lines; the total; whether start pages are missing.
- **After the volume**: one list, in order, each story once: name and link, kind (finished, reading, queued, typed by hand), its line as words, score and band, whether it can move. This joins "read around a volume" with the queue's items after it.
- **Accept**: move a story to a volume or to none (undo is the same call); add a story here (which also makes the queue item when it is unread, in one save); save a volume's pages; add a volume to the queue. Every answer returns the changed list with its words. A change on another device refreshes the open page.
- **Volumes past the next one**: only number, typed pages and queue place. Nothing hidden is sent, not even a count.
- **Search for adding**: the stories you already have, met names only, with where they are now.

## Where the prototype differs
- **Scenes, covers and spines** are stand-ins. The build uses the painted scenes, real covers and real spines (invented ones where there are none).
- **Chapters of Volumes 1 to 5 and 7** are filled in with made-up shares of their pages, without titles. Only Volume 6 has the brief's numbers. Stories after Volumes 1 to 5 are only the ones the sample names.
- **Adding** always says `Moved after Volume 6`; the build uses the two sentences above.
- **Moving and adding** don't slide the rows. Focus after a move goes back to the list, not to the next ⋮.
- **The unit words** of the day marks, focus kept inside the sheet, swiping it closed, and the browser's Back button are not there.
- `Log reading`, `Fill in pages`, `Edit`, `Add to queue`, `Open story`, `Open the queue` do nothing. `Fill in pages` stays a stand-in until the chapter map editor (47).
- **Fonts are embedded** as base64. If the spoiler guard trips on random letters in them, delete the four `@font-face` lines.

## Not settled here
- **An arc shelf wider than the screen**: when many volumes are read, the laptop shelf still fits (30 books need about 1,100 px); the tablet needs about 720 px and fits closely. Measure it with all 30 as books.
- **The phone in a browser tab**, High contrast, Black and white: not drawn.
- **A volume with very many reading days in one chapter**: the day marks wrap.

## Files in `volumes-prototype/`
- `volumes-prototype.html`: the prototype as one HTML file. The switches at the top are for previewing only. Use it for reference; don't copy it as it is.
- `volumes-overview-laptop.png`, `volumes-overview-phone.png`: the overview, summer evening.
- `volumes-being-read-laptop.png`: Volume 6 being read, under the shelf.
