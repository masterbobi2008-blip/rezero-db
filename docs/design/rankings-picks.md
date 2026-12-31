# Rankings: Bobi's picks (28 Dec 2026)

Settled in the Claude desktop app from the brief "Rankings, Volumes and Reading Queue" (27 Dec 2026, phase 40). All 8 questions were drawn in the chat, three options each, on the laptop and the phone (question 6 on the phone only, question 8 with a Play button). After that came one prototype with a Device switch (laptop, tablet, phone, 320 px), 13 states, a Scene switch (4 scenes), a Theme switch (dark, light) and a Motion switch. It is in Bobi's Claude account and is private: https://claude.ai/artifact/XYLByKLoU991wp261xZUkn. All sample data is made up, and nothing comes from a volume above 6.

## How it was settled
- **Eight questions in three rounds.** The brief's question about covers was dropped, because pick 2 answers it. Filters were not asked: the Side content picks already settle them.
- Bobi said ok to the prototype and to the Claude's choices below, and yes to the `See rankings` link on Side content. **Changed by Bobi on 31 Dec 2026 (phase 78):** the link is gone; Side content has a menu and tabs with `Stories` and `Rankings`.
- **Claude Code builds this one pick** (phase 41): laptop, tablet and phone, every state below.
- Where this file and the prototype differ, **this file wins**. The differences are listed near the end.

## Bobi's answers
1. **The whole page: a podium** (A). The top three stand on the painting with their covers; everyone else is one list below.
2. **The top of the list: a top ten** (C). Numbers 4 to 10 get a small cover and a big number; from 11 on the rows are slim and plain.
3. **A shared rank: one number for both** (B). Stories that share a rank sit in one joined block with a single number and a bracket.
4. **The ordinary row: score first** (C). The rank and the score stand side by side at the left, then the name and its details; `10.43 uncapped` under the chip.
5. **Filtered: both ranks** (C). The big number is the place in the filtered list; `5 overall` stands beside it in muted.
6. **The podium on the phone: cards** (B). Number 1 is a wide card that keeps its details; 2 and 3 are two small cards under it.
7. **Finding your place: score headings in the list** (A). Each score group starts with its range, and the current one stays at the top while scrolling.
8. **Opening at Full motion: three, two, one** (A). The steps rise in that order, each cover lands on its step, then the rows settle in.

## Claude's choices (Bobi saw the list and said ok)
- **The first score heading** says how many of its stories stand on the podium (`4 stories, 3 on the podium`), so the count adds up. A group whose stories are all on the podium gets no heading.
- **The full opening plays once per visit to the app.** Coming back to the page plays the quick one (see Motion).
- **Any filter re-ranks the list**, not only the arc: the podium, the covers for 4 to 10, the joined blocks and `N overall` all follow the filtered list.
- **With an arc chosen**, the detail line leaves the arc out.
- **More filters** holds Status and Camp only.
- **The cover popover** of the Side content list (18A) works on the names from 11 down, on the laptop.
- **On the phone the whole row is a link to the story.** No peek sheet: nothing is done from here.
- **On the phone, `10.12` stands under the chip without the word** `uncapped` (the column is 54 px). Screen readers get `10.12 uncapped`.
- **At 320 px** the cards for 2 and 3 stack, and the small covers in the list go.

## How you get here: a quiet link on Side content
Added to the built Side content list (phase 31/32) in phase 41:
- **A quiet line under the subtitle** (`24 stories · 2 reading now`): the link **`See rankings`**, with an ordered-list icon (Lucide `list-ordered`, 18) before it. 16 px, 500, text-2; underline on hover; 44 px tall target, left-aligned with the title. The same on laptop, tablet and phone.
- It sits on the header's soft shade, so the shade grows by that line. It never looks like a button, so `Add entry` stays the header's action.
- Hidden on the first day (no stories) and when the list couldn't load. It works offline.
- The way back is `Side content` in the top bar or the bottom bar (Rankings belongs to it, so it is the current item).

## The page on the laptop (above 1000 px; designed at 1280 × 800)
Content column max 1264 px with 40 px side padding. The bars' content lines up with it.

