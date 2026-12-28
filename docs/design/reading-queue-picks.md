# Reading Queue: Bobi's picks (28 Dec 2026)

Settled in the Claude desktop app from the brief "Rankings, Volumes and Reading Queue" (27 Dec 2026, phase 44). All 15 questions were drawn in the chat, three options each, on the laptop and the phone. After that came one prototype with a Device switch (laptop, tablet, phone, 320 px), 16 states, a Scene switch (4 scenes), a Theme switch (dark, light) and a Motion switch. It is in Bobi's Claude account and is private: https://claude.ai/artifact/6vKfRraAPQ1xaUwifrik3u. All sample data is made up. Volumes above 6 appear only as numbers.

## How it was settled
- **Fifteen questions in five rounds.** The brief's question 14 (where a new item lands) was dropped, because pick 12 answers it. The numbers below are the ones used in the chat, so there is no 14.
- Bobi said yes to the prototype and to the Claude's choices below, and yes to "moving a volume moves only the book".
- **Claude Code builds this one pick** (phase 43): laptop, tablet and phone, every state below.
- Where this file and the prototype differ, **this file wins**. The differences are listed near the end.

## Bobi's answers
1. **The whole page: the current item is the hero** (A), on the painting. Under it only what's next, and the history at the end.
2. **The forecast: the sentence with a small road under it** (C): today, a light where each item ends, the last day.
3. **The current item: a card with its cover and one button** (A). The rest is behind ⋮.
4. **A plan row: name, pages, date** (C). Pressing it opens the rest and its buttons.
5. **Groups: the book heads its group** (B). Cover, pages and dates; the stories stand beside the book, and the volume has no row of its own.
6. **History: the read books on a small shelf** (B), with how many items each group holds. A pressed book shows them.
7. **Moving on the laptop** (A): a row lifts by its grip, a frame shows where it lands and its new date. An opened row has `Up`, `Down`, `Move to…`.
8. **Moving on the phone: a move mode** (B). The item is lifted and its buttons stay at the foot until `Done`.
9. **Long moves: pick a book** (C). `Next`, `With 6`, `With 7`, `The end`, each with the new date.
10. **What a move changed** (A): rows slide, every changed date gets a small mark, and the marks fade.
11. **The pace** (A): a quiet button in the line under the title opens one small field. The whole page tries it before it is saved.
12. **Adding** (B): a line at the end of every volume. Where you press is where it goes.
13. **The search** (A): one list, your own stories first, then the library, whose stories also join your list as Upcoming.
15. **Unknown pages** (A): a field right in the row. Every page count is changed the same way, by pressing the number.
16. **Little or nothing planned** (B): the page offers the next volume and the best-rated unread stories.

## Claude's choices (Bobi saw the list and said ok)
- **The current item stays on top.** `Up` stops right under it. To read something else first, the current item's own ⋮ has `Move to…`.
- **Moving a volume moves only the book.** The queue is one flat list; a group is whatever follows a volume. Stories stay where they are and may end up after another volume.
- **A volume's heading works like a row**: it opens, drags, moves and is removed the same way.
- **Dragging only from 700 px up.** The phone has the move mode only.
- **The phone's move mode** also has `To a volume`, which swaps the four arrows for the books of pick 9.
- **Marks fade after 6 seconds.** The snackbar with `Undo` stays until the next action.
- **The year** stands only on the first row of a new year and in a volume's dates.
- **The road joins lights that would touch**, and keeps its length while a pace is tried, so the gain is visible.
- **An item without pages isn't counted** in the forecast, and a line under the title says so.
- **Typing by hand** is inside the search; with no match it offers to add what was typed.
- **Offline**, moving works and waits; dates that would change show `–`, because the server works them out.
- **`What's next?`** goes away once something is planned after the current item.
- The road is decoration: everything on it is also in the list.

## The page on the laptop (above 1000 px; designed at 1280 × 800)
Content column max 1264 px with 40 px side padding. `Reading` is the current item in the top bar.

