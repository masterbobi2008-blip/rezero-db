# Stats: Bobi's picks (28 Dec 2026)

Settled in the Claude desktop app from the brief "Chapter map editor, Journey and Stats" (28 Dec 2026, phase 51). All 17 questions were drawn in the chat, three options each, on the laptop and the phone. After that came one quick round and one prototype with a Device switch (laptop, tablet, phone, 320 px), 19 states, a Scene switch (4 scenes), a Theme switch (dark, light) and a Motion switch. It is in Bobi's Claude account and is private: https://claude.ai/artifact/16hJAytSFsJP5DkmTPUNQd. All sample data is made up. Volumes above 6 appear only as numbers.

## How it was settled
- **Seventeen questions in five rounds**, then fourteen small ones in one go, then the prototype. Bobi said ok to it without changes.
- Where this file and the prototype differ, **this file wins**. The differences are listed near the end.
- Phase 52 builds it. Personal records and the year switch are phase 84.

## Bobi's answers
**A. The page**
1. **One stage, three charts** (C). One large chart; three buttons change what it shows. The figures stay under it.
2. **One big number at the top** (B), as large as the day number on Journey.
3. **The three buttons are small pictures of their own charts** (B). They never move.
4. **The same four figures everywhere** (A): days, reading days, pages, pages per reading day. He knows that three of them also stand at the top, and kept it.

**B. The weeks**
5. **A plain bar per week** (A). The first and the current part week look lighter.
6. **A pressed week opens into its seven days** (B), beside the chart on the laptop, under it on the phone.
9. **A long journey: the newest 26 weeks, with a small strip of everything under them** (B). A frame on the strip moves to older weeks.

**C. The total**
7. **The books stand on a shelf under the line** (B), each on the day it was finished, **without the dots**: no ring on the line, and a plain thin thread up to it, not a dotted one.
8. **Its own ruler** (C): a point at the end of each month with the total written there. A pressed week isn't carried over.

**D. The scores**
10. **Rows, best on top** (B), in the order of Rankings.
11. **A pressed group lists its stories next to the chart** (B), in the same place as a week's days.

**E. The rest**
12. **A switch above the chart: Everything, Volumes, Side stories** (C). One colour at a time, for the weeks and the total.
13. **The smaller facts are behind a line you open** (A), `More stats`.
14. **As small panels** (B).
15. **The best three stories still to read, with covers** (B), and a link to all of them.
16. **Chart or table: a small switch in the corner of the chart** (B). It holds for all three charts.
17. **The weeks rise one after the other** (A).

## The quick round (all yes)
1. The page always opens on Weeks, nothing pressed, `More stats` closed.
2. The best week has its number above the bar. A tie: the earliest.
3. A week without pages keeps its place, with a short flat line.
4. Pressing an open week again closes it. Left and right move to the week before and after.
5. On the phone an opened week or group stands between the chart and the four figures.
6. The switch also works on the total. With Side stories the books leave the shelf.
7. On Scores the switch isn't there: only side stories have scores.
8. The four figures always count everything, whatever the switch says.
9. A pressed book: `Volume 4` `finished 1 Sep 2026, at 976 pages` and a link to its page.
10. A pressed month: `August` `477 pages, 946 in all`. The last one, when the month isn't over: `December so far` `234 pages, 2,214 in all`.
11. `1 story without a score` under the rows leads to it.
12. Chart or table is remembered on the device.
13. The strip appears only after 26 weeks.
14. Many books: they stand thinner, and only every fifth has its number.

## Claude's choices (Bobi saw the list and said ok)
1. **An opened week has buttons for the week before and after**, because the bars are narrow to press on the phone.
2. **In the table the switch goes away**: the table has all three side by side.
3. **Each small panel has a little arrow**, so it is seen to lead somewhere.
4. **Resting the mouse on a bar** (laptop) shows its pages and dates.
5. **A young journey doesn't stretch**: the weeks never take more room than 12 weeks would, and the total never more than 60 days would.

