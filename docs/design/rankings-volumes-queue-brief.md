# Rankings, Volumes and Reading Queue: one design brief for three pages

Written in the planning chat on 27 Dec 2026 (design phases 40, 44 and 42, in that order), for Bobi to paste into ONE new chat in his project. The three pages are settled one after the other, so Claude Code can build a finished page (41, 45, 43) while the next one is being picked. **These phases ship no app code.**

## How to use this file (Bobi)
1. Open a **new chat in your project**.
2. **Attach the files** listed at the end.
3. **Paste everything between the two PROMPT lines**, as it is.
4. Answer in the chat: "2A 3C 4B". If none fits, say so.
5. After each page, save its picks file and prototype in `docs\design\` (names under "What to bring back"), but not while Claude Code is building: then keep them in Downloads until it is done.

---

## PROMPT (paste from here)

````
You are designing THREE pages of my personal app, one after the other: **1. Rankings, 2. Volumes, 3. Reading Queue**. Finish one completely (questions, prototype, picks file) before you start the next. Load the `huashu-design` skill for this chat and use its craft. Where the skill and this prompt disagree, THIS PROMPT WINS.

# Who and what
I'm Bobi. I'm rebuilding my personal reading app for the Re:Zero light novels ("Re:Zero DB", generation 2: React with TypeScript, Go and Postgres, installable on my phone). It records my reading of the main volumes and side stories, and my ratings of the side stories. You only settle the design. Claude Code builds it, so the result has to be precise: layouts, components, words, states and motion.

Keep it moving: big clear pictures, a recommendation each time, no long texts. But don't rush the decisions: the three pages are not equally big, so they don't get equally many questions.

# The spoiler rule (the most important one)
I have finished Volume 6 and not started Volume 7. You know the whole series; I don't. NEVER write a name, event, place, ability, relationship, camp, chapter title or summary from a later volume: not in the chat, not in mockups, not in sample data, not in file names. Use ONLY the made-up data below (invent more only if clearly made up). A volume above 6 may appear ONLY as its number ("Volume 7"), an arc above 3 only as "Arc 4". No official artwork, and no colour or symbol tied to something I haven't met. If unsure, leave it out and ask.
The attached screenshots of the old app contain real titles. Use them ONLY to see what was on the page. Never repeat or reuse any word of the story content in them.

# How we work (follow this exactly)
- I often dictate by voice: work out garbled words, or ask.
- You ask NUMBERED design questions, each with THREE options: A, B and C. Draw every option IN THE CHAT, each on its own and large enough to judge (an inline HTML or SVG visual), with its letter and one line of explanation directly next to its picture, so I never have to guess which is which. NEVER put options into an artifact.
- For a layout question, show each option on the laptop AND the phone.
- Give a short recommendation per question, then wait. For each page: question 1 (the whole page, three layouts that differ in STRUCTURE) comes alone; after that ask 3 or 4 at a time.
- **The number of questions follows the size of the page: about 8 for Rankings (light), about 12 for Volumes (medium), about 16 for the Reading Queue (the big one). Never more than 18 for one page.** Ask about what I will see and use every day. Settle the small things yourself, following my earlier picks, and list them as "Claude's choices" so I can object. If a question turns out to be already answered by an earlier pick, drop it and don't replace it with a smaller one.
- I answer "2A 3C". If none fits, give me THREE NEW options for that question.
- When a page's questions are settled, build ONE artifact for that page (a device switch: laptop, tablet, phone, 320 px; a state switch; a scene switch with at least four scenes; dark and light; a motion switch), look at your own screenshots and fix the worst thing. I say "ok" or name changes. Then write its picks file and go straight on to the next page.
- The app's look is settled: the attached `tokens.ts` and picks files are the brand. No new palette, fonts or style, nothing from the skill's style library, no pictures from the web or generated. Reply in English. The skill's own files and logs stay out of what you hand over.

# Devices and words
- Phone: Samsung S26, 412 px wide, mostly installed as an app (bottom bar). Laptop: 1280 to 1440 px. Tablet: about 700 to 1000 px. It must also work at 320 px and at 200 % zoom with no sideways scroll.
- English UI. Decimal point (5.08). Dates as "28 Nov 2026". Thousands comma (2,214).
- Words follow the attached `voice-and-tone.md`: plain, warm, short, never cute; buttons are a verb plus an object; sentence case.

# The design language, already built
- A painted scene per season and time of day (12) over a dark, calm deck; the app takes the current scene's palette. Default: summer evening. Design dark first, check Light.
- Text sits only on ground or raised. Action cyan; the primary button is a deep fill with a cyan edge. **Filled bright shapes are scores only** (score chips). Focus ring and "reading now": ember. Danger with words and an icon. All values are in `tokens.ts`.
- Seven score bands colour the score chips; a chip's label is the range, never a colour name.
- Fonts: Alegreya (titles), Alegreya Sans (the rest), Bodoni Moda 500 only for one big number. No bold.
- Components that exist (use them): buttons, icon and toggle buttons, filter chips, underlined tabs, text and search field, a suggest field, select, checkbox, radio group, switch, score chip, status icon and chip, "to confirm" tag, list rows, panels, spirit ribbon (progress), book spines, covers and cover placeholders, empty / error / loading states, snackbar with Undo, tooltips, Lucide icons, bottom sheets and popovers.
- **New since the last design:** real covers and real spines. A spine picture is very tall and narrow (about 1 to 12), white, with a small picture at the top, the title, and the volume number; every volume without one, and every volume I haven't reached, keeps its drawn or plain spine. In mockups draw them as plain made-up spines. Never use or describe a real one.
- Motion: only transform and opacity. Full, Reduced (fades), Off.
- **Laptop:** a sticky top bar (Home, Reading, Side content, Explore, Settings gear); content column at most 1264 px. **Installed phone app:** a bottom bar (Home, Reading, a raised Log button, Side content, Explore). Rankings belongs to Side content; Volumes and Reading Queue belong to Reading.

# Follow what I already picked (attached)
The Side content list is the model for lists: the tall scene band with title and tools on its lower half, the list on the deck, chips with counts, underlined arc tabs, the phone's cards and peek sheet, "Coming back" glow, rows settling in. The Story page is the model for a detail view. Where they already answer a question, say so and don't ask it again.

# On every page
- **No maths in the browser:** every number, date, rank and sentence comes ready-made from the server.
- **Hidden things leave no trace:** no "3 hidden", no gap, no count that doesn't add up. Exception: a volume I haven't reached is listed by its number.
- Offline: the page shows its last copy with "As of 17 Dec 2026, 21:40"; changes are unavailable, with the reason.
- Loading (skeletons), couldn't load, empty, and "changed elsewhere" where something is edited.
- One h1, real headings, everything by keyboard, 44 px targets, never colour alone, changes announced.
- Filters and the open item live in the address, so Back works.

---

# PAGE 1: RANKINGS (`/rankings`)
**What it is for:** "What are my best side stories, and where does this one stand?" I look at the top, scroll, sometimes filter to one arc or camp. Reading only: nothing is edited here.

**What is on it**
- Title `Rankings` and a line: `26 stories scored with v3`.
- One row per scored story: **rank**, name, a detail line (`Arc 3 · after Volume 6 · Camp Harbour`; parts that are empty are left out), **score chip**, `10.43 uncapped` beside a 10.00, status icon. A name opens the story.
- **Order:** score, then uncapped, both falling. The same score and the same uncapped value share a rank, and the next rank skips (6, 6, 8).
- **Filters:** arc, status, camp. My earlier pick for the list: chips and tabs with counts that follow the filters.
- **A footnote** says why several stories can show 10.00 (the scale stops at 10; the uncapped value orders them), and that 1 story has no score, with a link to it.
- The old page was one long list of 102 identical rows, with ranks 1 to 3 in an accent colour. Correct, but dull: my number 1 looked almost like number 60.

**Real size:** 102 scored stories, six at 10.00.

**Questions I expect (about 8)**
1. The whole page: how the top stands out and how the long rest stays quick to scan (for example a podium with covers, groups by score band, or one refined list).
2. The top of the list: how many stories get the special treatment, and what they show.
3. What a rank looks like, and how a shared rank shows.
4. An ordinary row: what is in it, and how 10.00 with its uncapped value reads.
5. When I filter to Arc 3: do ranks start again at 1, keep the overall rank, or show both?
6. Filters: which are always visible, and what the phone does.
7. Whether covers show, and where.
8. Finding my place in 102 rows: score marks while scrolling, a jump, or nothing.

**States:** normal · filtered to one arc · a shared rank · filters with no match · a very long name · no scored stories yet · loading · couldn't load · offline · the phone, scrolled down.

---

# PAGE 2: VOLUMES (`/volumes`, one volume at `/volumes/6`)
**What it is for:** the main story's books. "Where am I in the series, how did each book go, and what did I read around it?" Home's spines already link to a volume.

**The overview**
- Title `6 of 30 volumes read` and a line: `Volume 7 is next · 1,370 mainline pages read`.
- **The shelf:** all 30 spines, grouped by arc (Arc 1: Volume 1; Arc 2: 2–3; Arc 3: 4–9; Arc 4: 10–15; Arc 5: 16–20; Arc 6: 21–25; Arc 7: 26–30). Finished, being read, next, and not reached must look clearly different.
- **The rows**, by arc: small cover, `Volume 6`, state (`Finished`, `Reading now`, `Next`, `Not reached yet`), dates (`3 Oct – 28 Oct 2026`), pages, days read, how many side stories I read after it. An arc's heading has its totals. Arcs I haven't started are folded.

**One volume**
- Cover, spine if it fits the design, and facts: state, dates, pages, days read, pages a day. While reading: the ribbon with `142 of 256 pages` and `Log reading`.
- **Chapters:** one row per part: state, name and title, page range, pages, its own ribbon while reading, the days I read it (small day marks, the finishing day ticked), pages / days / pace. Then a total. Without start pages: `page to fill in`, and `Fill in pages` (the editor is a later page).
- **Side stories read after it:** in the order I read them, with score chip and pages. `Move` (to another volume) and `Add a story`.
- **Scheduled after it:** what my queue has after this volume, with pages left and dates; `#4 in your Reading Queue`, or `Add to queue`.
- **More details**, folded: edition, pages, first text page, notes, and `Edit`.
- **A volume past the next one** shows ONLY its number, its pages if I typed them, and the queue's plan. No cover, spine, notes, dates or chapter titles, and nothing that says more exists.