1. **Scene band**, 380 px.
2. **Title**, 40 px under the bar, on the shade: `575 pages left · done by 30 Jan 2027` (h1, Alegreya 500, 34). Under it (18, 500, text-2) `Day 214 of your journey · ` and the pace as a button (text, 1.5 px dashed line under it): `at 13.0 pages a day (measured)`, or `at 20 pages a day (yours)`. With unknown pages a third line (15): `1 item without pages isn't counted`.
3. **The road**, 24 px under it: a 3 px line (text at 65%); lights 13 px (text) where each item ends; today in ember, the last day in cyan, each with a 4 px ring of the ground. Under it (15, 500): `Today`, `Volume 7` / `from 2 Jan`, `Done` / `30 Jan`. A volume's words are left out when they would stand within 12% of a neighbour (phone 30%). Lights nearer than 1.3% (phone 4.6%) become one. aria-hidden.
4. **The current item**, a raised card (18 px corners, padding 20 / 26): cover 84 × 126; `Reading now` with the ember dot (or `Next up` when nothing of it is read); the name (h2, Alegreya 500, 28), a link; the ribbon, 10 px; `142 of 156 pages · about 2 reading days` (15). At the right **`Log reading`** (primary, plus) and ⋮ (`More for <name>`).
   - ⋮: `Open story` (`Open volume`), `Move to…` (the books), `Remove`.
   - Unknown pages: the field instead of the ribbon.
5. **The groups**, 34 px apart: cover 92 × 138, then 28 px, then the group.
   - **The first group** belongs to the volume that is read or being read: `After Volume 6` (h2, 26) `2 stories to go` (14, muted), or `nothing planned`.
   - **A volume still to come**: a plain cover with its number; `Volume 7`, `250 pages` (a button, dashed line), `2 Jan – 21 Jan 2027`. The heading's name opens it.
   - **Items before any volume**: no cover; the heading `Up first`, or the label Bobi typed, with a pencil (`Change the label`) that turns it into a field.
   - **A row**, 58 px: the grip (six dots, muted; press area 24 × 44), the name (500), the score chip (14), `187 pages` (15, a button, dashed line), the date (500, right): `1 Jan 2027`, then `2 Jan`. The whole row opens it; the name is the button. Columns 1fr / 62 / 104 / 150, 16 px apart.
   - **An opened row** (raised, 12 px corners; one at a time): `#46 in your queue · 5.7 reading days · day 212 of your journey` (15), then `Up`, `Down`, `Move to…`, `Open story`, `Remove` (secondary). An item typed by hand has no `Open story`. `Move to…` shows the books under the buttons.
   - **`Add after Volume 6`** (quiet, plus) ends every group.
6. **`Read so far`** (h2, 24) `40 items`: the read books, 64 × 96, 24 px apart on the wooden plank (12 px), under each its number and `5 items`. A pressed book rises 10 px with a cyan outline and shows its items in two columns: a tick, the name (a link), the score chip. No dates. Pressing it again closes it.
7. 110 px of space at the end. No round Log button.

**Slim bar**: once the road has scrolled under the top bar: 60 px, the title's words (17, 500) and `Log reading`.

### Pages (15A)
- **Unknown**: `pages unknown`, and where the date would be a field (70 × 44), `pages`, `Save` (quiet). Enter saves; the row gets its date.
- **Changing**: pressing `187 pages` puts the same field there with the number in it. It takes the story's whole count; for a story already begun it says `pages in all`. Escape puts it back. Snackbar `Saved`, `Undo`.

### The books (9C)
Tiles 60 × 86, 12 px apart, word and date under each (14): `Next` (dashed, arrow to a line), a book per group `With 6`, `The end`. The place it has now is unavailable and says `now`. Under them `With a volume means after its last story.` One press moves it. The current item's own list has no `Next`.

### Dragging (7A)
- Pressing the grip closes any opened row. The row lifts (raised mixed 12% towards text, 1.5 px cyan line, shadow, turned 0.6°) and shows its new date. Its old place closes.
- **The frame** (52 px, dashed cyan) stands where it would land: `Lands here · done by 7 Jan`. The page scrolls by itself near its top and bottom edges. Escape puts it back.

