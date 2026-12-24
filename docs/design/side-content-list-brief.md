# Side content list: design brief (for Claude in the desktop app)

Written by Claude Code on 20 Dec 2026 (phase 31), for Bobi to paste into a new chat in his project in the Claude desktop app. Bobi's answers come back as `side-content-list-picks.md` next to this file.

## How to use this file (Bobi)
1. Open a **new chat in your project** in the Claude desktop app.
2. **Attach the files** listed under "Attach these" at the end of this file.
3. **Paste everything between the two lines marked PROMPT**, as it is.
4. Answer the questions in the chat: "question 1, B". If none of the three fits, say so and you get three new ones. When every question is settled, Claude builds **one** artifact with everything you chose.
5. Bring back the answers and that prototype to Claude Code ("the picks"), in the same way as for the Daily Log.

---

## PROMPT (paste from here)

````
You are designing one page of my personal app: the Side content list. Please use the frontend design skill for this chat.

# Who and what
I'm Bobi. I'm rebuilding my personal reading app for the Re:Zero light novels ("Re:Zero DB", generation 2: React with TypeScript, Go and Postgres, installable on my phone). It records my reading of the main volumes and of the side stories, and my ratings of the side stories. This chat designs ONE page: the Side content list, where I browse, search, filter and sort every side story (106 of them in the real app) with its score. A story's own page, the add/edit form and the server come in later phases; here we design the list only. Claude Code builds whatever we pick, so the result has to be precise: layouts for phone and laptop, components, words, states and motion.

# The spoiler rule (the most important one)
I have finished Volume 6 and not started Volume 7. You know the whole series; I don't. NEVER write a name, event, place, ability, relationship, camp or summary from a later volume: not in the chat, not in mockups, not in sample data, not in file names. Use ONLY the made-up titles and names below, and no volume above 6. Don't copy official artwork, and don't use a colour or symbol tied to something I haven't met. If you are unsure, leave it out and ask.
I attached three screenshots of the old version of this page. They contain real titles, names, placements and camps, some from far beyond Volume 6. Use them ONLY to see the layout (columns, chips, banners, spacing). Never repeat, quote or reuse any title, name, placement or camp from them, in the chat or in the prototype.

# How we work (please follow this exactly)
- I often dictate by voice: work out garbled words, or ask.
- You ask NUMBERED design questions. Each question has THREE options: A, B and C. Show every option IN THE CHAT, each on its own and large enough to judge (an inline visual in the conversation: HTML or SVG drawn in the chat, one per option). Do NOT put options into artifacts: in an artifact the more options there are, the smaller each one gets and the harder it is to judge.
- For a layout question, show each option for the laptop AND the phone. Use the made-up data below.
- Give a short recommendation for each question, then wait. Ask in small groups (3 to 5 questions at a time).
- I answer like "question 1, B". If none of the three fits, I will say so and you give me THREE NEW options for that question, and again until one fits.
- Only when EVERY question is settled, build ONE artifact with everything I chose (laptop and phone, a state switch for every state below, a scene switch with at least four scenes, a motion switch). Not before.
- At the end, give me the picks as a file in the shape described under "What to bring back".

# My devices and the words
- Phone: Samsung S26, 412 px wide, mostly installed as an app (bottom bar). Laptop: 1280 to 1440 px wide. Also a tablet-sized window (about 700 to 1000 px).
- English UI. A decimal point (5.08). Dates as "28 Nov 2026". A thousands comma (2,032).
- Words follow my voice rules (attached `voice-and-tone.md`): plain, warm, short, never cute; buttons are a verb plus an object; sentence case; no "Submit" or "OK"; errors say what happened and what to do; an empty place has a headline, one line and one button.