The old page opened a volume inside the list, in a box about 900 px tall, so the page jumped and I lost my place.

**Questions I expect (about 12)**
1. The whole overview: shelf and rows together (for example the shelf as the hero, the shelf as navigation only, or arcs as shelves of their own).
2. The spines on the shelf: how finished, being read, next and not reached differ, and how 30 of them fit on the phone.
3. A volume's row: what is in it.
4. Arc headings: totals, and what is folded.
5. How the 24 volumes I haven't read look (24 rows that all say "Not reached yet" are boring).
6. Where one volume opens: its own page, a panel beside the list, or in place; what the phone does; how I get to the volume before and after.
7. The volume's top: cover, spine, facts and progress.
8. The order of the parts under it, and what is folded.
9. Chapter rows: how days, pace and the finishing day show without a wall of numbers.
10. Side stories read after it, and scheduled after it: together as one line of time, or two parts.
11. Moving a story to another volume, and adding one.
12. The next volume, with no pages and no start pages yet: what I see and what I can do.

**States:** overview normal · overview with Volume 7 being read · a finished volume · the volume being read (use Volume 6 at 142 of 256) · the next volume, with no pages known · a volume not reached · no chapter start pages · no side stories after it · moving a story · loading · couldn't load · offline · 320 px.

---

# PAGE 3: READING QUEUE (`/queue`)
**What it is for:** my reading plan. "What do I read next, and when am I done?" I open it to move something up, add a story, or see how the finish date moves.