### What changed (10A)
- Under every changed date (14, 500): `↑ 21 days earlier` (action) or `↓ 5 days later` (text-2); in a volume's heading after its dates. The moved row has a cyan outline that fades.
- Snackbar `Moved after The Lantern Keeper's Long Night` with `Undo`; Undo says `Put back`. Removing: `Removed A Map Without Names`. Adding: `Added after Volume 6`, or `Added after Volume 6, and to your list as Upcoming`.

### The pace (11A)
A small window under the road (440 px, raised, shadow): `Pages a day` [field 92 × 48], a line that follows what is typed (`Done 16 days earlier. Leave it empty to use your measured 13.0.`), **`Save 20 a day`** and `Back to 13.0`. Meanwhile the title, road, rows and `trying 20 pages a day` all show the tried plan; nothing is saved.
- Empty: **`Use 13.0`**. Not a number above 0: `Type a number above 0.`, saving unavailable. One decimal at most. Escape or `Back to…` drops it.
- Saved: `Saved. Planning with 20 pages a day`, or `Planning with your measured 13.0`.

### Adding (12B, 13A)
- The line turns into a raised panel in the same place: a search field `A story, or a volume's number`, then `Volumes` (only when a number is typed), **`Your stories`** (at most 4, best rated first), **`From the library`** `also joins your list` (at most 3; `Arc 3 · 31 pages · Machine translation`), each row with `Add`. At the end `Type something by hand` and `Cancel`.
- What is already in the queue isn't offered. Library stories not reached yet aren't offered either: they give the same `No match for "…".` as a title that doesn't exist.
- **By hand**: `Name`, `Pages` (`if known`), `Add after Volume 6`, `Back to search`. After no match: `Add "…" by hand` with the name filled in.
- A new item lands at the end of that group and takes the focus. A volume starts its own group there.

## The page on a tablet (700 to 1000 px; designed at 820)
As the laptop, with 28 px side padding. Row columns 1fr / 58 / 92 / 128, 10 px apart. Suggestions stand under each other. Grips work with a finger (`touch-action: none` on the grip only).

## The page on the phone (700 px and below; designed at 412 × 860)
20 px side padding. Title 26, headings 20, body 16, meta 14. Band 390 px.

1. Title 52 px down, the line, the road.
2. **The card**: cover 64 × 96, ⋮ in its corner, `Log reading` under the pages.
3. **Groups**: cover 48 × 72, 14 px beside it. A row is at least 66 px: the name with its pages under it, the date at the right, no grip and no chip. An opened row shows the chip in its line, then **`Move`**, `Open`, `Remove`.
4. **The move mode** (8B): the item is lifted; the foot (over the bottom bar, raised, 20 px corners) has `Moving A Map Without Names · #46 · 28 Jan`, four arrows (`Next, after the one you're reading`, `Up`, `Down`, `To the end`), then `Put back`, `To a volume` (then `Steps`), `Done`. Each press moves it at once with the marks, and the page keeps it in view. `Done` closes with the snackbar and `Undo` for the whole move.
5. **The pace** opens as a card under the road and pushes the page down, so title and road stay in view.
6. **Adding** opens a sheet: `Add after Volume 6`.
7. **Read so far**: books 46 × 69, their items in one column.
8. **Slim bar** 104 px with the safe area, words only. **Bottom bar**: `Reading` current, the usual `Log`. The snackbar sits 126 px from the bottom.

At **320 px**: covers 34 × 51 in the groups, books 39 × 60; the pace goes to a second line; the word `pages` beside a field is left out (it stays in its label).