## The page on the laptop (above 1000 px; designed at 1280 × 800)
Content column max 1264 px with 40 px side padding, 28 px under the top bar. `Reading` is the current item in the top bar.

1. **Scene band**, 360 px, as on Journey.
2. **The top**, on the shade: `2,214` (Bodoni Moda 500, 120), beside it on two lines `pages read` / `in 170 days` (Alegreya 500, 28), 20 px apart, bottoms aligned. The h1 reads `2,214 pages read in 170 days`. 16 px under it `13.0 pages a day, 19.3 per reading day` (18, 500, text-2).
3. **The three buttons**, 28 px under it, three equal columns, 16 px apart: raised, 1 px line, 12 px corners, padding 12 / 16. `Pages per week`, `Total pages`, `Scores` (17, 500), at the right (15, muted) `145 best week`, `2,214 so far`, `5.85 average`; under them the chart as a 42 px drawing without words: all weeks as bars, the line, the seven rows. The chosen one has a 2 px cyan outline.
4. **The head of the stage**, 26 px under them, at least 46 px: the chart's title (h2, 18, 500, sans) at the left; at the right the switch `Everything` `Volumes` `Side stories` and the icon switch chart / table (both 44 px, 1 px edge outline, 12 px corners; the chosen part has the primary button's fill).
5. **The chart** (below).
6. **The four figures**, 26 px under it, over a 1 px line, four equal columns: value (Alegreya 500, 34), label (15, muted): `170` `days so far`; `115` `reading days, 55 rest days`; `2,214` `pages`; `19.3` `pages per reading day`.
7. **`More stats`**, a fold line of 56 px with a chevron.
8. 110 px of space at the end. No round Log button, no slim bar.

### Titles over the chart
| Chart | Everything | Volumes / Side stories |
| --- | --- | --- |
| Weeks | `Pages per week` | `Pages of volumes per week`, `Pages of side stories per week` |
| Weeks, more than 26 | `Pages per week, last 26 weeks`; moved: `Pages per week, 23 Aug 2027 – 20 Feb 2028` | the same with `of volumes`, `of side stories` |
| Total | `Total pages at the end of each month` | `Total pages of volumes at the end of each month`, … |
| Scores | `Scores of the side stories`, and `26 scored` (text-2) beside the icon switch | – |

### Weeks (5A, 6B, 9B)
- 240 px tall (210 with the strip), the scale in a 34 px column at the left (14, muted), up to three grid lines. The scale's step is one of 5, 10, 20, 25, 50, 100, 200…; the tallest week almost fills the height. **The scale stays the same when the switch changes**, so the three can be compared.
- **A bar** takes 72% of its week's room, at most 46 px, 4 px top corners. **Part weeks** (fewer than 7 counted days): 45% fill with a thin outline. **No pages**: a flat line, 2 px, edge.
- **Months** under the axis (14, muted), at the first week whose Monday is in the month; a label without room is left out. With the strip: the year under January and under the first label.
- **The best week's number** (15, 500) above its bar; it follows the switch.
- **Pressing** anywhere in a week's column opens it: its bar in cyan, the others at 42%. The chart gets narrower (412 px less), the panel stands at the right.
- **The panel**, 372 px, raised, 16 px corners: `3 Aug – 9 Aug 2026` (h3, 20), week before, week after, close (44 px each); `145 pages, 6 reading days` (current week: `73 pages so far, 4 reading days`); seven columns Mon to Sun, pages above each (15, 500), the tallest 86 px for his best day ever, a rest day `rest` over a flat line, a day before day 1 or after today empty; then a line per source: `Volume 4` `59 pages`, `Side stories` `47 pages`; the link `Open in the Daily Log`. With the switch on Volumes or Side stories the panel counts only those.
- **The tip**: `106 pages` `17 Aug – 23 Aug 2026`; the current week adds `, so far`; `No pages`.

### The strip (9B)
From the 27th week. `All 90 weeks` (14, muted), then every week as a thin bar, 52 px, those outside the frame at 45%, and the frame (2 px cyan, 8 px corners) over 26 weeks. Drag the frame, or press anywhere to centre it there. An opened week that leaves the window closes. Opening a week outside it moves the window.