**What is on it**
- **The title is the forecast:** `575 pages left · done by 30 Jan 2027`, and a line: `Day 214 of your journey · at 13.0 pages a day (measured)`.
- **Items in order**, in groups. A volume starts a group; items before the first volume go under `Up first` or a label I typed. Finished items stay in place, faint, with no dates (they are my reading history). Finished groups are folded: `9 items · read`. A group still to come: `4 items · 366 pages left · done by 30 Jan 2027`.
- **An item:** place in the queue, name, score chip if it has one, pages left, status, days needed, projected day and date (`day 185 · 1 Jan 2027`).
- **The current item** (the first unread one): larger, with its ribbon, `142 of 156 pages`, `about 2 reading days`, and `Log reading`.
- **Reordering:** by dragging AND by buttons. Dragging is unreliable on phones, so the buttons must be just as good, also for a long move ("to the top", "after Volume 7"). Dates change at once after a move; the finish date stays the same, because the total does.
- **Planning pace:** `Measured: 13.0 pages a day`. I can type my own; empty means measured. With 20 a day the plan ends on 14 Jan 2027.
- **Adding:** a volume, one of my stories, something typed by hand (a name and pages), or **a story straight from the story library** (about 270 side stories, most unread; picking one also makes it an ordinary entry in my list, Upcoming). Library stories I haven't reached are not offered, and a search for one gives the same "no match" as a title that doesn't exist.
- **An item with no page count** has no date: `pages unknown`, with a way to type them.
- **Removing an item** happens at once, with Undo.
- `Remove finished` existed in the old app. I don't want it offered: it would wipe my history.

