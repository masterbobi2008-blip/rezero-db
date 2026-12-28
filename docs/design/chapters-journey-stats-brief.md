# Chapter map editor, Journey and Stats: one design brief for three pages

Written in the planning chat on 28 Dec 2026 (design phases 46, 48 and 51, in that order), for Bobi to paste into ONE new chat in his project. The builds follow: 47, 49, 50 and 52. **These phases ship no app code.**

## How to use this file (Bobi)
1. Open a **new chat in your project**.
2. **Attach the files** listed at the end.
3. **Paste everything between the two PROMPT lines**, as it is.
4. Answer in the chat: "2A 3C 4B". If none fits, say so.
5. After each page, save its files in `docs\design\` (names under "What to bring back"), but not while Claude Code is building.

---

## PROMPT (paste from here)

````
You are designing THREE pages of my personal app, one after the other: **1. the Chapter map editor (small), 2. Journey (the big one), 3. Stats**. Finish one completely (questions, prototype, picks file) before you start the next. Load the `huashu-design` skill for this chat and use its craft. Where the skill and this prompt disagree, THIS PROMPT WINS.

# Who and what
I'm Bobi. I'm rebuilding my personal reading app for the Re:Zero light novels ("Re:Zero DB", generation 2: React with TypeScript, Go and Postgres, installable on my phone). It records my reading of the main volumes and side stories, and my ratings of the side stories. You only settle the design. Claude Code builds it, so the result has to be precise: layouts, components, words, states and motion.

# The spoiler rule (the most important one)
I have finished Volume 6 and not started Volume 7. You know the whole series; I don't. NEVER write a name, event, place, ability, relationship, camp, chapter title or summary from a later volume: not in the chat, not in mockups, not in sample data, not in file names. Use ONLY the made-up data below (invent more only if clearly made up). A volume above 6 may appear ONLY as its number ("Volume 7"), an arc above 3 only as "Arc 4". No official artwork, and no colour or symbol tied to something I haven't met. If unsure, leave it out and ask.
The attached screenshots of the old app contain real titles. Use them ONLY to see what was on the page. Never repeat or reuse any word of the story content in them.

# How we work (follow this exactly)
- I often dictate by voice: work out garbled words, or ask.
- You ask NUMBERED design questions, each with THREE options: A, B and C. Draw every option IN THE CHAT, each on its own and large enough to judge (an inline HTML or SVG visual), with its letter and one line of explanation directly next to its picture, so I never have to guess which is which. NEVER put options into an artifact.
- For a layout question, show each option on the laptop AND the phone.
- Give a short recommendation per question, then wait. For each page: question 1 (the whole page, three layouts that differ in STRUCTURE) comes alone; after that ask 3 or 4 at a time.
- **How many questions: about 6 for the editor, about 20 for Journey, about 15 for Stats.** Never more than 22 for one page.
- **You decide much less on your own than last time.** Last night Claude settled about a dozen things per page by itself, and that was too much. So:
  - Anything I will SEE, PRESS or WAIT for is a question, not your choice: what is open or folded at first, what is left out on the phone, what a tap does, where something lands after a change, what fades or goes away by itself, the opening animation.
  - Yours are only the invisible things: spacing, contrast, focus order, screen-reader words, edge cases at 320 px. **At most 5 "Claude's choices" per page** that I could notice, each in one plain sentence.
  - Before you build the prototype, ask the small visible ones that are left as ONE quick round: numbered, one line each, with your suggestion, answered "all yes" or "3 no". That round doesn't count towards the number above.
- I answer "2A 3C". If none fits, give me THREE NEW options for that question.
- When a page's questions are settled, build ONE artifact for that page (a device switch: laptop, tablet, phone, 320 px; a state switch; a scene switch with at least four scenes; dark and light; a motion switch), look at your own screenshots and fix the worst thing. I say "ok" or name changes. Then write its picks file and go straight on to the next page.
- The app's look is settled: the attached `tokens.ts` and picks files are the brand. No new palette, fonts or style, nothing from the skill's style library, no pictures from the web or generated. Reply in English. The skill's own files and logs stay out of what you hand over.

# Devices and words
- Phone: Samsung S26, 412 px wide, mostly installed as an app (bottom bar). Laptop: 1280 to 1440 px. Tablet: about 700 to 1000 px. It must also work at 320 px and at 200 % zoom with no sideways page scroll (a wide chart may scroll inside its own box).
- English UI. Decimal point (5.08). Dates as "28 Nov 2026". Thousands comma (2,214).
- Words follow the attached `voice-and-tone.md`: plain, warm, short, never cute; buttons are a verb plus an object; sentence case.

# The design language, already built
- A painted scene per season and time of day (12) over a dark, calm deck; the app takes the current scene's palette. Default: summer evening. Design dark first, check Light.
- Text sits only on ground or raised. Action cyan; the primary button is a deep fill with a cyan edge. **Filled bright shapes are scores only** (score chips and the score chart). Focus ring and "reading now": ember. Danger with words and an icon. All values are in `tokens.ts`.
- Seven score bands; a chip's label is the range, never a colour name.
- Fonts: Alegreya (titles), Alegreya Sans (the rest), Bodoni Moda 500 only for one big number. No bold.
- Components that exist (use them): buttons, icon and toggle buttons, filter chips, underlined tabs, text, number and search fields, select, switch, checkbox, score chip, status icon and chip, list rows, panels, the spirit ribbon (progress), spirit lights (the Daily Log's round day cells, brighter with more pages), real book spines on a wooden plank, covers and their placeholders, empty / error / loading states, snackbar with Undo, tooltips, Lucide icons, bottom sheets and popovers.
- In mockups draw spines and covers as plain made-up ones. Never use or describe a real one.
- Motion: only transform and opacity. Full, Reduced (fades), Off.
- **Laptop:** a sticky top bar (Home, Reading, Side content, Explore, Settings gear); content column at most 1264 px. **Installed phone app:** a bottom bar (Home, Reading, a raised Log button, Side content, Explore). All three pages belong to Reading.

# Follow what I already picked (attached)
- **Volumes** (new, built last night): one long shelf is the hero, only my arc is open, one volume opens under the shelf with its chapters, days and pace, and the stories read after it.
- **Daily Log**: the strip of figures, the calendar of spirit lights by month, the diary.
- **Story page** and **Side content list**: headers, sheets, popovers, the slim bar.
Where they already answer a question, say so and don't ask it again. I usually pick the simple, calm option; numbers I rarely need can wait behind a press.

# On every page
- **No maths in the browser:** every number, date and sentence comes ready-made from the server.
- **Hidden things leave no trace:** no "3 hidden", no gap, no count that doesn't add up. Exception: a volume I haven't reached may be listed by its number.
- **Every chart can also be shown as a table.** Never colour alone. A chart's title says what it shows in words.
- Offline: the page shows its last copy with "As of 17 Dec 2026, 21:40"; changes are unavailable, with the reason.
- Loading (skeletons), couldn't load, empty, and "changed elsewhere" where something is edited.
- One h1, real headings, everything by keyboard, 44 px targets, changes announced.
- Tabs, filters and the open item live in the address, so Back works.

---

# PAGE 1: CHAPTER MAP EDITOR (`/volumes/6/chapters`, `/side-content/{id}/chapters`)
**What it is for:** I type on which page each chapter of a book starts. From that the app works out where I am in a chapter, and my days and pace per chapter. I do it once per book, with the paper book or PDF beside me, usually right when I start it. So: type six numbers fast, see that they are right, save, gone.

**Where it is opened from (already built, today greyed out):** `Fill in pages` on a volume and on a story, `Add start page` and `Fix the pages` on a story's chapter row, `Track chapters` on a story that doesn't track them yet.

**What is in it**
- One row per part: its kind (Prologue, Chapter, Interlude, Epilogue, Other), number, title, **the page it starts on**, and the worked-out end (`to p. 64 · 52 pages`).
- Most books already have their parts and titles filled in; only the start pages are missing. A title the app hides from me (a book I haven't started) is not shown, and the row says nothing about it.
- **`Start pages in order`:** one field where I type them all at once, `1 13 65 119 177 239`, with any separator.
- Add a part, remove one, move one up or down, change its kind, number or title.
- **Rules:** the first part starts on the first text page; every start is after the one before; none is past the last page. A problem is a plain sentence at its row that says what to do, and Save waits until it is fixed. Missing start pages are fine: they save as they are.
- For a side story: the switch `Track chapters`, and attaching a prepared map from a book the app already knows.
- The last page and first text page belong to the book; show them, with a link to where they are changed.

**Questions I expect (about 6)**
1. The whole thing: a page of its own, a sheet or panel over the volume, or editing right in the volume's chapter list; and what the phone does.
2. Typing fast: all numbers in one field, one field per row that jumps to the next, or both.
3. A row: what shows at first, and where the rare things are (kind, title, move, remove, add).
4. Checking: how I see at a glance that the pages are right (for example a ribbon that fills as I type, or the ends beside the starts).
5. A problem: how it shows, and what Save does.
6. A side story: `Track chapters` and a prepared map.

**States:** nothing typed yet · half typed · all typed and right · two problems · a hidden title · no parts at all · a side story with tracking off · a prepared map offered · saving · saved · changed elsewhere · leaving with unsaved changes · offline · the phone with the number keyboard open.

---

# PAGE 2: JOURNEY (`/journey`), the big one
**What it is for:** the story of my reading, over TIME. "When did I read what, how long did an arc take, where were the breaks?" Home's day number leads here.

**The most important thing to settle first:** the old Journey had two tabs, `Volumes` and `Timeline`. Since last night the Volumes page shows every volume with its pages, days, pace and chapters, and the Daily Log shows every day. So Journey must not be a third copy of the same tables. What only Journey can show is the shape of time: arcs side by side, volumes and side stories taking turns, breaks, how the pace changed. Question 1 should offer three really different answers to that.

**Everything it holds (keep all of it reachable; how prominent is for us to decide)**
- **Per started arc:** its first and last day, dates, days so far, reading days and days not read, pages.
- **The arc chart:** one row per started volume, a bar from its first to its last day, a mark for every reading day, a mark where a chapter was finished; a lane for side-story days; month marks.
- **The day bar:** every day of an arc in one line: volume, side stories, both, or not read. Pressing or resting on a day shows its date, day number, what I read and the pages, with a way to that day in the Daily Log.
- **The blocks:** for each volume and for "side stories after Volume N": the days I read, the days I didn't between first and last, how many of each, from and to. In TWO numberings: the day of my whole journey, and the day within the arc. Day lists are ranges: `1–4, 6–8, 10, 12`. These numbers also stand in my Google Sheet, so they must be complete, but they are for looking something up, not for looking at.
- **The volume table:** pages, first text page, edition, dates, days, pages a day, and the arc's total. The Volumes page has most of it now: suggest what stays here and what is only a link.
- Editing a volume's pages, first text page, edition and cover (one form; it may live on the Volumes page instead).
- Arcs I haven't started are named by number at most.

**Questions I expect (about 20)**
1. The whole page: what Journey is, now that Volumes exists (for example one long timeline I travel along, a chapter per arc, or two tabs like before).
2. The top: what greets me (the day number, a sentence, the whole journey in one line).
3. The whole journey at a glance: how 170 days, and later 600, fit in one picture.
4. Time's direction: newest or oldest first, left to right or top to bottom, on the laptop and on the phone.
5. How an arc begins and ends in it, and what its heading says.
6. How a volume looks in it (a bar, its spine, its cover), and how long it took.
7. How side stories look between volumes, and how a day with both looks.
8. Breaks: how days without reading look (calm, never red or guilty), and whether long ones are named or shortened.
9. The strength of a day: only read or not, or brighter with more pages.
10. Finished chapters: marks in it, and whether they carry names.
11. Pressing a day: what opens, and where it leads.
12. Pressing a volume or a story: what opens.
13. The arc chart: part of the same picture, or its own, opened when wanted.
14. The arc in numbers: which three or four stand beside it.
15. The blocks with their day lists: where they live, and how they read.
16. The two numberings: both, one with a switch, or one with the other on request.
17. The volume table: what stays here, and where editing happens.
18. Moving through a long journey: jumping to an arc or month, and where the page opens.
19. The arc I'm in now: how "now" and "so far" show, and what stands after today.
20. The opening animation, and what it does the second time.

**States:** normal (Arc 3 in progress) · an arc just started · day 1, nothing read yet · a long break in the middle · today already logged · a day opened, on the laptop and the phone · blocks open · the table view of the chart · loading · couldn't load · offline · 320 px · imagine day 600 with seven arcs.

---

# PAGE 3: STATS (`/stats`)
**What it is for:** "How is my reading going, in numbers?" I look at it now and then, out of curiosity. It should have one clear thing to say, some charts worth looking at, and the rest within reach.

**What is on it**
- **The title is a sentence that is always true:** `2,214 pages read in 170 days`. Under it `13.0 pages a day · 19.3 per reading day`.
- **Four figures:** days counted, reading days (and rest days), total pages, pages per reading day. The Daily Log's strip has similar ones, so suggest what is different here.
- **Pages per week,** Monday to Sunday, a bar per week, empty weeks too. The first and the current week are part weeks and look lighter.
- **Total pages over time,** one line, marked where each volume was finished.
- **Score distribution:** how many of my side stories are in each of the seven score bands, in the band colours, with the number of unscored ones.
- **More stats:** stories still to read, stories by status, pages of side stories read and still to read with the share read, average days per volume, the average score of what I've read and of what is still to read, and the 8 best stories still to read. Each leads to the list behind it.
- **Later (not now, but leave a place):** personal records (best day, best week, busiest month, longest streak), and a switch between this year and all time. Phase 84 builds them.

**Questions I expect (about 15)**
1. The whole page: three structures (for example one big chart with the rest under it, a grid of panels, or a story you scroll through).
2. The top: the sentence, a big number, and what stands under it.
3. The figures: which ones, how many, given the Daily Log already has some.
4. Pages per week: bars, lights or something calmer; how part weeks and empty weeks look.
5. What a pressed week shows.
6. Total pages over time: how volumes are marked (numbers, small spines, flags), and whether arcs show.
7. Whether the two time charts share one time axis or stand apart.
8. A longer journey: what the charts do with 25, 80 or 150 weeks, on the phone too.
9. Score distribution: bars, columns or stacked chips, and what pressing a band does.
10. Volumes against side stories: whether and how the split shows.
11. More stats: folded, on tabs, or simply further down.
12. How these small facts look: a table, sentences, or small figures.
13. The best stories still to read: here, or only a link to Rankings.
14. Show as a table: where that switch is.
15. The opening animation of the charts.

**States:** normal · day 1, nothing logged · one volume only · a week pressed · a chart as a table · More stats open · no scored stories · loading · couldn't load · offline · 320 px · imagine week 90.

---

# Made-up sample data (use ONLY this; it matches the other pages' samples)
Today is day 170, Thursday, 17 Dec 2026; day 1 was 1 Jul 2026. 2,214 pages: 1,370 from volumes, 844 from side stories. 115 reading days, 55 rest days. 13.0 pages a day, 19.3 per reading day. Best day: 13 Aug, day 44, 34 pages. Current streak 5 days, longest 8 (15 to 22 Aug). Last 7 days: 15.9 pages a day.

**Volumes** (pages · dates · days read · pages a day): 1: 198 · 1 Jul – 12 Jul 2026 · 9 · 22.0 | 2: 224 · 15 Jul – 30 Jul · 11 · 20.4 | 3: 236 · 3 Aug – 16 Aug · 10 · 23.6 | 4: 212 · 20 Aug – 1 Sep · 9 · 23.6 | 5: 244 · 6 Sep – 24 Sep · 12 · 20.3 | 6: 256 · 3 Oct – 28 Oct 2026 · 14 · 18.3. First text page 1, except Volume 2 (13). Volume 7 is next, 250 pages. Volumes 8 to 30: not reached.

**Arcs:**
Arc 1 · day 1 to 14 · 1 Jul – 14 Jul · 14 days · 10 active, 4 not read · 227 pages
Arc 2 · day 15 to 50 · 15 Jul – 19 Aug · 36 days · 26 active, 10 not read · 537 pages
Arc 3 · day 51 to 170 so far · 20 Aug – 17 Dec 2026 · 120 days so far · 79 active, 41 not read · 1,450 pages

**Blocks** (days of the whole journey: read | not read | how many of each; the day within the arc = the day minus 0, 14 or 50):
Volume 1: 1–4, 6–8, 10, 12 | 5, 9, 11 | 9 and 3
Side stories after Volume 1: 12–13 | – | 2 and 0 (day 12 has both)
Volume 2: 15–16, 18–20, 22–23, 25, 27, 29–30 | 17, 21, 24, 26, 28 | 11 and 5
Side stories after Volume 2: 31, 33 | 32 | 2 and 1
Volume 3: 34–37, 39–40, 42, 44, 46–47 | 38, 41, 43, 45 | 10 and 4
Side stories after Volume 3: 48–50 | – | 3 and 0
Volume 4: 51–53, 55–56, 58, 60–61, 63 | 54, 57, 59, 62 | 9 and 4
Side stories after Volume 4: 64–65, 67 | 66 | 3 and 1
Volume 5: 68–70, 72–73, 75, 77–78, 80, 82, 84, 86 | 71, 74, 76, 79, 81, 83, 85 | 12 and 7
Side stories after Volume 5: 87–88, 90, 92–93 | 89, 91 | 5 and 2
Volume 6: 95–96, 98–99, 101, 103, 105–106, 108, 110, 113, 115, 118, 120 | 97, 100, 102, 104, 107, 109, 111–112, 114, 116–117, 119 | 14 and 12
Side stories after Volume 6: 121–122, 124–125, 127–128, 130–131, 133–134, 136–138, 140–141, 143–144, 146–147, 149–151, 153–154, 156–157, 159–160, 162–164, 166–170 | the days between | 36 and 14
For "a long break", invent one of 19 days.

**Pages per week** (Monday): 29 Jun 88 (part week) · 6 Jul 126 · 13 Jul 89 · 20 Jul 86 · 27 Jul 92 · 3 Aug 145 · 10 Aug 91 · 17 Aug 106 · 24 Aug 123 · 31 Aug 91 · 7 Sep 115 · 14 Sep 73 · 21 Sep 67 · 28 Sep 90 · 5 Oct 61 · 12 Oct 77 · 19 Oct 36 · 26 Oct 90 · 2 Nov 95 · 9 Nov 85 · 16 Nov 62 · 23 Nov 80 · 30 Nov 78 · 7 Dec 95 · 14 Dec 73 (part week)
**Total pages** at the end of the day each volume was finished: Vol. 1 214 · Vol. 2 451 · Vol. 3 717 · Vol. 4 976 · Vol. 5 1,261 · Vol. 6 1,594. At month ends: Jul 469 · Aug 946 · Sep 1,327 · Oct 1,629 · Nov 1,980 · today 2,214.
**Score bands** (26 scored stories, 1 without a score): 0–1.99: 4 · 2–3.99: 3 · 4–4.99: 2 · 5–5.99: 4 · 6–7.99: 6 · 8–8.99: 3 · 9–10: 4. Average 5.85.
**More stats:** 27 stories: Completed 14, Upcoming 9, Reading 2, Bypassed 2, Dropped 0, so 11 still to read. Pages of side stories: 844 read, 609 still to read, 58 % read. Average days per volume 10.8. Average score of the completed ones 5.35, of those still to read 6.91. Best still to read: The Night the Bells Rang 10.00 (10.59 uncapped) · The Lantern Keeper's Long Night 10.00 (10.43) · Harbour in Winter 10.00 (10.12) · A Map Without Names 8.70 · The Weaver's Promise 8.39 · The Quiet Festival 6.11 · A Quiet Night Before the Voyage 6.06 · The Tinker's Busy Week 5.78.

**A day pressed:** 13 Aug 2026 · Thursday · day 44 · 34 pages · Volume 3, p. 158–191.
**A day with both:** 12 Jul 2026 · Sunday · day 12 · Volume 1 finished, then "Cassia Counts the Stars" (9 pages).

**Volume 6, its parts** (made-up titles · start page): Prologue "Low Tide" 1 · Chapter 1 "The Harbour Gate" 13 · Chapter 2 "Three Lanterns" 65 · Chapter 3 "A Bargain in the Rain" 119 · Chapter 4 "The Long Crossing" 177 · Epilogue "Morning Bells" 239. Last page 256.
Problems to show: Chapter 2 starts on 11 (before Chapter 1); the Epilogue starts on 266 (past the last page).
**A side story:** "The Lantern Keeper's Long Night", 197 pages, 4 parts, tracking off.

# What to bring back, after EACH page
1. **`chapter-editor-picks.md`**, then **`journey-picks.md`**, then **`stats-picks.md`**, shaped like my attached `volumes-picks.md`: my answers with the option chosen; the quick round; "Claude's choices" (at most 5 I could notice); the page on the laptop, the tablet and the phone, top to bottom (components, exact words, sizes, colours as tokens); every state; motion at Full, Reduced and Off; access notes; what the server must send ready-made or accept; where the prototype differs, the file wins; all sample data made up. For Journey, say which part belongs to phase 49 and which to 50.
2. The prototype as one HTML file (`chapter-editor-prototype.html`, `journey-prototype.html`, `stats-prototype.html`).
3. Three screenshots each: laptop, phone, and the most special state.
Save them in `C:\dev\rezero-db\docs\design\` when I say so. Send me the files of one page before you ask question 1 of the next.

Start now with the Chapter map editor, question 1.
````

## PROMPT (to here)

---

## Attach these (from `C:\dev\rezero-db`)
1. `docs/design/volumes-picks.md`, `docs/design/daily-log-picks.md` and `docs/design/story-page-picks.md`
2. `docs/design/volumes-prototype/volumes-overview-laptop.png` and `volumes-being-read-laptop.png`
3. `docs/design/daily-log-prototype/daily-log-normal-laptop-and-phone.png`
4. `web/src/design/tokens.ts`
5. `docs/voice-and-tone.md`
6. `docs/gen1-screens/screen-07-volume-chapter-map.jpg`, `screen-04-journey-volumes.jpg`, `screen-05-journey-timeline.jpg` and `screen-09-stats.jpg` (layout only: they show real content, and the prompt says never to repeat it)

## Notes for Claude Code (not part of the prompt)
- Files to bring back into `docs/design/`: the three picks files, and `chapter-editor-prototype/`, `journey-prototype/`, `stats-prototype/`. The first build phase also commits this brief.
- The build order is 47, 49, 50, 52. If Bobi's picks drop the two tabs, 49 and 50 are split by what `journey-picks.md` says, and the numbers stay.
- Rules: `docs/spec/03-rules-and-maths.md` ("The journey", "The timeline", "Weeks", "Daily stats", "Home and Stats", "Chapter maps", "Chapter titles"). Gen 1's numbers stay exactly as they are; `journey-timeline` in the golden files is the check, however the page looks.
- Personal records and the year switch are phase 84, not these.
