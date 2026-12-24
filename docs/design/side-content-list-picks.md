# Side content list: Bobi's picks (20 Dec 2026)

Settled in the Claude desktop app from the brief "Side content list: design brief" (Claude Code, 20 Dec 2026, phase 31). All 23 questions were drawn in the chat, each option on its own, on the laptop and the phone. After that came one design canvas with a Device switch (laptop, tablet, phone), a State switch (14 states), a Scene switch (4 scenes), a Theme switch (dark, light) and a Motion switch. The canvas is in Bobi's Claude account and is private: https://claude.ai/artifact/Dxahzu5qfRV1ZqHf3NGfPv. Its two prototype sources and four screenshots are in `side-content-list-prototype/` next to this file. All sample data is made up, and nothing comes from a volume above 6.

## How it was settled
- **Questions first, in six groups (A to F), three options each.** One answer was refined in the chat: 12A was redrawn with equal, centred columns (see 12).
- **Claude Code builds this one pick** in the app: laptop, tablet and phone, every state below, with the made-up data. Then it wires the page to real data and the server (phase 32).
- Where this file and the prototype differ, **this file wins**. The prototype draws some things in short form, and those are named below.

## Bobi's answers
**A. The top of the page**
1. **Scene: a tall band behind the tools** (C). 460 px on the laptop, 400 on a tablet, 320 on the phone. The title, the status chips and More filters sit on its lower half; the list starts on the deck.
2. **"Add entry": a secondary button** at the right of the header (B), not the glowing primary.
3. **The line under the title: `24 stories · 2 reading now`** (A), with the ember dot before "2 reading now". The rubric note therefore goes on the Showing line.

**B. Finding things**
4. **The search in the header** (C). Laptop and tablet: the search field sits left of "Add entry". Phone: a search icon button, then `More filters` and `Sort`; tapping the icon opens the field across that row with a Close button.
5. **Status chips: all five always visible** (B). One row on the laptop; two rows on the phone (Upcoming, Reading, Completed / Bypassed, Dropped).
6. **Arcs: underlined tabs with counts** above the list (B): `All 24`, `Arc 1 6`, `Arc 2 10`, `Arc 3 8`. One at a time.
7. **More filters: an inline panel on the laptop, a bottom sheet on the phone** (A). The sheet ends with `Clear all` and `Show N stories`.

**C. Filters in use**
8. **No extra chips** (B). The More filters button carries a count of its choices (`More filters 1`); one line reads `Showing 9 of 24 stories · scores use rubric v3`, with `Clear all` at its right when anything is on.
9. **Counts follow the filters** (B). Each status chip and arc tab shows how many you'd get by picking it with the other filters kept; a banner reads `4 of 6 stories` and keeps the arc's own average. **Needs the server** (see "What the server sends").
10. **A zero chip is a normal chip** (A). `Dropped 0` looks and works like the others; picking it gives the no-matches state.
11. **While scrolling: a slim sticky bar plus the current arc's banner** (B). The bar holds a search button, `Showing 9 of 24 stories` (`9 of 24 stories` on the phone), `Filters 2` and, on the laptop, `Clear all`.

**D. The list itself**
12. **Laptop: columns** (A), **redrawn**: after the name, six columns of **equal width (116 px)** with their content **centred**, and **one gap (24 px) everywhere**, including between the name and Score. A long title takes whatever width is left and wraps; the centred chip keeps about 50 px clear of it. "10.43 uncapped" sits **under** the chip.
13. **Stories being read: a "Reading now" group above the arcs** (C), with an ember dot in its heading and a spirit ribbon on each row. They still appear in their arcs below. **Needs reading progress from the server.**
14. **Phone: compact cards** (A): name and tag, source line, score at the top right, then status · placement · pages. Characters and camp live in the tap sheet.
15. **Sorting: clickable headers on the laptop, a `Sort` button and sheet on the phone** (A).