**Real size:** 46 items, 45 of them finished, in 6 groups. So today the page is almost all history with one live item, and it should still look good; later it will have 30 live items.

**Questions I expect (about 16)**
1. The whole page: where the current item, the plan and the history stand (for example a timeline by date, a list with a side panel, or the current item as the hero with the plan under it).
2. The forecast at the top: one sentence, a big date, or a small picture of the road to it.
3. The current item: what it shows and what I can do from it.
4. A plan row: what is in it, and how days and dates show without repeating the year on every row.
5. Groups: how a volume and the stories after it belong together, and what a group's heading says.
6. Finished items and groups: how much history shows.
7. Moving an item on the laptop: how dragging looks, and the buttons beside it.
8. Moving an item on the phone: buttons, a "move" mode, or a sheet.
9. Long moves: to the top, after Volume 7, to the end.
10. Seeing what a move changed (dates sliding, a short "2 days earlier" mark, a preview).
11. The pace: where it lives, and how I try one out before saving.
12. Adding: where it starts, and where it opens on the phone.
13. Adding, the search: my stories, volumes and the library in one list or in tabs, and how a library story is told apart.
14. Where a new item lands: at the end, or where I choose; and typing one by hand.
15. Items with unknown pages, and changing pages or a group's label.
16. The page with one live item and 45 finished ones, and the empty page.

**States:** normal (the plan below) · almost everything finished, one live item · empty · an item with unknown pages · while dragging · a phone move · adding, with library results · no match · a pace being tried · my own pace saved · removed, with Undo · changed on my other device · loading · couldn't load · offline (moves wait and are sent later, marked `Waiting to send`) · 320 px.

---

# Made-up sample data (use ONLY this; it matches the other pages' samples)
Today is day 170, Thursday, 17 Dec 2026. 2,214 pages read, so 13.0 pages a day. The version in use is v3.