1. **Sticky top bar**, 56 px, as on the list; `Side content` current.
2. **Scene band**: 520 px from the top of the window, fading to ground from 42% of its height; aria-hidden; particles stay out of the title.
3. **Title**, top left, 40 px under the bar, over the band: `Rankings` (h1, Alegreya 500, 34, line 1.1), `26 stories scored with v3` (18, 500, text-2, 6 px below). At most 250 px wide. Behind it the shade (see Colours).
4. **The podium**, centred, its first cover 40 px under the bar. Three joined steps that share one foot: 310, 340, 310 px wide (2, 1, 3 from left to right; 1, 2, 3 in the page's order).
   - The covers are 98, 124 and 98 px wide, 2 : 3, 8 px corners, standing on their steps. Step 2 starts 76 px lower than step 1's top, step 3 96 px lower. A longer name makes all three steps taller together, so number 1 always stays the highest.
   - A step: raised, 1 px line, 12 px outer top corners, centred, 5 px between lines: the **rank** (1: Bodoni Moda 500, 72; 2 and 3: Alegreya 500, 38), `5 overall` when filtered (14, muted), the **name** (a link; Alegreya 500, 25 for number 1, 19 for the others; at most three lines, then an ellipsis with the full text in its accessible name), the detail line (14, text-2), the **score chip** (22 / 17), `10.59 uncapped` (14, muted).
   - A 1 px line closes the podium at its foot, across the column.
   - **Two stories**: steps 1 and 2, number 1 still in the middle. **One story**: number 1 alone. **A tie on the podium**: the same number and the same step height. If a tie runs from 3 to 4, the first by the list's order takes the step, and the other starts the list with the same number.
5. **Tools**, 20 px under the podium, one row: the **arc tabs** (`All 26`, `Arc 1 5`, `Arc 2 11`, `Arc 3 10`; as on Side content, over a 1 px line that fills the row), then `Clear all` (quiet, only when a filter is on), then **`More filters`** (secondary, 44, filter icon, count badge, chevron).
   - **More filters panel**, 14 px under it: raised, 16 px corners, padding 20 / 24 / 12, two groups side by side, 40 px apart: `Status` (Upcoming, Reading, Completed, Bypassed, Dropped, with icon and count) and `Camp` (each camp with its count, and `No camp`). The chips are the list's own (44 tall, chosen = cyan outline and tick). Filters apply as you pick them; Escape closes the panel.
6. **The list**, in score groups (see below).
7. **The footnote**, 28 px under the last row, 1 px line on top, 15 px, text-2, at most 70 characters wide.
8. 110 px of space at the end. No round Log button here on the laptop: nothing on this page is about logging.

### Score groups (7A)
- **Heading**: `9 to 10` (h2, Alegreya 500, 22) and `4 stories, 3 on the podium` or `6 stories` (14, muted), 1 px line under it, padding 20 / 0 / 9, on ground. The seven bands: `9 to 10`, `8 to 8.99`, `6 to 7.99`, `5 to 5.99`, `4 to 4.99`, `2 to 3.99`, `0 to 1.99`.
- **Sticky** at 116 px (under the top bar and the slim bar); the next heading pushes it up. A band with no story in the list has no heading.

### Rows (2C, 4C)
- **Numbers 4 to 10** (every story with rank 10 or better in the current list, so a tie at 10 brings both): raised, 12 px corners, 8 px apart, at least 84 px tall, padding 9 / 18. Columns: rank 44 (Alegreya 500, 28, text, right-aligned), score 104 (centred), cover 42 × 63, the name (the rest), `18 overall` (only when filtered), status 112; 20 px gaps.
- **From 11 on**: no fill, a 1 px line at 60% under it, at least 62 px tall, no cover, the rank in Alegreya Sans 400, 20, text-2.
- **Score**: the chip (17, 500), with `10.12 uncapped` under it (13, muted) beside a 10.00.
- **Name**: a link (17, 500), then the detail line (14, muted): `Arc 3 · after Volume 6 · Camp Harbour`; empty parts are left out.
- **Status**: icon and word (15, text-2).
- **Hover**: the fill moves 3% (raised) or 4% (ground) towards text.

### The joined block (3B)
- One raised block (or, from 11 on, one block between two lines) with its rows inside, a 1 px line between them. The number stands once, in the middle of the rank column, in the row's own rank style. Beside it a bracket: 1 px edge colour, 6 px deep, from the first row to the last.
- The next rank skips (6, 6, 8). With a filter the ranks count inside the filtered list, so a block only joins stories that are both showing.

### Slim bar while scrolling
- Appears once the tools have scrolled under the top bar: 60 px, right under it, solid ground, 1 px line below.
- `26 stories` or `11 of 26 stories · Arc 2` (16, text-2) at the left; `Clear all` when a filter is on; `Filters` with its count badge (secondary, 44). `Filters` scrolls up and opens the panel.

## The page on a tablet (700 to 1000 px; designed at 820)
As the laptop, with 28 px side padding and the band at 540 px. Changes:
- The podium starts 112 px under the bar, so the title has its own line. Steps 246, 272, 246 px; covers 88, 112, 88; offsets 68 and 88; number 1's name 22.
- Rows: rank 36, score 96, cover 42, the name, then status with `18 overall` under it, right-aligned; 16 px gaps, padding 9 / 14.
- The More filters panel stacks its two groups.

## The page on the phone (700 px and below; designed at 412 × 860)
20 px side padding, the band at 380 px. Sizes: title 26, headings 20, body 16, details 14.

1. **Installed app**: no top bar; the header starts 52 px down.
2. **Header**: `Rankings` and `26 stories scored with v3` (16) at the left; **`Filters`** (secondary, 44, icon, badge) at the right.
3. **The podium as cards** (6B), 16 px under it:
   - **Number 1**: raised, 1 px line, 16 px corners, padding 14; the cover at 96 × 144 left; right: the rank (Bodoni Moda 500, 58), `5 overall` beside it when filtered, the name (Alegreya 500, 23), the detail line (14, text-2), the chip (19) and `10.59 uncapped`.
   - **2 and 3**: two equal cards, 8 px apart and 8 px under it: raised, 12 px corners, padding 10; the cover at 40 × 60; the rank (Alegreya 500, 22) and the chip (14) on one line, the name (15, 500), then `10.43 uncapped` or `6 overall`. One story only: the card takes the full width.
   - Each card is one link.
4. **Arc tabs**, 14 px under the cards (16, 20 px apart).
5. **The list**: headings stick at 104 px (under the slim bar). A row: rank 28 (24 px Alegreya for 4 to 10, 20 px for the rest), score 54 (chip 14, `10.12` under it), cover 36 × 54 (4 to 10 only), then the name (16, 500) and the details (14, muted) with the status icon in front and `18 overall` at the end when filtered. 10 px gaps. The row is one link.
6. **Filters sheet**: the list's sheet (22 px top corners, handle, at most 82% of the screen, scrim): `Filters` with Close, Status, Camp, then `Clear all` (quiet) and **`Show 13 stories`** (primary, the live count).
7. **Slim bar**: 104 px with the 44 px safe area.
8. **Bottom bar**, 92 px, as on the list, `Side content` current, with the usual raised `Log`. 160 px of space at the end.

At **320 px**: number 1's cover is 72 px, the cards for 2 and 3 stack, the rows have no covers, the tabs are 15 px with 15 px gaps, the bottom bar's words 12 px.

## States (the preview switch)
| State | What shows |
| --- | --- |
| Normal | 26 stories, three on the podium |
| Filtered to Arc 2 | `11 of 26 stories · Arc 2`; the podium is Arc 2's own top three with `5 overall`, `6 overall`, `12 overall`; the list starts at 4; no arc in the detail lines; `Clear all` |
| Filters open | the panel (laptop, tablet) or the sheet (phone), Camp Lantern chosen: `13 of 26 stories · 1 filter` |
| No matches | no podium; the band is 330 px (phone 300); the tools stay; `No stories match` (h2), `Nothing matches these filters.`, `Clear all` (secondary) |
| Shared rank | scrolled to the joined 6 |
| Scrolled down | the slim bar, the sticky `5 to 5.99`, plain rows |
| Very long names | the steps grow together; at most three lines on the podium; list names wrap as far as they need |
| Back from a story | Completed still on, scrolled back to the story, which glows (22A of the list); focus is on its link |
| 102 stories | the real size: six at 10.00, three of them in the list with their uncapped value |
| No scores yet | the title, then `No scored stories yet` (h2), `Rate a side story, and it takes its place here.`, **`Go to Side content`** (primary). No subtitle, no tools |
| Loading | the title; skeletons for the subtitle, three steps (phone: the three cards), the tools and five rows; hidden `Loading…` status |
| Couldn't load | the title, then `Couldn't load your rankings`, `Check your connection and try again.`, `Try again` (secondary, refresh icon), `Error ID: E-4F9RTA`; role alert |
| Offline | the banner `You're offline. This is the copy saved on this device.` (above the title on the laptop and tablet, under it on the phone) and `As of 17 Dec 2026, 21:40` under the subtitle. Filters still work on the kept copy. Nothing is unavailable, because nothing is edited here |

## The address
`/rankings?arc=2&status=completed,reading&camp=lantern`, with ids for camps, as on Side content. Back restores the filters and the place, then the row glows. The open state of More filters is not in the address.

## Words
- **Header**: `Rankings`, `26 stories scored with v3`, `11 of 26 stories · Arc 2`, `13 of 26 stories · 1 filter`, `0 of 26 stories · Arc 1 · 2 filters` (each chosen status or camp counts as one filter), `As of 17 Dec 2026, 21:40`.
- **Tools**: `All`, `Arc 1`, `More filters`, `Filters`, `Clear all`, `Status`, `Camp`, `No camp`, `Show 13 stories` (`Show 1 story`), `Close the sheet`.
- **List**: `9 to 10`, `4 stories, 3 on the podium`, `1 story`, `10.59 uncapped`, `18 overall`.
- **Footnote**: `6 stories show 10.00 because the scale stops at 10. Their uncapped value decides the order.` (only when two or more stories in the current list show 10.00). `1 story has no score, so it has no rank: An Alternate Ending` (the name is a link). With more than one: `4 stories have no score, so they have no rank. See them on Side content.` (a link to the list filtered to Unscored). Both follow the filters.
- **States**: in the table above.
- **Side content page**: `See rankings`.

## Colours
Tokens only (`tokens.ts`). Values used by this page:

| Value | Used for | Check |
| --- | --- | --- |
| bandShade as a blurred block behind the title: 72% strength, blur 22 px, 26 px past the text at the sides, 14 px above and below | the shade on the band | on the prototype's four stand-in skies, laptop, tablet and phone. Dark: title at least 6.79, subtitle 5.74, `As of` 4.83. Light: 7.94, 5.61, 5.03 |
| ground at the band backing (87% dark, 90% light) | `Filters` on the band | as on Side content |
| ground + text at 4%, raised + text at 3% | row hover | muted on raised at least 4.56 (Side content) |
| `#2EF2FF` ring and 4% fill | the coming-back glow | as on Side content |

Podium steps, cards and rows sit on raised or ground, so their text has the measured pairs of the Story page. The steps have no colour of their own: no gold, silver or bronze, because filled bright shapes are scores only.

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Opening, first time in a visit | steps 3, 2, 1 rise from below their foot (650 ms glide, 320 ms apart); each cover drops 70 px onto its step and fades in (500 ms spring, 420 ms after its step starts); from 1,450 ms the tools, headings and first 12 rows rise 12 px and fade in (650 ms, 40 ms apart). Phone: the cards rise 40 px and fade in, in the same order, the covers drop 30 px | the podium and the list fade in, 300 ms | none |
| Opening, later in the visit | steps (or cards) and rows rise 12 px and fade in, 650 ms, 40 ms apart, from 120 ms for the rows | fade, 300 ms | none |
| Filtering | the podium's covers and words cross-fade (300 ms); rows as on Side content (leaving rows fade, the rest slide, FLIP) | a 300 ms fade | none |
| Slim bar, sheet, cover popover, glow, skeletons, scene, buttons | as on Side content | as there | as there |

Only transform and opacity animate. The steps rise behind a clipping edge at the podium's foot. Nothing waits for the opening: scrolling and every control work at once, and scrolling or pressing anything ends it. The device's reduce-motion setting means Off.

## Access
- **Headings**: one h1, `Rankings`; each score heading and each message headline is an h2; the sheet's title is an h2.
- **The order**: the podium is an ordered list in the order 1, 2, 3 (the 2, 1, 3 places are only visual), and Tab follows 1, 2, 3. Each score group is an ordered list.
- **Ranks are read as words**: `Rank 6, shared`, `Rank 4`, and when filtered `Rank 4 of 11, 18 overall`. The single number of a joined block is aria-hidden, because each row says its own.
- **Never colour alone**: the score is a number, its label adds `score band 9–10`; status is an icon and a word (on the phone the word is there for screen readers).
- **Announced** (polite): the subtitle after a filter change, once.
- **Focus**: ember, 2 px, 3 px out; scroll-padding-top 176 px on the laptop, 164 on the phone.
- **Targets** at least 44 px, checked in the prototype at 1280, 820, 412 and 320 px in all 13 states, with no sideways scroll. 200% zoom on a 1280 laptop is 640 px wide, so it gets the phone layout.
- Arc tabs and chips are toggle buttons (aria-pressed), as on Side content. The covers are decoration here (aria-hidden); the popover keeps its label.

## What the server sends ready-made (no maths in the page)
- **Per story**: id, title, detail line (with and without the arc), score `{shown, band, uncapped, showUncapped}`, status, arc and camp ids, cover (or its placeholder kind).
- **Ranks**: the overall rank and whether it is shared. **The rank inside a filtered list is not a stored number.** Two ways, for phase 41 to choose: the server answers each filter change with the ranked list, the subtitle, the headings' words and all counts; or the page keeps the full list in the server's order and only counts places (position and equality of score and uncapped, no score maths), which keeps offline filters working. Claude's suggestion: the second, as Side content already tallies its counts.
- **Order**: score, then uncapped, both falling, from exact values. For equal pairs a fixed order (name).
- **Score groups**: the band of each story from its displayed score; the seven headings' words.
- **Words**: `26 stories scored with v3` (the Current version's code), the footnotes, the unscored stories with their links (met ones only).
- **Filter options**: the arcs and camps that exist in what you may see, with counts that follow the filters. A hidden story leaves no trace: no rank gap, no count.
- **The kept copy's time**, and an error ID when loading fails.

## Where the prototype differs
- **The scenes** are stand-ins drawn in CSS. The build uses the 12 painted scenes, cropped to the band, and measures the title on all of them.
- **Covers** are plain made-up blocks. The build uses real covers, or the usual placeholders (`Cover coming`, `Not reached yet`, `No cover`). Several stories from one book can share a cover; that is fine.
- **The podium's markup** is in visual order (2, 1, 3) and a rank is read as a bare number. The build follows Access above.
- **Filtering** is a short fade. The build does the FLIP slide.
- **The full opening** plays on each load and on its button, not once per visit, and doesn't end early on a press.
- **`See rankings`** on Side content isn't drawn.
- Links and `Try again` do nothing; swiping the sheet closed and keeping focus inside it aren't there.
- **Fonts are embedded** in the HTML as base64. If the spoiler guard trips on random letters in them, delete the four `@font-face` lines; the page falls back to Georgia and the system font.

## Not settled here
- **The phone in a browser tab** (its 56 px bar): as Side content.
- **High contrast and Black and white**: not drawn.
- **A camp filter with many camps** (more than about 12 chips).

## Files in `rankings-prototype/`
- `rankings-prototype.html`: the prototype as one HTML file. The switches at the top are for previewing only. Use it for reference; don't copy it as it is.
- `rankings-normal-laptop.png`, `rankings-normal-phone.png`: the normal state, summer evening.
- `rankings-filtered-arc-2-laptop.png`: filtered to Arc 2, with both ranks.

All sample data is made up.