### Total (7B, 8C)
- The line, 240 px tall, 2.5 px: `#7CC8FF` in Dark, action in Light; lilac with Side stories. It ends at today. The whole journey always fits. The scale stays the same when the switch changes.
- **A point at the end of each month and one at today**: 9 px ring, ground fill, 2 px text line; its total above it (15, 500). Under the axis `end of Jul` … `today`. When the months get close (under 90 px) only `Jul`; under 64 px only every second, third, sixth or twelfth is written, the points stay but smaller, and the year stands under January and the first label.
- **The shelf**, 30 px under the axis: each finished volume's spine, 30 × 60, on its finishing day, number on it, a 1 px thread (edge) up to the line. The plank in the wood tokens. Real spines small, as on Journey. **When books come closer than 21 px**, all of them get as thin as they must (at least 5 px), lose their numbers, and every fifth has its number under the plank.
- **The line under it**, at least 48 px, holds what was pressed: `Volume 4` `finished 1 Sep 2026, at 976 pages` `Open Volume 4`, or a month. Before that, muted: `Press a month or a book to read it here.` (Side stories: `Press a month to read it here.`)
- A pressed book has a 2 px cyan outline and a cyan thread; a pressed month a filled cyan point. One at a time; pressing it again clears it. The number at a book is always the whole total, volumes and side stories.