**Scored stories, in rank order** (rank · name · arc · after volume · camp · score · status):
1 · The Night the Bells Rang · Arc 3 · 6 · Camp Harbour · 10.00 (10.59 uncapped) · Upcoming
2 · The Lantern Keeper's Long Night · Arc 3 · 6 · Camp Harbour · 10.00 (10.43 uncapped) · Reading
3 · Harbour in Winter · Arc 3 · – · – · 10.00 (10.12 uncapped) · Upcoming
4 · The Cartographer Meets Cats · Arc 3 · 5 · Camp Harbour · 9.13 · Completed
5 · A Map Without Names · Arc 2 · – · – · 8.70 · Upcoming
6 · The Salt Merchant's Road · Arc 3 · 5 · Camp Harbour · 8.39 · Completed
6 · The Weaver's Promise · Arc 2 · 4 · Camp Lantern · 8.39 · Upcoming
8 · The Harbour Master's Promise · Arc 3 · 5 · Camp Harbour · 7.99 · Completed
9 · Cassia Counts the Stars · Arc 1 · 1 · Camp Lantern · 7.21 · Completed
10 · The Tabby's Sunny Tricks · Arc 3 · 6 · Camp Lantern · 6.99 · Completed
11 · A Long Morning at the Mill That Takes Two Lines to Read · Arc 1 · 1 · Camp Lantern · 6.80 · Completed
12 · The Quiet Festival · Arc 2 · 3 · Camp Lantern · 6.11 · Upcoming
13 · A Quiet Night Before the Voyage · Arc 3 · 6 · Camp Lantern · 6.06 · Upcoming
14 · The Tinker's Busy Week · Arc 1 · 1 · Camp Harbour · 5.78 · Upcoming
15 · Ashes on the Northern Road · Arc 3 · 6 · Camp Harbour · 5.71 · Reading
16 · The Glass Orchard · Arc 3 · 6 · Camp Harbour · 5.44 · Completed
17 · The Lamplighter's Errand · Arc 1 · 1 · Camp Lantern · 5.08 · Completed
18 · A Lost Letter in the Archive · Arc 2 · 3 · Camp Harbour · 4.69 · Completed
19 · Fenwick's Day Off · Arc 2 · 4 · – · 4.44 · Upcoming
20 · Tea Leaves for Beginners · Arc 2 · 2 · Camp Lantern · 3.93 · Completed
21 · The Lamp-Lit Study Circle · Arc 2 · 2 · Camp Lantern · 3.54 · Completed
22 · Elowen's Winter Lessons · Arc 2 · 2 · Camp Lantern · 2.76 · Completed
23 · A Ferry Too Early · Arc 1 · 1 · Camp Lantern · 1.71 · Completed
24 · The Clerk's Splendid Year · Arc 2 · 2 · Camp Lantern · 1.25 · Completed
25 · The Boathouse Party: Evening Edition · Arc 2 · 2 · Camp Lantern · 1.24 · Bypassed
26 · Notes From the Lighthouse · Arc 2 · – · – · 0.79 · Upcoming
No score: An Alternate Ending (Arc 1, Bypassed).

**Volumes** (pages · dates · days read · pages a day):
1: 198 · 1 Jul – 12 Jul 2026 · 9 · 22.0 | 2: 224 · 15 Jul – 30 Jul · 11 · 20.4 | 3: 236 · 3 Aug – 16 Aug · 10 · 23.6 | 4: 212 · 20 Aug – 1 Sep · 9 · 23.6 | 5: 244 · 6 Sep – 24 Sep · 12 · 20.3 | 6: 256 · 3 Oct – 28 Oct 2026 · 14 · 18.3
Arc totals: Arc 1: 1 of 1 read, 198 pages, 9 days. Arc 2: 2 of 2 read, 460 pages, 21 days. Arc 3: 3 of 6 read, 712 pages, 35 days.
Volume 7: next, 250 pages. Volumes 8 to 30: not reached, pages unknown.

**Volume 6, its chapters** (made-up titles · pages · days · pages a day): Prologue "Low Tide" p. 1–12 · 12 · 0.6 · 20.0 | Chapter 1 "The Harbour Gate" p. 13–64 · 52 · 2.9 · 17.9 | Chapter 2 "Three Lanterns" p. 65–118 · 54 · 3.1 · 17.4 | Chapter 3 "A Bargain in the Rain" p. 119–176 · 58 · 3.2 · 18.1 | Chapter 4 "The Long Crossing" p. 177–238 · 62 · 3.3 · 18.8 | Epilogue "Morning Bells" p. 239–256 · 18 · 0.9 · 20.0. Total 256 pages, 14 days.
**Read after Volume 6:** The Tabby's Sunny Tricks (11 pages, 6.99), The Glass Orchard (11 pages, 5.44), Ashes on the Northern Road (reading, 142 of 156, 5.71), The Lantern Keeper's Long Night (reading, 10 of 197, 10.00).