## States (the preview switch)
| State | What shows |
| --- | --- |
| Normal | as above |
| Almost everything read | `14 pages left · done by 18 Dec 2026`; the card; **`What's next?`** (h2) with three cards (name, `64 pages` or `the next volume`, chip, `Add`), `Add something else`, the shelf with `45 items` |
| Empty | `What do you want to read first?`, `Pick one, or search for something else.`, the three cards, `Add to queue`. The shelf only when something is read. No road, no pace |
| Unknown pages | The Ferryman's Almanac with its field; the line under the title |
| While dragging | the lifted row and the frame (the phone: its move mode) |
| Moving an item | the opened row with the books (the phone: its move mode) |
| After a move | marks, outline, snackbar |
| Adding / No match | the panel (laptop, tablet), the sheet (phone) |
| Trying a pace / My own pace | 20 pages a day: `575 pages left · done by 14 Jan 2027`, `Day 198` |
| Removed | the row is gone, dates move up, snackbar with Undo |
| Changed elsewhere | the list updates by itself with marks; `The Quiet Festival was moved on another device.` No Undo |
| Loading | `Reading Queue` (h1), skeletons for the line, the road, the card, one group; hidden `Loading…` status |
| Couldn't load | `Reading Queue`, then `Couldn't load your queue`, `Check your connection and try again.`, `Try again`, `Error ID: E-4F9RTA`; role alert |
| Offline | the banner `You're offline. This is the copy saved on this device. You can still move things, and the rest works again when you're back.`; `As of 17 Dec 2026, 21:40`. Moving works: `Waiting to send` (clock) under the name, `–` for every date that would change, `Lands here` without a date, the title and road stay as saved. Unavailable (aria-disabled, 50%, reason as tooltip): Log reading, the pace, page counts, adding, Remove |

**When the current item is finished**, the next one takes its place in the card, and the finished one goes to the shelf. **`Remove finished` does not exist.**

## The address
`/queue`, and `/queue?open=a-map-without-names` with an opened row (replaces the step). The move mode, the search and a tried pace are not in it. Tab title `Done by 30 Jan 2027 · Reading Queue · Re:Zero DB`; empty, loading or not loaded: `Reading Queue · Re:Zero DB`.

## Colours
Tokens only. Added by this page:

| Value | Used for | Check |
| --- | --- | --- |
| bandShade, 72%, blurred 22 px, 26 px past the title at the sides | the shade behind the title | on the prototype's four stand-in skies: Dark title at least 7.00, line 7.05, As of 6.51; Light 8.40, 6.33, 6.41 |
| bandShade, 72%, blurred 7 px | behind each word of the road | at least 13.9 Dark, 11.9 Light |
| text at 65% | the road's line; at 26% the part a tried pace saves | decoration |
| action-deep at 30% (Light: action at 10%), dashed action | the landing frame | its words are text |
| raised mixed 12% towards text | the lifted row, the cover of a volume to come (14%) | its words are text |

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Opening (once per visit) | the road draws from the left (900 ms glide, from 100 ms); its lights pop one by one (420 ms spring, from 200 ms, 120 ms apart); its words fade in; the card rises 12 px and fades in (650 ms, from 200 ms); its ribbon fills (700 ms, from 500 ms); the groups and the shelf follow (650 ms, from 420 ms, 80 ms apart) | everything fades in, 300 ms | none |
| Later in the visit | the page rises 12 px and fades in | fade | none |
| Moving, removing, adding, a tried pace | rows slide to their places (FLIP, 420 ms glide), the road's lights slide too; a new row fades in | 300 ms fade | at once |
| Marks | fade out over 600 ms after 6 s; the outline fades with them | the same | disappear after 6 s |
| Dragging | the row follows the pointer; the others slide out of its way | the others jump | the same as Reduced |
| Opening a row, a book, the panel | opens at once, what is under it slides (420 ms) | fade | none |
| Slim bar, sheet, menu, snackbar, skeletons, scene, buttons | as on Side content and the Story page | as there | as there |

Only transform and opacity animate. Nothing waits for the opening. The device's reduce-motion setting means Off.

## Access
- **Headings**: one h1 (the forecast). h2: the current item, each group, What's next?, Read so far, message headlines, sheet titles. h3: the parts of the search.
- **Rows** are list items; the name is a button with aria-expanded. A page count is named `187 pages of The Lantern Keeper's Long Night, change`.
- **Everything a drag does, buttons do**: `Move A Map Without Names up`, `Down`, `Move to…`. The grip is aria-hidden and not in the tab order.
- **Announced** (polite): `Moved after The Lantern Keeper's Long Night. Done by 7 Jan. 3 other dates changed.`; the tried pace's line; no match; removed, added, saved.
- **Focus**: after a move it stays on the button pressed (at the end of the list on the one still available); after removing it goes to the next item; after adding to the new one; `Done` to the item; Escape closes what is open and returns to its button.
- **Never colour alone**: marks have an arrow and words; waiting has a clock and words; the open book has aria-expanded and rises.
- **Targets** are at least 44 px. Names, page counts and the pace have a press area of 44 px around smaller text.
- **Focus** ember, 2 px, 3 px out; scroll-padding clear of the bars. Checked in the prototype: 16 states at 1280, 820, 412 and 320 px, no sideways page scroll, nothing cut off.