**E. Sorting scope, the sheet, the cover, density**
16. **A `Keep arcs together` switch** (C). On: any sort runs inside each arc and the banners stay. Off: the sort runs across the whole list, the banners step aside and each row's source line starts with its arc. It shows on the Showing line (laptop, tablet) when a sort other than Arc order is on, and at the foot of the Sort sheet (phone). Starts **on**, remembered.
17. **Tapping a card: a short peek sheet** (B): small cover, title, score, the reading line with its ribbon, characters · camp, then `Log reading` (secondary, only for Reading and Upcoming) and `Open story` (primary).
18. **Laptop cover: a popover beside the name** (A) after resting on it about 0.4 s, or focusing its link.
19. **One three-way view toggle** (A) at the end of the Showing line: Comfortable, Compact, Covers. Same on every device; remembered.

**F. Covers grid, no matches, coming back, motion**
20. **Covers grid: title and details under each cover** (A). Six per row on the laptop, four on a tablet, two on the phone.
21. **No matches: plain** (A): `No stories match` / `Nothing matches "zzz" with these filters.` / `Clear all`.
22. **Coming back from a story: a brief glow on its row** (A), and keyboard focus returns to its name link.
23. **Motion at Full: rows settle in** (A): on opening, each row rises 12 px and fades in, 40 ms apart. Filtering fades leaving rows out and slides the rest into place.

## Claude's choices, to confirm by trying the prototype
- **Chosen chip = outline with a tick.** A status chip that is on keeps its status icon after the tick. If the app's Completed icon is a plain tick too, give Completed's icon a circle (as the prototype does) so the two never look the same.
- **Chips are 44 px tall** everywhere (the date chips on Log reading are too).
- **Controls on the painting** (search field, chips, buttons over the band) get a backing of the scene's ground at 82% (dark) or 90% (light). The scene's particles stay out of the area behind the header and tools.
- **Header shade:** the soft shade behind the title block is ground-dark `#060512` at 50% fading to nothing, and covers 55% of its ellipse at full strength, so the title reads on the bright scenes too.
- **More filters' count** counts chosen values (two camps = 2). **`Filters N`** in the slim bar counts status chips plus More-filters values. The search and the arc tab are not counted (both stay visible).
- **"Clear all"** clears status, search, arc tab and More filters. It does not touch sort or view.
- **Character filter as chips**, one per character you have met. With more than about 12, switch to a search field with suggestions (not designed here).
- **The Reading now group** is hidden when no story being read matches the filters, and it keeps the current sort.
- **Unscored stories** sort last whatever the direction; ties keep arc order.
- **Placement sort** treats "no placement" as last.
- **Offline:** `Add entry` stays visible but unavailable (aria-disabled, 50%), with its reason in the offline banner. Filters, sort and view still work on the kept copy.

## The page on the laptop (above 1000 px; designed at 1280)
Content column: max 1264 px, 40 px side margins, everything left-aligned except the centred columns.

