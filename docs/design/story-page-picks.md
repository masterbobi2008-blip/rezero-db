# Story page: Bobi's picks (24 Dec 2026)

Settled in the Claude desktop app from the brief "Story page: design brief" (Claude Code, 24 Dec 2026, phase 33). All 22 questions were drawn in the chat, three options each, on the laptop and the phone (the tablet for question 21). After that came one design canvas with a Device switch (laptop, tablet, phone, and a 320 px phone), 30 states, a Scene switch (4 scenes), a Theme switch (dark, light) and a Motion switch. The canvas is in Bobi's Claude account and is private: https://claude.ai/artifact/4cNYgmQoYWoJ4LnBPPmcEu. All sample data is made up, and nothing comes from a volume above 6.

## How it was settled
- **Questions in five rounds.** Two answers were adjusted in the chat: 10B (each piece's width follows its page count) and 15 (people as chips, places with the pin from 15C).
- **Claude Code builds this one pick** in the app: laptop, tablet and phone, every state below, with the made-up data. Phase 34 wires it to the server.
- Where this file and the prototype differ, **this file wins**. The differences are listed near the end.
- What the Side content list already settled was not asked again: the scene band and shade, the backing behind controls on the band, secondary buttons in headers, open sections on the deck, sheets on the phone and popovers on the laptop, `As of …` offline, Undo on a snackbar.

## Bobi's answers
**A. The top and the layout**
1. **A centred title page** (C). Title, detail line, then status, score and tag on one line, the uncapped note, then Log reading and Edit, all centred on the band. Band 460 px on the laptop, 430 on the tablet, 396 on the phone, and taller when a long title needs it.
2. **Laptop: two columns** (C). My reading on the wide left (Reading, Chapters, Sessions); the story on the right, 440 px (Rating, About, People and places, Notes, Files). Delete at the very end, full width.
3. **Phone: three tabs** (C): `Reading`, `Rating`, `About`.
4. **The slim bar when scrolled: name and score** (A), with a back arrow and, on the laptop and tablet, `Log reading`.

**B. Cover, files and rating**
5. **The cover beside the facts** (A) at the top of About: placeholder or cover left, facts right, the "shared by" line and the buttons under it.
6. **Files: one quiet line per file** (B). The line opens the file; a ⋮ menu holds the date added, Open and Remove. Long names are cut in the middle, so the ending always shows.
7. **Component bars on one shared scale** (A), −3 to +5, with a zero line through all of them. Craft below zero goes the other way.
8. **The score built up like a sum** (C): Character, World, Reach, then Yield, then Craft, then the uncapped total, then the score chip with Worth it.
9. **Other versions: a row each, always open** (A).

**C. Reading and chapters**
10. **The ribbon in pieces, one per chapter** (B), **each piece as wide as its page count**. The current chapter has the ember dot.
11. **The numbers in a small grid** (A): three columns on the laptop and tablet, two on the phone.
12. **The current chapter leads** (B): a raised card with its name, title, progress and pages to its end; the other parts are slim lines under it.
13. **Sessions as a thread of lights** (C), newest first, showing the days not read between them. The latest five, then `Show older sessions`.
14. **Chapter problems marked on the row itself** (B): `Add start page` on a part without one; the problem's sentence and `Fix the pages` under the row it is about.

**D. About, notes, actions**
15. **People as chips** (B), with where they were first seen in muted; **places as names with a map pin** (from C).
16. **Each note where it belongs** (B): the focus note under the About heading, the rating note at the end of Rating, the notes at the end of About.
17. **Confirming: a bar that stays at the bottom while I check** (C).
18. **A story that can't be deleted: the button is there but unavailable** (A), with the reason and a link to each thing in the way.

**E. The rest**
19. **The round Log button: none on the laptop, the usual one on the phone** (C). On the laptop and tablet, `Log reading` in the title area and the slim bar does the job. The phone's bottom-bar Log stays the general one.
20. **A story with nothing in it yet: the empty parts step aside** (B). About moves to the wide left side; the right side says `Not read yet, and not rated.` The phone and tablet drop the tabs and show one short page.
21. **Tablet: the phone's three tabs with more room** (C); parts sit side by side inside a tab where they fit.
22. **Opening at Full motion: settle in, then the lights come on** (B).

## Claude's choices, to confirm by trying the prototype
- **When the tabs go away.** They show only for a story with at least one session. A story that is rated but never read shows, on one page, Reading (`Not read yet`), Rating, then About.
- **A story being read or finished keeps its parts**, even if one is empty: `Not rated yet. You can rate it on the edit page.`, `No files yet`. Notes, Other versions, Rating note, focus note, People, Places and Track chapters only show when there is something to show.
- **No scene in the way of the bar.** On the phone the page fades to ground behind the confirm bar, so nothing peeks out between it and the bottom bar.
- **Chapter titles** show only when the server sends one. A part without a title shows its name and pages, nothing else.
- **Chapter names under the ribbon:** full names (`Chapter 1`) when every named piece has room, otherwise numbers (`1`) on all of them. A prologue too narrow for its name shows none. No piece is narrower than 4 px.
- **A map with missing or wrong pages** gives one plain ribbon and no lead card, because the current chapter can't be known.
- **"Track chapters"** is a quiet button at the end of Reading, on stories that don't track chapters.
- **Deleting an allowed story happens at once**, with Undo, because it stays in the Trash for 30 days (voice rule 6: ask first only when it can't be undone).
- **The slim bar is solid ground**, not 96%, so the tabs under it and the text behind it don't show through.
- **On the laptop, the lower left stays empty** when a story has few sessions, because the right column is longer. Moving Notes and Files under Sessions would even it out. Bobi hasn't been asked.

## The page on the laptop (above 1000 px; designed at 1280)
Content column max 1264 px, 40 px side margins, two columns with a 64 px gap: the left takes the rest, the right is 440 px. Parts are 44 px apart. Everything is left-aligned except the title page.

1. **Sticky top bar**, 56 px, as on the list; `Side content` current.
2. **Scene band** behind the top bar and the title area; aria-hidden; fades into ground from 42% of its height; particles stay out of the title block.
3. **Way back**: `Side content` with a left arrow (16, 500, text), 44 px tall, on the ground backing (87% dark, 90% light), top left, 28 px under the bar.
4. **Title area**, centred, at most 860 px wide, on the soft shade (see Colours):
   - the **title** (h1, Alegreya 500, 34, line 1.15, lines balanced);
   - the **detail line**, 8 px below (17, secondary): `Side story · Arc 3 · after Volume 6 · Camp Harbour`;
   - 16 px below, one row, 14 px gaps: status icon and word (500), the **score chip** (22, 500, band fill), the dashed `to confirm` tag. No score: `Unscored` (secondary);
   - `10.43 uncapped` (14, secondary) under it, only when capped;
   - offline: `As of 17 Dec 2026, 21:40` with a history icon (15, 500, secondary);
   - 20 px below: **`Log reading`** (plus) and **`Edit`** (pencil), both secondary, 48 tall, 12 px apart.
5. **The deck**, 20 px under the band. Headings are h2, Alegreya 500, 24.

### Left column
**Reading**
- Heading, and at the right `In the queue · #4` with a list icon (16, secondary; a link to the queue).
- `10 / 197 pages` (17, 500).
- **The ribbon**: pieces 10 px tall, fully rounded, 4 px apart, each `flex` by its page count. Track: the field tint with a 1 px inner line; fill: one spirit colour per piece, in order. Under each, its name (14, muted); the current one in text, 500, with a 9 px ember dot. Then `42 pages to the end of Chapter 1` (14, secondary). A story without chapters: one piece, filled with the whole spirit gradient, no names.
- **The numbers**, 18 px below, three columns, 14 × 20 gaps; label 14 muted, value 17, 500: `Read day` `167 · 14 Dec 2026`; `Days taken` `3`; `Days not read` `0`; `Pages read` `10`; `Pages / day` `3.3`; `Read after` `Volume 6`.
- `Add to queue` (secondary, 44) when it isn't queued; `Track chapters` (quiet) when it doesn't track them.

**Chapters**
- **The lead card**: raised, 12 px corners, padding 18 / 20. Line 1: ember dot, `Chapter 1` (500), and at the right `1 of 4 · pages 4–52` (14, muted). Line 2: the title (Alegreya 500, 22). Then a 4 px progress line, then `7 of 49 pages` left and `42 pages to its end` right (14).
- **The other parts**: lines at least 48 px tall with a 1 px line on top: a circled tick (finished) or an empty circle, the name (500) and title (secondary), pages at the right (14, muted), `finished 14 Dec 2026` under the name (14, muted).

**Sessions**
- Heading with the number of sessions beside it (17, muted).
- **The thread**: a 2 px line in the line colour, 8 px in, with a 16 px light per session (spirit colours in turn, a 4 px ground ring). Rows at least 48 px; the whole row is a link to the session's edit page, with a chevron.
- Row: `16 Dec 2026` (500), `Day 169` (14, muted), `Pages 6–10`, the chapter line (14, secondary), the tag (`estimated`, `re-read`), `5 pages` right-aligned.
- Between sessions with a gap: a 10 px hollow ring and `1 day not read` / `2 days not read` (14, muted).
- `Show older sessions` (secondary, 44) after the latest five; it opens the rest in place.

### Right column
**Rating**
- Heading, and `v3 · Sidecontent Rating Index v3` at the right (14, muted).
- The axis: `−3`, `0`, `+5` (14; the zero in text colour).
- A row per component, 46 px: the name with its range under it (`0 to 5`, `−3 to +1`; 14, muted), 84 px wide; the bar; the value (500), 44 px, right-aligned. The bar area runs from −3 to +5, so zero sits at 37.5%. Range track: 8 px, the field tint with a 1 px line. Bar: 12 px, `#7CC8FF` right of zero, `#B9A0F0` left of it. The zero line: 2 px, edge colour, full height.
- A 1 px line, then `Yield` `from the three above` and its value. Then the Craft row.
- Only when capped: a 1 px line, `Yield plus Craft` `uncapped` and `10.43`.
- **The total**: raised, 12 px corners: `Worth it: Yes` (500), `Capped at 10.00` under it when capped (14, secondary), and the big score chip at the right (30, 500).
- `Rated on 3 Dec 2026` or `Rated on an unknown date (before dates were kept)` (14, muted).
- **Other versions** (h3, 17, 500), a raised row each: `v2`, the tag (`Archived`, `Draft`), `Shift ▲ 0.48` / `Shift ▼ 0.33` / `Shift =`, its score chip; under it `Psychology 2.6 · Lore 1.5 · Delivery 0.5` (14, secondary).
- **Rating note** (label 14, muted, then the text).

**About the story**
- The **focus note** (Alegreya 400, 20, secondary).
- The **cover**, 140 px wide, 2 : 3, 8 px corners, 1 px line; placeholders `Cover coming`, `Not reached yet`, `No cover` with an icon, on raised mixed 30% into ground. Beside it the **facts**, label muted, value text: `Arc`, `Period`, `Placement`, `Source`, `Book`, `Pages`, `Camp`. A missing fact is left out.
- The shared line (14, muted), then `Set cover` and, when one is set, `Remove cover` (quiet).

**People and places** (`People` or `Places` when only one kind is there)
- `Main` and `Supporting` (h3, 14, muted), then chips: 44 tall, fully rounded, edge outline, the name (16, 500) and `Vol. 1`, `Side stories` or `—` (14, muted), 8 px apart.
- `Places`: a map pin and the name (16, 500), 44 tall, 18 px apart. All are links to the filtered Side content list.
- People not met leave no trace: no count, no gap, no "more".

**Notes**: paragraphs (17), 12 px apart. A long one is cut at 172 px with a fade and `Show the whole note` / `Show less`.

**Files**: a line per file, 56 tall, 1 px line under it: file or image icon, the name (500, cut in the middle), the size (14, muted), a ⋮ button (44 × 44, `More for <file name>`). It opens a popover: `Added 6 Dec 2026`, `Open`, `Remove` (danger). A missing file isn't a link and says `File missing` with an alert icon (danger). `Attach file` (quiet) at the end. None: `No files yet`.

### End of the page
A 1 px line, then `Delete story`: danger outline, 44, a bin icon, `It stays in the Trash for 30 days.` under it; or unavailable with its reason (see States). 90 px of space at the end for the confirm bar.

### The confirm bar (17C)
Only while the story is to confirm. Floats 24 px from the bottom, centred, at most 760 px: raised, edge outline, 14 px corners, shadow. `Not confirmed yet` (500), `Check the details, characters, camp and places, then confirm.` (14, secondary), and **`Confirm entry`** (secondary, 44, clipboard icon).

### The slim bar (4A)
Once Log reading and Edit have scrolled under the top bar: 60 px, right under it, solid ground: a back arrow (44 × 44, `Back to Side content`), the title (500, one line, ellipsis), the score chip (or `Unscored`), and `Log reading` (secondary, 44) at the right.

## The page on a tablet (700 to 1000 px; designed at 820)
- 28 px side margins, the band at 430 px. The title area as on the laptop.
- **Tabs** (21C): `Reading`, `Rating`, `About`, equal widths, 48 tall, 17, 500; the current one in text with a 2 px cyan underline. They stick under the slim bar.
- **Reading tab**: Reading across the full width, then Chapters and Sessions side by side (36 px gap). Session rows are two lines, as on the phone.
- **Rating tab**: the sum on the left; Other versions and the rating note on the right.
- **About tab**: About and the cover on the left; People and places, Notes and Files on the right; Delete at the end.

## The page on the phone (700 px and below; designed at 412 × 915)
20 px side margins. Sizes: title 26, headings 20, lead title 20, body 16, meta 14, tags 13.

1. **Installed app**: no top bar; the band runs behind the camera cut-out; the way back starts 50 px down.
2. **Title area**: as on the laptop, the detail line at 14, the chip at 20, buttons 44 tall.
3. **Tabs**, 48 tall, 16, 500. When scrolled they stick under the slim bar.
4. **Reading tab**: Reading (numbers in two columns), Chapters, Sessions. A session is two lines: date, day and `5 pages`; then `Pages 6–10 · Chapter 1` and its tag.
5. **Rating tab**: Rating, Other versions, Rating note.
6. **About tab**: About (cover 116 px), People and places, Notes, Files, Delete.
7. **Bottom bar**, 92 px, as on the list, with the usual raised `Log`.
8. **Confirm bar**: 10 px side margins, 130 px from the bottom, `Check it, then confirm.`
9. **Slim bar**: 104 px with the 44 px safe area: back arrow, title, score. No Log reading.
10. **File menu**: a bottom sheet with the full file name, the date added, `Open`, `Remove` and Close. Same sheet rules as on the list.

At **320 px**: the confirm bar drops its second line, the cover is 88 px, the ribbon shows numbers. Nothing scrolls sideways.

## States (the preview switch)
| State | What shows |
| --- | --- |
| Being read | as above: The Lantern Keeper's Long Night, to confirm |
| Completed | one plain full ribbon, no Chapters, `Track chapters`, one session with `estimated`, `No files yet` |
| Never read | 20B: `Not read yet, and not rated.`, `Add to queue`, About on the wide side, `Attach file` beside `Set cover`, Delete available. No Sessions, Chapters, Rating, Notes or Files |
| Rated, not read | `Not read yet`, `Add to queue`, the full Rating (Craft −2.11 left of zero, `Worth it: No`), About |
| Scrolled down | the slim bar; on the tablet and phone the tabs stick under it |
| Very long title | wraps as far as it needs; the band grows; one line with an ellipsis in the slim bar |
| 30 sessions | the latest five and their gaps, then `Show older sessions` |
| All chapter titles | every part with its title |
| Pages to fill in | `Add start page` on each part without one (`from 4` where only the start is known); plain ribbon, no lead card |
| Problem in the chapters | under the row: a warning icon and `Chapter 3 starts on page 90, but Chapter 2 starts on page 101. Change one of them.` (15, danger), then `Fix the pages` (secondary) |
| No chapters yet | `No chapters yet`, `Add the parts and the pages they start on.`, `Fill in pages` (secondary) |
| Two other versions | two rows under Other versions |
| Partly rated | the missing component shows `–` and no bar; Yield stays when it can be worked out; the total reads `No score yet` / `Craft is missing. You can add it on the edit page.`; `Unscored` in the title area |
| Not rated | `Not rated yet. You can rate it on the edit page.` |
| 20 people | the chips wrap over more rows |
| Very long note | cut at 172 px, `Show the whole note` |
| With a cover | the cover in place of the placeholder, plus `Remove cover` |
| Three files, file menu open | one long name, one missing file; the popover or the sheet |
| To confirm | the bar |
| Confirming | the button reads `Confirming…` with a turning icon and can't be pressed again |
| Confirmed | the bar reads `Entry confirmed` with a cyan circled tick, the `to confirm` tag goes, and the bar leaves after about 2 s |
| Couldn't confirm | the bar's outline turns danger: `Couldn't confirm it`, `Check your connection.`, `Try again` |
| Loading | skeleton shapes for the title, detail line, chips and buttons on the band, then the two columns (or the tabs and one column). Hidden `Loading…` status |
| Offline | the banner (above the way back on the laptop and tablet, under the title area on the phone), `As of …`, and every change unavailable (aria-disabled, 50%): Log reading, Edit, Confirm entry, Add to queue, Track chapters, page buttons, Set cover, Attach file, Delete. Opening the session list, tabs and links still works on the saved copy |
| Offline, no copy | `This story isn't saved on this device` / `Connect to the internet to open it. Stories you've opened before also work offline.` / `Go to Side content` |
| Not found | `Story not found` / `It may have been deleted, or the address is wrong. Deleted stories stay in the Trash for 30 days.` / `Go to Side content`. The same for a deleted story |
| Couldn't load | `Couldn't load this story` / `Check your connection and try again.` / `Try again` / `Error ID: E-4F9RTA`; role alert |
| Can't delete | `Delete story` at 50%, then `You can't delete this story. It has 3 logged sessions, a place in the queue and 1 attached file.` and `See the sessions`, `Open the queue`, `See the file`. Only the reasons that apply |
| Deleted | back on the Side content list, a snackbar `Story deleted` with `Undo` |

The message states (not found, couldn't load, no copy) are centred on the band, with the headline as the page's h1.

## Words
- **Title area**: `Side content` (the way back), `to confirm`, `10.43 uncapped`, `Unscored`, `Log reading`, `Edit`, `As of 17 Dec 2026, 21:40`.
- **Reading**: `Reading`, `In the queue · #4`, `Add to queue`, `Track chapters`, `42 pages to the end of Chapter 1`, `Read day`, `Days taken`, `Days not read`, `Pages read`, `Pages / day`, `Read after`, `Not read yet`, `Not read yet, and not rated.`
- **Chapters**: `Chapters`, `1 of 4 · pages 4–52`, `7 of 49 pages`, `42 pages to its end`, `finished 14 Dec 2026`, `Add start page`, `Fix the pages`, `Fill in pages`, `No chapters yet`, `Add the parts and the pages they start on.`
- **Sessions**: `Sessions`, `Day 169`, `Pages 6–10`, `5 pages`, `1 page`, `estimated`, `re-read`, `1 day not read`, `2 days not read`, `Show older sessions`.
- **Rating**: `Rating`, `Yield` `from the three above`, `Yield plus Craft` `uncapped`, `Worth it: Yes`, `Worth it: No`, `Capped at 10.00`, `Other versions`, `Shift ▲ 0.48`, `Shift ▼ 0.33`, `Shift =`, `Rating note`, `Not rated yet. You can rate it on the edit page.`, `No score yet`, `Craft is missing. You can add it on the edit page.`
- **About**: `About the story`, `People and places`, `People`, `Places`, `Main`, `Supporting`, `Notes`, `Show the whole note`, `Show less`, `Files`, `No files yet`, `Attach file`, `Open`, `Remove`, `File missing`, `Set cover`, `Remove cover`, `Cover coming`, `Not reached yet`, `No cover`.
- **Confirm and delete**: in the States table.
- **Offline**: `You're offline. This is the copy saved on this device. You can make changes when you're back.`; the confirm bar says `You can confirm when you're back online.`; tooltips `You can log reading when you're back online`, `You can edit when you're back online`.

## Colours
Tokens only (`tokens.ts`): the scene's ground, raised and line; text, text2, muted, edge; actionInk; danger and dangerInk; focus and reading (ember, with readingEdge); the spirits; the seven bands and `bandOutline`; bandBacking, bandShade, popShadow. No other control is filled brightly. Values added by this page:

| Value | Used for | Check |
| --- | --- | --- |
| bandShade as a blurred block behind the title area: 82% strength, blur 44 px (phone 30), reaching 64 px past the text at the sides (phone 30) | the shade on the band, because an ellipse didn't cover long titles | title at least 4.43 (dark, spring day; it is large text), 7.11 in Light; all smaller header text at least 6.39 |
| `#040410` at 22% over ground (Light: white at 55%) | tracks of the ribbon, bars and progress line (the same tint as the text fields on Log reading) | decoration |
| `#7CC8FF` and `#B9A0F0` (spirits 5 and 4) | rating bars right and left of zero; `#7CC8FF` also fills the chapter progress line | on the track at least 9.01 and 7.29 in dark. In Light only 1.69 and 2.09, so each bar gets a 1 px `bandOutline`. The written value carries the meaning |
| ground + text at 5% | session row hover | muted at least 5.15 |
| raised mixed 30% into ground | cover placeholder | muted at least 5.13 |
| `#050512` at 40% | shadow of the confirm bar and the snackbar | decoration |

**Measured in four scenes, dark**: text on ground at least 13.21, on raised 11.04; text2 on ground 9.80, on raised 8.19; muted on ground 5.97, on raised 4.99; edge on ground 5.07, on raised 4.24; cyan on ground 10.79; danger on ground 5.70, on raised 4.76. **Light**: text on ground 13.81, on raised 11.96; text2 on raised 7.24; muted on ground 5.66, on raised 4.90; edge on ground 4.12, on raised 3.56; actionInk on ground 6.11; danger on ground 6.29, on raised 5.45.

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Opening, changing tab | each part rises 12 px and fades in (650 ms glide, 60 ms apart); from 500 ms the ribbon pieces fill left to right (500 ms, 180 ms apart); from 700 ms the rating bars grow from the zero line (650 ms spring, 90 ms apart); from 1,000 ms the session lights come on (500 ms spring, 120 ms apart, the first nine) | parts fade in, 300 ms | none |
| Slim bar | drops 12 px and fades in, 420 ms glide | fade | appears |
| Confirm bar | rises 12 px, 420 ms; the icon turns while confirming; after `Entry confirmed` it sinks and fades after 1.6 s | fades | none; leaves after about 2 s |
| Snackbar | rises 12 px, 420 ms | fade | appears |
| File menu | the popover scales from its top right corner, 500 ms spring; the sheet slides up, 420 ms, its scrim fades | fade | none |
| Skeletons | opacity pulse, 1.6 s | the same | still |
| Scene | particles drift inside the band | twinkle only | still |
| Buttons | press scales to 0.97 (160 ms) | none | none |

Only transform and opacity animate: the fills use scaleX from their zero end. Nothing waits for the opening motion; every control works at once. The device's reduce-motion setting means Off.

## Access
- **Headings**: one h1, the story's name (or the message). h2: Reading, Chapters, Sessions, Rating, About the story, People and places, Notes, Files. h3: Other versions, Rating note, Main, Supporting, Places.
- **Tabs** are a real tablist: arrow keys move between them, only the current one is in the Tab order. The build adds the tab panels.
- **Never colour alone**: bars have their written values and ranges; Shift has its arrow and value (say "up 0.48", "down 0.33", "no change" to a screen reader); status is an icon and a word; the current chapter has its name in text colour and the lead card; a missing file and a chapter problem have an icon and words.
- **Decoration** (aria-hidden): the band, the ribbon, the bars and their axis, the session lights, progress lines. The numbers are written next to them.
- **Score chips** add their band as the range: `score band 9–10`, never a colour name.
- **Announced** (polite): `Confirming…`, `Entry confirmed`, `Story deleted`, `Story restored`, the sessions shown. A failed confirm should be announced too.
- **Unavailable buttons** use aria-disabled, stay focusable and point at their reason (`Delete story` is described by its sentence).
- **Focus**: ember, 2 px, 3 px out. scroll-padding keeps it clear of the sticky bars at the top (176 px laptop, 164 phone) and the confirm bar at the bottom (130 px, 210 phone).
- **Targets** at least 44 px, checked in the prototype. The `to confirm` tag is not a target.
- **Checked**: all 30 states at 1280, 820, 412 and 320 px, every tab: no sideways scroll and nothing cut off. 200% zoom on a 1280 laptop is 640 px wide, so it gets the phone layout.

## What the server sends ready-made (no maths in the page)
The contract's `StoryView` covers title, status, arc, period, placement, pages, source, camp, toConfirm, cover, rating, sessions, queue position, chapters, characters, locations, notes and files. **Needs the server to add this**:
- **Ready-made words**: the detail line; `10 / 197 pages`; `In the queue · #4`; `Read after`; the read day with its date; pages / day at one decimal; every date and size.
- **Days not read** (the number), and the **gaps between sessions** (`1 day not read`), in the session list.
- **Sessions**: `5 pages` as words, the chapter line as words (`Prologue · finished Prologue`), newest first, and the total for the heading.
- **The ribbon's pieces**: for each part its page count (the width), its fill in percent, and which one is current; or one piece when there are no chapters or the map has problems. Today's `ribbonMarks` isn't enough.
- **The lead chapter**: `1 of 4 · pages 4–52`, `7 of 49 pages`, `42 pages to its end`, its percentage, and the ribbon's sentence.
- **Chapter problems**: the sentence, and **which part it belongs to**. `from 4` when only the start is known.
- **Rating bars**: for each component the start and length of its bar and of its range on the shared −3 to +5 scale, in percent, and whether it is below zero. A version with other ranges only shows as text, so it needs none.
- **The rating's words**: Yield, the uncapped total, `Capped at 10.00`, the rated-on line (also for no date), and which component is missing.
- **Cover**: the placeholder kind (`coming`, `hidden`, `none`) and the shared line.
- **Files**: size and date added as words, and whether the file is missing.
- **Delete**: whether it is allowed, and if not the reasons as a list (sessions, queue, files, each with its number) and the sentence.
- **Confirm entry** and **Delete / Undo** routes, and an error ID when loading fails.
- **The saved copy's time**, for `As of …`.

**The v4 Shift (checked when built).** The brief's sample was right: v4 (Draft, 5.40) on a story at 5.08 is **▲ 0.33**, because a Draft's Shift is Draft minus Current (`03`, "Shift"; only an Archived one is Current minus it). The prototype's ▼ is wrong, and the build shows ▲.

## Changed when built (phase 33)
- **The shade behind the title is at full strength** (not 82%). At 82% the detail line fell to 3.63:1 on spring morning. Measured on all 12 painted scenes, Dark and Light, at laptop, tablet and phone: the title at least 4.69, the smaller lines at least 5.67.
- **The chosen tab is in the address**, so reload keeps it.
- **A phone in a browser tab** keeps the round Log button, and the confirm bar floats above it.
- **In a short window** (200% zoom) the tabs and the confirm bar don't stick or float; the bar sits at the end of the page.
- **On the sample**, a session row opens the Daily Log and Log reading opens without the story, because the sample's stories don't exist on the server.

## Where the prototype differs
- The **scenes** are stand-ins drawn in CSS. The build uses the 12 painted scenes, cropped to the band, and measures the title area on all of them.
- **Fonts** load from Google Fonts for viewing; the build uses the self-hosted files.
- **The deleted state** shows a short stand-in for the list page. Its sentence about the list is only for the preview.
- **`Set cover`, `Attach file`, `Add to queue`, `Track chapters`, `Add start page`, `Fix the pages`, `Fill in pages`, file `Open` and `Remove`** do nothing yet. They arrive in their own phases.
- **The way back** doesn't return to the list. In the build it restores the list's filters and scroll place and glows the row.
- **Tab panels, focus moving into the sheet and back, and swipe to close** are not in the prototype.
- **Long file names** are cut after a fixed ending; the build should keep the extension and a few letters before it.

## Not settled here
- **The phone in a browser tab** (menu button, 56 px bar, and where its round Log button goes): not drawn. Bobi's 19C was drawn for the installed app.
- **High contrast and Black and white**: not drawn.
- **A story with very many chapters** (more than about 12): the slim lines would get long.
- **A failed delete or a failed Undo**: use the list's snackbar rules.

## Files
In `story-page-prototype/`:
- `story-page.dc.html`: the prototype's source, in the design canvas's format (markup first, the logic in the script at the end). The switches at the top are for previewing only. Use it for reference; don't copy it as it is.
- `story-page-prototype.html`: the same prototype as one HTML file. **Not committed:** the spoiler guard blocks it (8 matches, one ID), so it stays on the laptop; the source above is the same prototype.
- `story-page-normal-laptop.png`, `story-page-normal-phone.png`: the story being read, summer evening.
- `story-page-whole-page-laptop.png`: the same page at full length, without the confirm bar.
- `story-page-rating-laptop.png`: the rating part.
- `story-page-never-read-laptop.png`, `story-page-never-read-phone.png`: the never-read story.

All sample data is made up.