**The queue** (place · item · pages left · days needed · projected):
Groups Volume 1 to Volume 5: 5, 9, 11, 5 and 7 items, all read.
Group Volume 6: 38 Volume 6 (read) · 39 The Tabby's Sunny Tricks (read) · 40 The Glass Orchard (read) · **41 Ashes on the Northern Road, current, 142 of 156 pages** · 14 left · 1.1 days · day 171, 18 Dec 2026 | 42 The Lantern Keeper's Long Night · 187 left · 14.4 · day 185, 1 Jan 2027 | 43 A Quiet Night Before the Voyage · 8 · 0.6 · day 186, 2 Jan 2027. (6 items, 209 pages left, done by 2 Jan 2027)
Group Volume 7: 44 Volume 7 · 250 · 19.2 · day 205, 21 Jan 2027 | 45 The Quiet Festival · 22 · 1.7 · day 206, 22 Jan 2027 | 46 A Map Without Names · 74 · 5.7 · day 212, 28 Jan 2027 | 47 Autumn Fair programme (typed by hand) · 20 · 1.5 · day 214, 30 Jan 2027. (4 items, 366 pages left, done by 30 Jan 2027)
Total: 575 pages left, done by 30 Jan 2027, 45 reading days.
**With 20 pages a day:** 17 Dec · 27 Dec · 27 Dec 2026 · 8 Jan · 10 Jan · 13 Jan · 14 Jan 2027, 29 reading days.
**Unknown pages:** "The Ferryman's Almanac" (Upcoming, no page count).
**Library results (made up):** "The Net-Mender's Bargain" (Arc 2, 12 pages), "A Bell for the Harbour" (Arc 2, 24 pages), "Snow on the Ferry Rope" (Arc 3, 31 pages, Machine translation).

# What to bring back, after EACH page
1. **`rankings-picks.md`**, then **`volumes-picks.md`**, then **`reading-queue-picks.md`**, shaped like my attached `story-page-picks.md`: my answers with the option chosen; "Claude's choices"; the page on the laptop, the tablet and the phone, top to bottom (components, exact words, sizes, colours as tokens); every state; motion at Full, Reduced and Off; access notes; what the server must send ready-made or accept; where the prototype differs, the file wins; all sample data made up.
2. The prototype as one HTML file (`rankings-prototype.html`, `volumes-prototype.html`, `reading-queue-prototype.html`).
3. Three screenshots each: laptop, phone, and the most special state.
Send me the files of one page before you ask question 1 of the next.

Start now with Rankings, question 1.
````

## PROMPT (to here)

---

## Attach these (from `C:\dev\rezero-db`)
1. `docs/design/side-content-list-picks.md` and `docs/design/story-page-picks.md`
2. `docs/design/side-content-list-prototype/side-content-normal-laptop.png` and `side-content-normal-phone.png`
3. `docs/design/story-page-prototype/story-page-normal-laptop.png`
4. `web/src/design/tokens.ts`
5. `docs/voice-and-tone.md`
6. `docs/gen1-screens/screen-16-rankings-part1of3.jpg`, `screen-06-volumes-part1of2.jpg` and `screen-08-reading-queue.jpg` (layout only: they show real content, and the prompt says never to repeat it)

## Notes for Claude Code (not part of the prompt)
- Files to bring back into `docs/design/`: the three picks files, and `rankings-prototype/`, `volumes-prototype/`, `reading-queue-prototype/`. Each build phase (41, 45, 43) commits its own page's files; the first one also commits this brief.
- The order is 41, 45, 43. The phase numbers don't change.
- Rules: `docs/spec/03-rules-and-maths.md` ("Uncapped score and ties", "Read around a volume", "Reading position and reach", "Reading Queue", "Covers", "Chapter titles", "Chapter maps"). Gen 1's numbers stay exactly as they are.
- "Fill in pages" stays a stand-in until the chapter map editor (47). The queue's ranges and slider come in phase 83.
- Adding a library story to the queue makes an ordinary entry first, then the queue item, in one save.