Top to bottom:
1. **Sticky top bar**, 56 px, as on Log reading: `Re:Zero DB`, `Home`, `Reading`, `Side content` (current: text colour and a 2 px cyan underline), `Explore`, the Settings gear. Ground at about 84% with a light blur, so rows don't read through it; bottom edge line at 55%.
2. **Scene band**: 460 px from the top of the window, fading into ground from 42% of its height; aria-hidden; particles stay inside it.
3. **Header** (64 px under the bar; 40 with the offline banner above it):
   - left: `Side content` (h1, Alegreya 500, 34, line 1.1), then `24 stories · 2 reading now` (Alegreya Sans 500, 20, secondary, 8 px below; the ember dot is 8 px, before "2 reading now"); offline adds `As of 17 Dec 2026, 21:40` with a history icon (16, 500, secondary).
   - right, aligned to the bottom of the text: the **search field** (380 × 48, 12 px corners, edge outline, the backing, a search icon, placeholder `Search stories`, a Clear button `Clear the search` once there's text), then **`Add entry`** (secondary, 48 tall, 20 px side padding, 17 px, a plus icon), 12 px apart.
4. **Tools**, 44 px under the header:
   - one row: the five **status chips** (`Upcoming 6`, `Reading 2`, `Completed 14`, `Bypassed 2`, `Dropped 0`; icon, word, count in muted; 15 px; 10 px apart), then at the far right **`More filters`** (secondary, 44 tall, 16 px, a filter icon, the count badge when something is on, a chevron that turns up when open).
   - **More filters panel** when open, 14 px under that row: raised, 16 px corners, 1 px line at 70%, padding 20 / 24 / 10, three columns with 32 px gaps. Groups, each with a label (14, 500, muted) and chips 8 px apart: `Placement, after volume` (round chips `1`–`6`, 44 × 44, and `None`), `Source` (Collection, Bonus story, Shop bonus, Event special, Special volume, Web novel), `Camp` (Camp Lantern, Camp Harbour, No camp), `Main character`, `Score` (seven chips with a 12 px dot in the band colour and the range, `0–1.99` … `9–10`, plus `Unscored` with a dashed ring), `Place` (a select, `Any place`). A full-width last row: the switch `Only stories to confirm` at the left, `Hide filters` (quiet) at the right. Filters apply as you pick them.
5. **Showing line**, 18 px under the tools (16 px, secondary): `Showing 24 of 24 stories · scores use rubric v3`; then `Clear all` (quiet) when anything is on; then `Keep arcs together` with its switch when a sort other than Arc order is on; then at the far right the **view toggle**: three joined 44 × 44 icon buttons (`Comfortable`, `Compact`, `Covers`; aria-pressed; tooltips), the chosen one with a 1.5 px cyan inner outline.
6. **Arc tabs**: a row of buttons (17 px, 500, secondary; counts in muted, 400; 28 px apart; 48 tall) over a 1 px line; the current one in text colour with a 2 px cyan underline.
7. **Column headers** (14 px, 500, muted), on the same grid as the rows: `Name`, `Score`, `Status`, `Pages`, `Placement`, `Main characters` (not sortable), `Camp`. Each sortable header is a button with a two-way arrow; the active one is text colour with a cyan arrow pointing down (high to low) or up.
8. **Reading now** group (see below), then **one section per arc**: a **banner** (sticky; see below) and its rows.
9. **120 px** of space at the end; the round **Log** button floats bottom right (58 px, 28 px in), and nothing important sits under it once you've scrolled to the end.

### Rows (12A as redrawn)
- Grid: `minmax(0, 1fr)` for the name, then **six columns of 116 px**, **24 px gaps**, padding 12 / 18, raised, 12 px corners, 8 px apart. Every cell after the name is centred.
- **Name cell**: the title is a **link** (17, 500, text colour; underline on hover), the dashed `to confirm` tag after it (13, 22 tall, 8 px left), and under it the source line (14, muted): `Collection · Harbour Lights Vol. 1`. With `Keep arcs together` off, or in Reading now, the source line starts with `Arc 3 · `.
- **Score**: the score chip (band fill, ink `#0b1620`, 15 px, 500, fully rounded; an outline in Light). A capped score shows `10.43 uncapped` under it (13, muted). No score: `Unscored` (muted).
- **Status**: the status icon and its word (`Completed`).
- **Pages**: `10`; a story being read `10 / 197`; none `–`.
- **Placement**: `After Volume 1`, or `–`. **Main characters**: `Alder, Gideon, Fenwick` (wraps inside the cell), or `–`. **Camp**: `Camp Lantern`, or `–`.
- **Hover**: the row's fill moves 3% towards text colour (muted text stays at least 4.56:1).
- **Compact**: 44 px rows, one line; the source line and the uncapped note are hidden; the title truncates with an ellipsis and keeps its full text in its accessible name.

### Arc banners
- `Arc 1` (Alegreya 500, 24), `6 stories` (15, muted), `average` (15, muted) and the average as a score chip. With any filter on: `4 of 6 stories`; the average stays the arc's own.
- Sticky under the slim bar (116 px from the top of the window), ground fill, 1 px line under it, padding 16 / 0 / 10. The next banner pushes it up.
- An arc with no matching story is left out. With `Keep arcs together` off and a sort on, the banners are not shown.

### Reading now (13C)
- Above Arc 1: an 8 px ember dot, `Reading now` (Alegreya 500, 22), and `2 stories` (15, muted). Not sticky.
- Its rows are the normal rows with **a spirit ribbon**: 4 px, fully rounded, 18 px in from each side, 7 px from the row's foot (row padding-bottom 20). The track is ground with a 1 px inside line at 70%; the fill is the seven spirit colours as one gradient, to the pages read (5% for 10 of 197). aria-hidden: the pages cell carries the words.

### The cover popover (18A)
- Resting on a title for 400 ms, or focusing its link, opens a popover just right of the name (about 260 px in), 36 px above the row's top: raised, 1 px line at 70%, 16 px corners, 10 px padding, shadow `0 18px 40px #050512` at 55%. Inside: the cover at **150 × 218**, or a placeholder (`Cover coming` or `Not reached yet`, 14, muted, on a box of raised mixed 30% into ground).
- Moving off or blurring closes it. role="img", labelled `Cover of <title>`.

### Slim bar while scrolling (11B)
- Appears once the tools have scrolled under the top bar: 60 px tall, right under the top bar, ground at 96%, 40 px side padding.
- A 44 × 44 search button (scrolls back up to the search), `Showing 9 of 24 stories` (16, secondary), then at the right `Filters` with the count badge (secondary, 44 tall; scrolls up and opens the panel) and `Clear all` (quiet) when anything is on.

## The page on a tablet (700 to 1000 px; designed at 820)
- As the laptop, with 28 px side padding, the band at **400 px**, the search field at 260 px wide and the More filters panel in two columns.
- **Rows** (brief: placement, characters and camp move under the name): grid `minmax(0, 1fr)` and three 116 px columns (Score, Status, Pages), 24 px gaps, centred. Under the source line comes a second line in secondary: `After Volume 1 · Alder · Camp Lantern`.
- Headers: Name, Score, Status, Pages. Covers grid: four per row.

## The page on the phone (700 px and below; designed at 412 × 915)
Side padding 20 px. Sizes: title 26, banners 20, body 16, chips and meta 14, labels 13.

Top to bottom:
1. **Installed app**: no top bar; the scene band (**320 px**) runs behind the camera cut-out; the header starts 56 px down. **Browser tab**: a 56 px bar with `Re:Zero DB` and a menu button (44 × 44), the band 360 px, the header 26 px under the bar (not drawn in the prototype).
2. **Header**: `Side content` (26) and `24 stories · 2 reading now` (16, 500, secondary, 6 px below) at the left; **`Add entry`** (secondary, 44 tall, 16 px side padding) at the right, aligned to the top. Offline: `As of …` (14) under the subtitle, and the offline banner 18 px under the header.
3. **Tools**, 28 px under the header:
   - a row of three: the **search** icon button (48 × 48, named `Search`), **`More filters`** (with its count badge) and **`Sort`** (sort icon), 8 px apart. Tapping Search swaps the row for the field (full width, 48 tall) and a 48 × 48 `Close the search` button; closing clears the search.
   - the **status chips** on two rows, 12 px under it, 8 px apart (14 px).
4. **Showing line** (14 px): `Showing 24 of 24 stories · scores use rubric v3` wraps at the left; `Clear all` after it when something is on; the view toggle stays at the right.
5. **Arc tabs** (16 px, 22 px apart). No column headers.
6. **Reading now**, then the arcs. Banners: `Arc 1`, `6 stories`, and `average` with its chip pushed to the right. Sticky 104 px from the top (under the slim bar).
7. **Cards** (14A): raised, 12 px corners, padding 12 / 14, 8 px apart; the whole card is a button.
   - line 1: the title (16, 500, wraps) and the dashed tag; the score chip at the right (with `10.43 uncapped` under it, 12, muted; `Unscored` in muted when none).
   - line 2: the source line (14, muted).
   - line 3 (14, secondary): status icon, then `Completed · After Volume 1 · 10 pages`. In Reading now: `Arc 3 · After Volume 6 · 10 of 197 pages`, plus the ribbon. With arcs not kept together: `Arc 2 · Upcoming · 74 pages`.
   - Compact hides the source line.
8. **Bottom bar** (installed app), 92 px with the gesture area: `Home`, `Reading`, the raised round **Log** (58 px, 26 px above the bar), `Side content` (current, cyan icon), `Explore`. The page keeps 150 px of bottom padding.
9. **Slim bar** when scrolled: 104 px including the 44 px safe area; the search button, `9 of 24 stories`, `Filters` with its badge.

### Phone sheets
All: 22 px top corners, a 40 × 4 grab handle, raised, at most 82% of the screen; the scrim behind is a button (`Close the sheet`); swiping down closes them in the build; focus goes in on open and back to the opener on close.
- **More filters** (7A): `More filters` (h2, 20) with Close (X, 44); the same groups as the panel, stacked (labels 13); then a footer with a line on top, padding 10 / 20 / 32: `Clear all` (quiet) and **`Show 9 stories`** (primary, fills the rest, the live count).
- **Sort** (15A): `Sort` with Close; radio rows 52 px (`Arc order`, `Name`, `Score`, `Status`, `Pages`, `Placement`, `Camp`); under them a two-part direction control (`High to low` / `Low to high` for Score, Pages and Placement; `A to Z` / `Z to A` for the rest; hidden for Arc order); then the `Keep arcs together` switch (16C).
- **Peek** (17B): a 60 × 88 cover; the title (h2, Alegreya 500, 20); the score chip, `10.43 uncapped`, the `to confirm` tag; Close (X, 44). Then `Reading · 10 of 197 pages` with the ember dot (other statuses: their icon, `Completed · After Volume 5`), the ribbon for a story being read, and `Alder, Gideon, Fenwick · Camp Harbour` with a people icon (`No main characters` / `No camp` when empty). Footer: **`Log reading`** (secondary, plus icon; Reading and Upcoming only) and **`Open story`** (primary).

## The covers grid (20A)
- The same sections (Reading now, banners) with a grid under each: 6 / 4 / 2 per row, gaps 28 × 24 (phone 22 × 16).
- A card is a link: the cover at 2 : 3, 8 px corners, 1 px line at 80%; for a story being read, the ribbon 8 px in from the cover's edges and foot. Under it the title (16, 500, at most two lines, then an ellipsis) and a line with the score chip, the status icon and its word (14, secondary).
- **Placeholders only for now**: `Cover coming` (photo icon) or `Not reached yet` (crossed-eye icon), 14, muted, centred on raised mixed 30% into ground. The real files come with the cover phase; until then the server sends the placeholder kind.

## States (the preview switch)
| State | What shows |
| --- | --- |
| Normal | as above: 24 stories, Reading now with two, three arcs |
| Loading | the real title and the header controls; a skeleton bar for the subtitle (240 × 18); four chip skeletons (44 tall, fully rounded); a bar for the Showing line (60% wide, 48); five row blocks (64 tall, raised). Skeletons pulse in opacity at Full and Reduced. A visually hidden `Loading…` status |
| Filtered | Completed and Camp Lantern on: `Showing 9 of 24 stories · scores use rubric v3`, `Clear all`, `More filters 1`; chips `Upcoming 2`, `Reading 0`, `Completed 9`, `Bypassed 1`, `Dropped 0`; tabs `All 9`, `Arc 1 4`, `Arc 2 4`, `Arc 3 1`; banners `4 of 6`, `4 of 10`, `1 of 8 stories`; no Reading now group |
| No matches | "zzz" with Completed: the tools stay; `Showing 0 of 24 stories`; then `No stories match` (h2, Alegreya 500, 24 / 22), `Nothing matches "zzz" with these filters.` (17 / 16, secondary; without a search: `Nothing matches these filters.`), and `Clear all` (secondary, 48, a filter-off icon) |
| First day | no stories: subtitle `No stories yet`; no tools, no Showing line, no header `Add entry`; then `No side stories yet` (h2), `Add your first one to start the list.`, and **`Add entry`** (primary) |
| Couldn't load | the title only, then `Couldn't load your side stories` (h2), `Check your connection and try again.`, `Try again` (secondary, refresh icon) and `Error ID: E-4F9RTA` (14, muted); role alert; no header `Add entry` |
| Offline | the banner (wifi-off icon): `You're offline. This is the copy saved on this device. You can add entries when you're back.`, above the header on the laptop and under it on the phone; `As of 17 Dec 2026, 21:40` under the subtitle; `Add entry` unavailable with that reason as its tooltip. Everything else works on the kept copy |
| Long list, scrolled | scrolled to Arc 2: the slim bar and the sticky `Arc 2` banner |
| Back from a story | Completed and Camp Lantern still on, scrolled back to `The Lamp-Lit Study Circle`, which glows (below) |
| More filters open | the panel (laptop, tablet) or the sheet (phone), with Camp Lantern chosen |
| Story peek | laptop and tablet: the cover popover on The Lantern Keeper's Long Night; phone: its peek sheet |
| Covers | the covers grid |
| Compact | compact rows and cards |
| Sorted by score | Score, high to low, arcs kept together |

**The glow (22A)**: a 1.5 px cyan ring on the row with cyan at 4% inside, fading out over 1.6 s after 0.6 s; with Motion Off it disappears at once after 2.2 s. Focus returns to the row's name link (keyboard users see the ember focus ring).

## Filters, sort and view in the address (brief 13)
- Everything that shapes the list lives in the query string, so a filtered list can be bookmarked and Back works, for example `/side-content?status=completed&camp=lantern&arc=2&q=alder&sort=score-desc&together=0`. Ids, not words, for camps, characters and sources.
- **Density and view** (Comfortable, Compact, Covers) and **Keep arcs together** are remembered on the device and also mirrored into the address when they differ from the default.
- **Coming back** restores filters and sort from the address and the scroll position from history state (or from the story id: scroll that row into view under the sticky bar and banner), then plays the glow.

## Words
- **Header**: `Side content`; `24 stories · 2 reading now` (without a story being read, just `24 stories`); first day `No stories yet`; offline `As of 17 Dec 2026, 21:40`.
- **Search**: placeholder and label `Search stories`; `Clear the search`; phone `Search`, `Close the search`.
- **Chips and buttons**: `Upcoming`, `Reading`, `Completed`, `Bypassed`, `Dropped`; `More filters`; `Hide filters`; `Sort`; `Filters`; `Clear all`; `Add entry`; `Show 9 stories` (`Show 1 story`); `Log reading`; `Open story`; `Try again`.
- **More filters labels**: `Placement, after volume`, `None`, `Source`, `Camp`, `No camp`, `Main character`, `Score`, `Unscored`, `Place`, `Any place`, `Only stories to confirm`.
- **Sort**: `Arc order`, `Name`, `Score`, `Status`, `Pages`, `Placement`, `Camp`; `High to low`, `Low to high`, `A to Z`, `Z to A`; `Keep arcs together`. Header button names: `Sort by Score`; active `Sorted by Score, high to low. Change the order`.
- **View toggle**: `Comfortable`, `Compact`, `Covers` (group `View`).
- **List**: `Showing 9 of 24 stories · scores use rubric v3`; `Reading now`, `2 stories`; `Arc 1`, `6 stories` / `4 of 6 stories`, `average`; `to confirm`; `10.43 uncapped`; `Unscored`; `After Volume 6`; `10 / 197` (laptop pages cell), `10 of 197 pages` (phone, peek).
- **Covers**: `Cover coming`, `Not reached yet`, `Cover of <title>`.
- **States**: `No stories match`; `Nothing matches "zzz" with these filters.`; `Nothing matches these filters.`; `No side stories yet`; `Add your first one to start the list.`; `Couldn't load your side stories`; `Check your connection and try again.`; `Error ID: E-4F9RTA`; `Loading…`; the offline banner above.

## Colours
Tokens only (`tokens.ts`): the scene's ground, raised and line; text, text2, muted, edge; action `#2EF2FF`, actionDeep, onActionDeep, actionGlow; focus and reading (ember `#F0C86A`); danger; the spirits; the seven bands and `bandOutline`. Values added by this page:

| Value | Used for | Check (worst of summer evening, winter night, autumn morning, spring day) |
| --- | --- | --- |
| ground at 82% (dark), 90% (light) | backing behind controls on the band | not measured on the stand-in bands: the build measures it on the 12 painted scenes |
| `#060512` at 50%, full to 55% of the ellipse | shade behind the header text | on the prototype's stand-in skies: header text at least 8.66 (spring day), text2 at least 6.42 |
| raised + text at 3% | row hover | muted at least 4.56 (spring day) |
| `#2EF2FF` at 4% over raised, plus a 1.5 px `#2EF2FF` ring | the coming-back glow | muted at least 4.53; ring 9.02 |
| ground at 84% + 10 px blur | top bar on this page | decoration |
| ground at 96% | slim sticky bar | as ground |
| raised mixed 30% into ground | cover placeholders | muted at least 4.99 |
| `#050512` at 55% / 62% | popover shadow / sheet scrim | decoration |
| the spirit gradient | ribbons | decoration, aria-hidden |

**Measured in the four scenes (dark)**: text on ground at least 13.2; text2 on raised at least 8.19; muted on raised at least 4.99 and on ground at least 5.97; edge on ground at least 5.07 and on raised at least 4.24; cyan on raised at least 9.02; `#C8F7FF` on `#0F3440` 11.48. Score chips with `#0B1620`: 5.47 (red) to 13.05 (yellow). **Light**: text on ground at least 13.8; muted on raised at least 4.90; edge on raised at least 3.56; `#00606B` on raised at least 5.29.

**The bright scenes**: without a shade the title is 3.81:1 on autumn morning and 3.39:1 on spring day, so the shade is needed. The prototype also darkens those two skies; the build uses the painted scenes and measures the title on all 12, as Home did.

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Opening | rows (and cover cards) rise 12 px and fade in, 650 ms glide, 40 ms apart, the first 12 only | rows fade in, 300 ms | none |
| Filtering, sorting, view change | leaving rows fade out (200 ms, scale to 0.98); the rest slide to their new places (420 ms glide, transform only, FLIP); entering rows fade in (300 ms, 120 ms late); the count text swaps | a 300 ms fade of the list | none |
| More filters panel | opens and closes at once; its content fades in, 200 ms | fade | none |
| Slim bar | drops 12 px and fades in, 420 ms glide | fade | appears |
| Cover popover | scales up from 20% and fades in, 500 ms spring, from its left edge | fade, 300 ms | none |
| Phone sheets | slide up, 420 ms glide; the scrim fades | fade | none |
| Coming-back glow | the ring fades out over 1.6 s after 0.6 s | the same (opacity) | gone after 2.2 s |
| Skeletons | opacity pulse, 1.6 s | the same | still |
| Scene | its particles drift inside the band | only the opacity part (twinkle) | still |
| Buttons, chips, rows | press scales to 0.97 (160 ms), hover fill (200 ms) | no transitions | none |

Only transform and opacity animate. The device's reduce-motion setting means Off. **The prototype draws filtering as a short fade of the whole list**; the FLIP slide above is what the build does.

## Access
- **Headings**: one h1, `Side content`. `Reading now`, each arc banner and the state headlines are h2; sheet titles are h2.
- **The list is a table** on the laptop and tablet (`role="table"` or a real table) with column headers that carry `aria-sort`; the header buttons are named as in Words. The name is the row's link. On the phone, cards are a list of buttons.
- **The count** `Showing 9 of 24 stories` is in a polite live region, announced once per change (debounced while typing).
- **Chips** are toggle buttons (aria-pressed); arc tabs too; the view toggle is a group of three toggle buttons with names; switches are `role="switch"` with names; the Sort sheet is a radio group.
- **Never colour alone**: status = icon and word; score = number (the band colour is extra); the chosen chip has a tick; Reading = the word with the ember dot; a zero count is a number.
- **Focus**: ember, 2 px, 3 px out, never hidden under the sticky top bar, slim bar or a sticky banner (scroll-padding-top = top bar + slim bar + banner, 172 px on the laptop and 156 on the phone).
- **Targets** at least 44 px. The `to confirm` tag is not a target.
- **The cover popover** opens on focus as well as hover and never holds anything focusable.
- **Not checked in the prototype yet**: 320 px wide, 200% zoom, High contrast, Black and white; Light is drawn but not measured on all 12 scenes.

## What the server sends ready-made (no maths in the page)
From the contract (`GET /views/side-content`), plus what this design adds. Marked **new** where the contract doesn't send it yet.
- **Header words**: `24 stories`, `2 reading now` (**new**: or the counts as numbers the page only formats).
- **Per story** (as in the contract): title, status, arc, score `{shown, band, uncapped, showUncapped}`, pages, placement, source `{type, book}`, main characters (met only), camp, toConfirm, cover. **New**:
  - **reading progress** for stories being read: pages read, total, a percentage for the ribbon, and the words (`10 / 197`, `10 of 197 pages`);
  - **cover placeholder kind**: `coming` or `hidden` (words `Cover coming` / `Not reached yet`);
  - **search text**: Focus text, locations and character aliases, so the search can match them (as one lower-cased haystack per story is fine, already filtered by the spoiler rules).
- **Per arc**: number, label, story count, average as a score chip (band ready).
- **Filter options** (**new**): placements present, sources, camps, the characters you have met, and **locations** for the Place filter (met only).
- **Counts that follow the filters (9B)** (**new**): for the current filters, each status chip's count (all other filters kept), each arc tab's count, each banner's `N of M stories`, and `Showing N of M stories`. Two ways, for phase 32 to choose:
  1. **the server answers each filter change** with these counts and the matching rows; the page caches the last answer per address for offline; or
  2. **the page tallies** the rows it already holds (matching and counting rows, no score maths), and the server sends only per-row fields.
  Claude's suggestion: **2**, because the whole list (106) comes at once, offline keeps working, and averages, bands and words still come from the server. Either way the arc averages never change with filters.
- **Sorting values**: score (exact, for ordering), pages total, placement number, status order. Ordering is comparison only.
- **Rubric**: `{code: "v3"}` for the Showing line.
- **The kept copy's time** for `As of …` (the page formats it with the format module).

## Not settled here
- **The scenes**: the prototype draws stand-in bands. The build uses the 12 painted scenes, cropped to a 460 / 400 / 320 band, with each scene's focal point clear of the title.
- **Fonts**: the prototype loads them from Google Fonts for viewing; the build uses the self-hosted files.
- **Status icons**: the prototype draws stand-ins in CSS; the build uses the app's own status icon component (and gives Completed a circled tick if needed, see Claude's choices).
- **The Place filter** is drawn but has no data until the server sends locations.
- **The phone browser tab** and the 700–1000 px range in portrait are only partly drawn.
- **Character filter at scale** (more than about 12 names) and **search highlighting** in rows.
- **Themes and zoom**: High contrast, Black and white; 320 px and 200% zoom.

## Files in `side-content-list-prototype/`
- `side-content-laptop.dc.html` and `side-content-phone.dc.html`: the prototype sources, in the design canvas's format (markup first, the logic in the script at the end). The two are the same file with a different device default. The Device, State, Scene, Theme and Motion bar is for previewing only. Use them for reference; don't copy them as they are.
- `side-content-normal-laptop.png`: the normal state on the laptop, summer evening.
- `side-content-normal-phone.png`: the normal state on the phone, summer evening.
- `side-content-filters-open-laptop.png`: More filters open on the laptop, Camp Lantern chosen, summer evening.
- `side-content-covers-phone-winter.png`: the covers grid on the phone, winter night.