### Scores (10B, 11B)
- Seven rows of 44 px: `9–10` … `0–1.99` (17, text-2) in 72 px, the bar (28 px, 6 px corners, the band's colour, bandOutline in Light), the count (500). The longest fills the width. An empty group shows `0` and can't be pressed.
- Under them the link `1 story without a score`, only when there is one.
- **Pressing** a group: it gets a 2 px text outline, the others 38%; the panel: `6 to 7.99` (h3), close, `6 stories`, then each story as one link of at least 44 px, score chip and name, best first; at most eight, then `All 19 in Rankings`; else `Open in Rankings`. The link opens Rankings at that group's heading.

### As a table (16B)
- **Weeks**, newest first: `Week`, `Volumes`, `Side stories`, `Total` (500). The current one `14 Dec – 17 Dec 2026, so far`. More than 12 rows: ten, then `Show all 25 weeks`.
- **Total**, newest first: `Month`, `Volumes`, `Side stories` (pages in the month), `In all by the end`. `December 2026, so far`.
- **Scores**: `Score`, `Stories`, with `Without a score` as the last row.

### More stats (13A, 14B, 15B)
- **Six panels**, three columns, 14 px apart, raised, 14 px corners: value (Alegreya 500, 30), words (text-2), a small arrow at the top right. Each is one link:

| Panel | Leads to |
| --- | --- |
| `11` `stories still to read` | Side content, Upcoming and Reading |
| `609` `side-story pages still to read` | the same |
| `844` `side-story pages read, 58 %` | Side content, all |
| `10.8` `days per volume, on average` | Volumes |
| `5.35` `average score of completed stories` | Rankings, Completed |
| `6.91` `average score of stories still to read` | Rankings, Upcoming and Reading |

- **By status**, one line of links with the app's status icons: `14 Completed` `9 Upcoming` `2 Reading` `2 Bypassed` `0 Dropped`.
- **`Best stories still to read`** (h3, 22): three panels, cover 76 × 114, name (Alegreya 500, 20), score chip, status (15, muted). By score, then uncapped. Then the link `All 11 in Rankings` (it counts the scored ones). Fewer than three: as many as there are.

## The page on a tablet (700 to 1000 px; designed at 820)
As the laptop, 28 px side padding. The buttons have no number at the right. An opened week or group stands under the chart, full width. Covers 58 px. No tip.

## The page on the phone (700 px and below; designed at 412 × 860)
20 px side padding, body 16.

1. **The top**, 52 px down: `2,214` at 80, the words at 22, the pace at 16.
2. **The buttons**: `Weeks`, `Total`, `Scores` (15), 8 px apart, drawings 30 px.
3. **The head**: title (17) and the icon switch in one row, the switch under it over the full width.
4. **Weeks** 200 px tall; a week is about 13 px wide and its button is the whole column. The panel under the chart.
5. **Total** 210 px; `Jul`, `Aug` … without `end of` and `today`; spines 22 × 54; the pressed line at least 72 px.
6. **Scores**: rows of 44 px.
7. **Figures** and **panels** in two columns; the three stories in one, covers 58 px.
8. **Tables**: `Week`, `Volumes`, `Side`, `Total`; dates without the year until the journey is longer than 26 weeks.
9. Opening something scrolls just far enough to show it above the bottom bar.

At **320 px**: the number is 64 px, the words 18. Nothing scrolls sideways.

## States (the preview switch)
| State | What shows |
| --- | --- |
| Normal | day 170, Weeks |
| A week open | 3 Aug – 9 Aug 2026 |
| Only side stories | the switch on Side stories, lilac bars |
| Total pages, A book pressed, A month pressed | Volume 4; August |
| Scores, A score group open | 6 to 7.99 |
| A chart as a table | the weeks |
| More stats open | as above |
| Week 90, its total, its scores | 626 days, 28 volumes, 90 stories; the strip, thin books on the phone, every second month written on the laptop |
| No scored stories | Scores: `No scores yet`, `Score a side story and it shows up here.`, `Open Side content` (secondary). More stats without the two averages and the three stories |
| One volume only | 14 days, 3 weeks at the left |
| Day 1, nothing logged | `0` `pages so far, on day 1`, `The journey starts today, 1 Jul 2026`, `Log reading` (primary); empty charts with one dotted week and `Your first session draws the first bar.` (total: `the first line`); figures `1 day so far`, `0 reading days, 1 rest day`, `0`, `–`; no switches, no More stats |
| Offline | `You're offline. This is the copy saved on this device.`, `As of 17 Dec 2026, 21:40`. Everything still opens |
| Loading | skeletons for the top, the buttons, the chart and the figures; hidden h1 `Stats` and `Loading…` |
| Couldn't load | `Couldn't load your stats`, `Check your connection and try again.`, `Try again`, `Error ID: E-7K2MQD`; role alert |

## The address
`/stats`; `?chart=total`, `?chart=scores`; `&show=volumes`, `&show=side-stories`; `?week=2026-08-03` (its Monday); `&from=2027-08-23` for a moved window; `&volume=4`, `&month=2026-08`, `&group=6-7.99`; `&more=open`. Changing the chart adds a step; the rest replaces it. Tab title `Stats · Re:Zero DB`. The way in: a plain link `Stats` on the Reading page, beside the others.

## Colours
Tokens only.

| Value | Used for |
| --- | --- |
| `heat` step 2 `#1D8C9E` (Light: step 3 `#0A8796`) | bars of everything and of volumes, the days in the panel |
| `heatSide` step 3 `#9F8BD8` (Light `#7F69BD`), new with Journey | bars and line of side stories only |
| action | the open bar, the chosen button, the pressed book and month, the frame, links |
| `#7CC8FF` (spirit 5), Light: action | the total line |
| the seven bands, `bandOutline` in Light | the rows and chips only |
| wood | the plank |

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Opening, first time in a visit | the top rises 12 px (450 ms), the three buttons after it (50 ms apart); the bars grow from the line, 420 ms each, one after the other, one second in all whatever their number; the best week's number at the end | everything fades in, 300 ms | none |
| Later in the visit | the page fades in and rises, as elsewhere; the bars don't grow again | fade | none |
| Changing chart or switch | bars grow as above; the total draws itself from left to right (900 ms), its books drop 26 px as it passes (380 ms spring); rows grow from the left (480 ms, 55 ms apart); a table fades in | the chart fades in | at once |
| Opening a week or group | the panel rises 12 px (320 ms), its days grow (25 ms apart) | fade | none |
| More stats | its panels rise, 30 ms apart | fade | none |
| Scrolling to what opened | smooth | jump | jump |
| The frame on the strip | follows the finger | the same | the same |

Only transform and opacity animate. Nothing waits for the opening. The device's reduce-motion setting means Off.

## Access
- **One h1** (the sentence). h2: the chart's title. h3: the panel, the best stories.
- **The three buttons are tabs** (`tablist`): left and right change the chart.
- **Drawings are aria-hidden**; over them lie real buttons: `3 Aug – 9 Aug 2026: 145 pages`, `August: 477 pages, 946 in all`, `Volume 4, finished 1 Sep 2026, at 976 pages`, `6 to 7.99: 6 stories`, with aria-pressed. The weeks, the months and the books are **one tab stop each**; left, right, Home and End move inside. With a week open, the arrows open the next one.
- **The strip's frame is a slider** named `Weeks shown`, its value text the dates; an arrow moves four weeks, Home and End to the ends.
- **Escape** closes the panel or clears what was pressed; focus goes back to its bar, row, book or month.
- **The seven days** are one image with a label naming each day.
- **The table** has a caption and column and row headers, and holds everything the charts show; the days of a week are in the Daily Log.
- **Never colour alone**: the switch and the title name what is counted; groups have their range; part weeks are said in words in the panel, the tip and the table.
- Focus ember, 2 px, 3 px out.
- **Checked in the prototype**: 19 states at 1280, 820, 412 and 320 px, no sideways page scroll, nothing cut off, no labels over each other, 44 px targets except the bars, books and months, which have the buttons, the arrows and the table as other ways.

## What the server sends ready-made (no maths in the page)
- **The top**: the number, both lines and the pace as words. **The four figures** as values and words.
- **Per week**: Monday, first and last counted day, dates as words, pages in all, of volumes and of side stories, part week or not, current or not, its height as a share of the scale for each of the three, the button's and tip's words; its seven days (pages for each of the three, rest, not counted, height); its sources with their pages; the Daily Log link.
- **The scale of the weeks and of the total**: grid values and places. **The best week** for each of the three.
- **The total**: for each of the three the line's points (day place and height), the months (place, height, total, words), the finished volumes (number, day place, total then, words, link, spine).
- **Scores**: seven groups with range, words, count, share and their stories (id, name by the title rules, score, band); how many have no score and the link; the average.
- **The tables' rows. More stats**: the six facts, the status counts, the three stories (id, name, cover by the cover rule, score, status), all with their links.
- All of it in one answer, so it works offline and the switches are instant. Which month labels fit, how thin the books are and which weeks are in the window is layout and stays in the page.
- Rules: `docs/spec/03-rules-and-maths.md`, "Weeks", "Daily stats", "Home and Stats". Only the Current version counts for scores. Nothing of the story library counts. Nothing about a volume not reached.

## Where the prototype differs
- **The server is imitated**: sums, dates, scales and sentences are worked out in the page. The app does none of this in the page.
- **The days' pages, week 26 on, the 64 extra stories and the facts of "One volume only" and "Week 90"** are made up.
- **Later in a visit** the prototype always plays the full opening. Chart or table isn't remembered between states.
- Scenes, spines and covers are stand-ins. Links lead nowhere. The browser's Back button isn't wired; the address line above the page shows what it would be.
- **Fonts are embedded** as base64. If the spoiler guard trips on random letters in them, delete the four `@font-face` lines.

## Not settled here
- **The number above the best week in a journey that is moved to older weeks** only shows when that week is in the window.
- **The phone in a browser tab**, High contrast, Black and white, 200% zoom, the 12 painted scenes: not drawn or measured.
- **Where the Daily Log opens** from a week: suggested, the week's last reading day in its calendar.

## Files in `stats-prototype/`
- `stats-prototype.html`: the prototype as one HTML file. The switches at the top are for previewing only. Use it for reference; don't copy it as it is.
- `stats-normal-laptop.png`, `stats-normal-phone.png`: day 170, summer evening.
- `stats-week-open-laptop.png`: a week open beside the chart.
- `stats-total-book-pressed-laptop.png`: the total with Volume 4 pressed.