## What the server sends ready-made (no maths in the page)
- **The forecast**: the title's words, the day, the pace's words, the not-counted line; the road as a list of places from 0 to 100 with their words.
- **The current item**: link, cover, `Reading now` or `Next up`, its pages words, the ribbon's percentage.
- **The groups**: heading, its meta words, cover kind (under the cover rule), what the group belongs to; per item: name, link or none, score and band, pages words, date words (with the year where it belongs), the opened line's words, what can be done with it.
- **The places for one item**, asked when a drag, `Move to…` or the phone's mode begins: for every possible place its date words and what it comes after, so the frame and the books need no maths.
- **A tried pace**: the whole page's words for that pace, plus the `16 days earlier` line; nothing saved. Asked 200 ms after the last key.
- **History**: the books with their counts at once; a book's items when it is pressed.
- **The search**: own stories, library stories (reached ones only; nothing about the others, not even a count), volumes by number.
- **Accept**: move an item to a place, with the list's version; add a volume, a story, a library story (the entry and the queue item in one save) or a typed item after a group; change pages; change a group's label; remove; restore with everything it had (Undo); save or clear the pace. Every answer returns the changed page with, per item, by how many days its date moved.
- **An old version** (the list changed elsewhere): the answer is the new list and the change is not made; the page says `The queue changed on another device. Try again.`
- **Offline moves** are kept in order with the version they started from and sent when back. One that no longer fits is dropped with `Couldn't move A Map Without Names, the queue changed meanwhile.`

## Where the prototype differs
- **It calculates by itself**; the build shows the server's words. Its measured pace is 2,214 pages in 170 days.
- **Scenes, covers and the shelf's books** are stand-ins. The build uses the painted scenes and real covers. Most finished titles in the shelf are made up for the prototype.
- **`Up first` and its label** aren't in it, because the sample queue starts after Volume 6.
- **Announcements** say only the snackbar's words. The mark on a removed or added item's neighbours works the same as for a move.
- **At `Up`'s end** focus stays on the button that became unavailable; the build moves it to `Down`.
- **Offline moves are never sent** there, and two devices never clash.
- `Log reading`, `Open story` and the links do nothing. Swiping the sheet closed, focus kept inside it, and the browser's Back button are not there.
- **Fonts are embedded** as base64. If the spoiler guard trips on random letters in them, delete the `@font-face` lines.

## Not settled here
- **Ranges and the pace slider** come in phase 83.
- **More than about 12 books on the shelf** (phone: 6): the shelf wraps to a second plank. Look at it when it happens.
- **High contrast, Black and white, the phone in a browser tab**: not drawn.

## Files in `reading-queue-prototype/`
- `reading-queue-prototype.html`: the prototype as one HTML file. The switches at the top are for previewing only. Use it for reference; don't copy it as it is.
- `reading-queue-normal-laptop.png`, `reading-queue-normal-phone.png`: the normal page, summer evening.
- `reading-queue-dragging-laptop.png`: a story lifted, with the place where it lands.