# What the page must do
It lives in the app at the address `/side-content` (the spec calls it `/side`) in the section "Side content". Each of these is fixed; HOW each looks is for us to decide.
1. **A page title** "Side content" with a quiet line under it (for example the count). An **Add entry** button (it opens the add form, built in a later phase).
2. **Search** across story names, their Focus text, their characters (and their aliases), places and camp. It filters the list as I type.
3. **Status chips with counts:** Upcoming, Reading, Completed, Bypassed, Dropped (each with its icon and words; never colour alone). A chip with a zero count (Dropped has none) must still make sense.
4. **Arc chips with counts:** All, Arc 1, Arc 2, Arc 3 and so on (only arcs that have stories).
5. **More filters**, folded away: placement ("After Volume N"), source, camp, character, location, score (a range or the seven score bands) and "to confirm".
6. **Filter chips for what is on, with "Showing N of M stories" and "Clear all".** A note that scores use the current rubric version ("scores use rubric v3").
7. **Arc banners** in the All view: the arc's name, its story count and its average score (as a score chip). When a filter is on, the banners must still make sense.
8. **Rows:** the name with its source line (type and book, e.g. "Collection · Harbour Lights Vol. 1") and a small "to confirm" tag; a **score chip** (the colour is its band, the number is shown as sent; when the score is capped at 10.00 the row also says "10.43 uncapped"; "Unscored" when there is none); a **status icon**; **pages**; **placement**; **main characters**; **camp**. A cover preview on hover (laptop).
9. **On a phone: cards** (tap one to open its details, with an "Open story" button). **On a tablet:** placement, characters and camp on a line under the name.
10. **List density:** Comfortable and Compact, remembered, switchable on the list itself.
11. **Sorting** by Name, Score, Status, Pages, Placement, Camp (the old page had clickable column headers; a phone needs its own way).
12. **A covers grid** as a second way to view the same list. Covers may not always be shown (a hidden cover is a made-up placeholder such as "Not reached yet"), so the design must work with placeholders only: the real cover files come in a later phase.
13. **Filters live in the address** (so a filtered list can be bookmarked and the Back button works) and **coming back from a story returns me to where I was** (same filters, same scroll place). Show in the design that the state is kept (for example what the chips look like after coming back).
14. **Every state:** loading (skeletons shaped like the content), the normal list, filtered with results, **no matches** (with "Clear all"), an empty list (no side stories at all, so a headline, a line and the Add entry button), an error (couldn't load, with what to do), **offline** (the last copy of the list opens with "As of …" and nothing can go wrong), and a long list scrolled with the filters kept in reach.
15. **Screen-reader and keyboard:** the count ("Showing 7 of 24 stories") is announced when it changes; every control reachable by keyboard; focus never hidden under a sticky bar.
16. **No maths in the page.** The numbers (scores, averages, counts, the band of each score) arrive from the server ready to show, as text. If your design needs the page to work something out, say so, and the server will send it instead.

## What the server sends today (the contract; the design should fit it)
`GET /views/side-content` answers with the whole list at once (no paging yet; filters are decided by the build phase):
```yaml
SideContentView:
  rubric:   { code, name, status }        # the rubric version the scores use, e.g. "v3"
  stories:  [StoryRow]                    # in banner order: arc, then the banner's own order
  arcs:     [ArcBanner]                   # { arc: {number, label}, stories, scored, average?: Score }
  statuses: [{ status, count }]           # upcoming | reading | completed | bypassed | dropped
StoryRow:
  id, title
  status                                  # upcoming | reading | completed | bypassed | dropped
  arc:      { number, label }             # label is "Arc 3" (or the arc's name once I have reached it)
  score?:   { score: { exact, shown, band: { number 1..7, label "Score band 5–5.99" } },
              uncapped, showUncapped }    # missing when unscored
  pages?, placement?                      # placement is a volume number: "After Volume 3"
  source?:  { type, book? }               # "Collection · Harbour Lights Vol. 1"
  mainCharacters: [{ id, name }]          # only names I have met
  camp?:    { id, name }
  toConfirm: boolean
  cover:    { shown, placeholder? }       # only a placeholder for now
```
What it does NOT send yet: how far I am in a story being read (the old page showed "10 / 197 pages" there), a story's Focus text, its locations, its character aliases. If a design wants any of those, DESIGN IT anyway and mark it "needs the server to add this"; Claude Code will tell the server phase. Likewise, tell me if a design needs the server to send filtered counts (for example status counts that change with the other filters) instead of the page counting rows it was given.

# Where the page lives (the app around it)
- **Laptop / browser tab:** a sticky top bar (Home, Reading, Side content, Explore, then a Settings gear). The page sits below it in a content column (max about 1264 px).
- **Phone in a browser tab:** a menu button opens the sections. **Installed app on the phone:** a bottom bar (Home, Reading, a raised Log button in the middle, Side content, Explore), plus the gesture bar and the camera cut-out to keep clear of.
- The round floating **Log** button (bottom right) is on every page except Log reading, so keep clear of it.
- Page changes slide and settle (Full motion), fade (Reduced) or just switch (Off).
- Pages with a scene (the Daily Log, Log reading) have a short painted band at the top that fades into the deck. Whether this page has one is a question for me.

# The design language (concept 3, "spirit lights through the year"), already built
- **Mood:** a painted nature scene for each season and time of day (12 scenes) over a dark, calm "spirit lights" deck. The whole app takes the current scene's palette. Default scene: summer evening. Each scene has a light partner (Light theme); design dark first, and check Light.
- **Scene palettes (dark; ground / raised / line):** summer evening `#1C1B3A / #25244A / #4A477E`; winter night `#0B1228 / #121B36 / #2E3F6E`; autumn morning `#2B2018 / #382A20 / #6A4C34`; spring day `#0F2C2A / #153A37 / #2F6A63`. Design on summer evening, and check one warm and one cool scene too. All values are in the attached `tokens.ts`.
- **Text (shared):** text `#EEF2F7`, secondary `#C9D3DE`, muted `#97A6B5`. Text only sits on ground or raised. "Line" (about 2:1) is decoration only. Control outlines use edge `#8A98AD` (3:1).
- **Action:** electric cyan `#2EF2FF`. The primary button is a deep fill `#0F3440` with a 1.5 px cyan edge, text `#C8F7FF` and a soft cyan glow. **"Filled shapes are scores":** the only filled bright shapes are score chips (and the Log pill on Home), so no other control is filled with a bright colour; a CHOSEN filter chip is an OUTLINE WITH A TICK.
- **Other:** focus ring and "reading now" ember `#F0C86A`; danger `#F27D86` (words and an icon, never colour alone).
- **Score chips and the seven bands:** each score chip is coloured by its band (1 red to 7 sapphire, band colours in `tokens.ts`); the chip's words are the range only ("Score band 5–5.99"), never a colour name. In Light a chip also gets an outline.
- **Spirit colours** (progress bars): `#4F7CFF #BFDDF7 #9AA8FF #B9A0F0 #7CC8FF #4FE0E8 #2EF2FF`. My picked hex values never change; add an outline where contrast is short.
- **Fonts (self-hosted):** Alegreya (headings and titles, 400 and 500), Alegreya Sans (everything else, 400 text, 500 labels), Bodoni Moda 500 only for one big number. No bold (the files have none).
- **Sizes, phone / laptop:** title 26/34 px; section 20/24; lead 16/20; body 16/17; label 13/14.
- **Components that already exist** (use them rather than inventing): buttons (primary, secondary, quiet, destructive; 12 px corners, at least 44 px tall), icon buttons, toggle buttons, **filter chips**, text fields, **search field**, select, checkbox, switch, radio group, **score chip**, **status icon and status chip**, **"to confirm" tag**, ribbon (progress line), **list rows**, panels, empty / error / loading states (skeletons), a snackbar, tooltips and hover labels, Lucide icons, sheets and popovers. No number spinner field. Pills are for chips and the Log button only.
- **Motion:** only transform and opacity animate. Three levels: Full (slide, settle, a spring), Reduced (fades only), Off (none); the device's reduce-motion setting means Off. Easing: glide `cubic-bezier(0.2, 0.8, 0.2, 1)`, spring `cubic-bezier(0.2, 0.9, 0.3, 1.15)`; press 160 ms, hover 200, enter 650.
- **Access:** WCAG 2.2 AA; 4.5:1 for text; 3:1 for control edges; 44 px touch targets; visible focus; one heading per page; works at 320 px wide and at 200 % zoom (no sideways scroll). A row's name is a link; never colour alone.
- **Hard rules for the build:** no third-party fonts or images; no official artwork; the page works nothing out.

# Earlier pages I picked (attached, for the house style)
The picks files for Home (concept 3), Log reading and the Daily Log show how I answered before: open deck sections on the deck rather than boxes, a short scene band, a popover on the laptop and a bottom sheet on the phone, Undo on a snackbar, an "As of …" line under the title when offline. Reuse those patterns where they fit, and tell me when a question is already answered by them.

# The old page (gen 1), in words
A dark page with a photo band, the title "Side content" and an "Add entry" button. One dark panel holds the search field, a "More filters" button and the five status chips with counts. Under it, arc chips (All 106, Arc 1 9, Arc 2 60, Arc 3 37). Then one big panel: "Showing 106 of 106 stories · scores use rubric v3", a density/menu icon, and a table with sortable headers (Name, Score, Status, Pages, Placement, Main characters, Camp). A dark banner row begins each arc ("Arc 1", "9 stories", "average 5.7" as a score chip), then one row per story. Each row: the name with a dashed "to confirm" tag and a small source line below, a score chip (with "10.43 uncapped" next to 10.00), a status icon, pages, "After Volume N", main characters, camp. It worked, but it's a long wide table: on a phone it became cards. I want the new one to fit concept 3 and to feel good on the phone, where I check my list most.

# Made-up sample data (use ONLY these; invent more only if made up)
Today is day 170, Thursday, 17 Dec 2026. Rubric "v3" (current). There are 24 stories in 3 arcs; work the status counts, the arc counts and the arc averages (as one-decimal score chips, like the old page) out from this list and keep them consistent everywhere; Dropped is 0, Arc 4 to 10 have no stories.
Columns: title | source | status | score | pages | placement | main characters | camp | to confirm

**Arc 1**
1. The Lamplighter's Errand | Collection · Harbour Lights Vol. 1 | Completed | 5.08 | 10 | After Volume 1 | Alder | Camp Lantern | to confirm
2. A Ferry Too Early | Collection · Harbour Lights Vol. 1 | Completed | 1.71 | 9 | After Volume 1 | Brannoch | Camp Lantern | to confirm
3. Cassia Counts the Stars | Bonus story · Tide Tables Vol. 2 | Completed | 7.21 | 9 | After Volume 1 | Cassia | Camp Lantern | to confirm
4. The Tinker's Busy Week | Shop bonus · Tide Tables Vol. 2 | Upcoming | 5.78 | 8 | After Volume 1 | Dunmore | Camp Harbour | to confirm
5. A Long Morning at the Mill That Takes Two Lines to Read | Bonus story · Tide Tables Vol. 2 | Completed | 6.80 | 13 | After Volume 1 | Alder | Camp Lantern | to confirm
6. An Alternate Ending | Web novel | Bypassed | Unscored | no pages | no placement | Alder, Cassia | no camp | to confirm

**Arc 2**
7. Elowen's Winter Lessons | Collection · Harbour Lights Vol. 2 | Completed | 2.76 | 8 | After Volume 2 | Elowen | Camp Lantern
8. The Lamp-Lit Study Circle | Collection · Harbour Lights Vol. 2 | Completed | 3.54 | 12 | After Volume 2 | Brannoch | Camp Lantern
9. Tea Leaves for Beginners | Collection · Harbour Lights Vol. 2 | Completed | 3.93 | 10 | After Volume 2 | Cassia | Camp Lantern
10. The Clerk's Splendid Year | Bonus story · Tide Tables Vol. 3 | Completed | 1.25 | 9 | After Volume 2 | Alder | Camp Lantern
11. The Boathouse Party: Evening Edition | Bonus story · Tide Tables Vol. 3 | Bypassed | 1.24 | 9 | After Volume 2 | Elowen, Brannoch, Cassia, Dunmore (four names, so the cell wraps) | Camp Lantern | to confirm
12. A Lost Letter in the Archive | Event special · Spring Fair bonus 2017 | Completed | 4.69 | 10 | After Volume 3 | Dunmore | Camp Harbour
13. The Quiet Festival | Event special · Spring Fair bonus 2017 | Upcoming | 6.11 | 22 | After Volume 3 | Alder, Elowen | Camp Lantern
14. Fenwick's Day Off | Collection · Harbour Lights Vol. 3 | Upcoming | 4.44 | 11 | After Volume 4 | Fenwick | no camp
15. A Map Without Names | Web novel | Upcoming | 8.70 | 74 | no placement | Alder | no camp
16. Notes From the Lighthouse | Event special · Autumn Fair bonus 2018 | Upcoming | 0.79 | 3 | no placement | no characters | no camp

**Arc 3**
17. The Harbour Master's Promise | Collection · Harbour Lights Vol. 4 | Completed | 7.99 | 10 | After Volume 5 | Gideon | Camp Harbour
18. The Salt Merchant's Road | Collection · Harbour Lights Vol. 4 | Completed | 8.39 | 9 | After Volume 5 | Gideon | Camp Harbour
19. The Cartographer Meets Cats | Bonus story · Tide Tables Vol. 4 | Completed | 9.13 | 70 | After Volume 5 | Gideon | Camp Harbour
20. A Quiet Night Before the Voyage | Bonus story · Tide Tables Vol. 5 | Upcoming | 6.06 | 8 | After Volume 6 | Alder | Camp Lantern | to confirm
21. The Tabby's Sunny Tricks | Collection · Harbour Lights Vol. 1 | Completed | 6.99 | 11 | After Volume 6 | Fenwick | Camp Lantern
22. The Lantern Keeper's Long Night | Special volume · Lanternbook 1 | Reading | 10.00 (10.43 uncapped) | 10 of 197 pages read | After Volume 6 | Alder, Gideon, Fenwick | Camp Harbour | to confirm
23. The Glass Orchard | Collection · Harbour Lights Vol. 5 | Completed | 5.44 | 11 | After Volume 6 | Brannoch | Camp Harbour
24. Ashes on the Northern Road | Bonus story · Tide Tables Vol. 5 | Reading | 5.71 | 156 | After Volume 6 | Cassia | Camp Harbour

The seven score bands, by shown score: 1 = 0–1.99, 2 = 2–3.99, 3 = 4–4.99, 4 = 5–5.99, 5 = 6–7.99, 6 = 8–8.99, 7 = 9–10 (the chip's label is "Score band 5–5.99" style; the colours are in the tokens file). Covers: every story has only a placeholder (a made-up one such as "Not reached yet" or "Cover coming"); two or three may have a made-up painted cover drawn in the prototype with the scene's colours (never official artwork).
The saved search words for demos: "alder" (matches stories by character), "lantern" (matches names and camp), "zzz" (no matches).
Also draw: the first-day state (no stories at all), and one very long title that wraps on a phone.

# Questions I expect (change them if a better order exists; a question already answered by an earlier page can be skipped with a note)
A. The top of the page: the scene band or not; the title, subtitle and where "Add entry" sits (laptop and phone).
B. Finding things: where the search sits; the status chips (a row, a scrolling row, a segmented control...); the arc chips; how "More filters" opens (inline panel, popover, bottom sheet on the phone); how the chosen filters show with "Showing N of M" and "Clear all"; what a zero-count chip does.
C. The list on the laptop: table-like columns or two-line rows; the arc banner and whether it sticks while scrolling or folds; the score chip with its uncapped note; status icon and words; the "to confirm" tag; hover preview of the cover; sort controls.
D. The phone and the tablet: the card (what it shows and what it hides); tap to open details (a bottom sheet with "Open story"); the tablet's line; sorting and filtering on a phone (what is always in reach while I scroll).
E. Density and the covers grid: how the two densities differ; the toggle's place; the covers grid on the laptop and the phone (placeholders only); what a grid card shows (title, score chip, status).
F. States, words and motion: loading, no matches, empty, error, offline "As of …"; what returns when I come back from a story; the live count announcement; motion at Full (how rows and banners come in, filtering) / Reduced / Off.

# What to bring back to Claude Code
When all questions are settled and the one artifact is built, write ONE file in the shape of my earlier picks files (`daily-log-picks.md`), to be saved as `docs/design/side-content-list-picks.md`:
- my answers, numbered like the questions, with the option I chose and its short description;
- the page on the laptop, then on the phone, then on a tablet: top to bottom, the components used, the exact words, sizes and colours (tokens only; any new hex value named and contrast-checked);
- every state and how it looks; the motion at Full, Reduced and Off;
- what the server must send ready-made (counts, labels, anything the page would otherwise have to work out), and anything the contract above doesn't send yet;
- where the prototype differs from the file, say that the file wins; list the prototype's files;
- all sample data made up, nothing from a volume above 6.
Please also give me the prototype's source (the artifact's HTML) and a few screenshots (laptop normal, phone normal, the filters open, the covers grid) so I can save them next to the picks file.
````

## PROMPT (to here)

---

## Attach these (from the repository, `C:\dev\rezero-db`)
Attach all of them to the first message of the new chat:
1. `docs/design/concept-3-picks.md` (Home's picks: the bar, the pill, the palettes).
2. `docs/design/log-reading-picks.md` and `docs/design/daily-log-picks.md` (the two earlier pages: the house style).
3. `web/src/design/tokens.ts` (every colour, size and motion value).
4. `docs/voice-and-tone.md`.
5. `docs/gen1-screens/screen-10-side-content-part1of3.jpg`, `…part2of3.jpg`, `…part3of3.jpg` (gen 1's page; **layout only**: they show real titles and names from all volumes, and the prompt tells Claude never to repeat them).
6. Optional, for the look of the app today: `docs/design/daily-log-prototype/daily-log-normal-laptop-and-phone.png` and a screenshot of Home and of `/dev/components` on the preview or production.

The spec's "Side content" section and the contract's `SideContentView` are already written into the prompt, so you don't need to attach `04-pages-and-features.md` or `openapi.yaml`.

## Notes for Claude Code (not part of the prompt)
- The app's address today is `/side-content` (a stand-in page in `web/src/routes/side-content.tsx`); the spec's `/side` is gen 1's. Phase 31 builds over the stand-in; phase 32 adds the server.
- The sample data above is made up on purpose and avoids gen 1's titles; the spoiler guard checks this file on commit like every other.
- What the contract lacks for the picks to decide: reading progress on a row, Focus text, locations, aliases, filtered counts. Phase 32 adds what the picks need (additively).
