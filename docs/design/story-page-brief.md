# Story page: design brief (for Claude in the desktop app)

Written by Claude Code on 24 Dec 2026 (phase 33), for Bobi to paste into a new chat in his project in the Claude desktop app. Bobi's answers come back as `story-page-picks.md` next to this file.

## How to use this file (Bobi)
1. Open a **new chat in your project** in the Claude desktop app.
2. **Attach the files** listed under "Attach these" at the end.
3. **Paste everything between the two lines marked PROMPT**, as it is.
4. Answer in the chat: "question 1, B". If none of the three fits, say so.
5. Bring back the picks file, the prototype's HTML and the screenshots to Claude Code.

---

## PROMPT (paste from here)

````
You are designing one page of my personal app: the Story page. Please use the frontend design skill for this chat.

# Who and what
I'm Bobi. I'm rebuilding my personal reading app for the Re:Zero light novels ("Re:Zero DB", generation 2: React with TypeScript, Go and Postgres, installable on my phone). It records my reading of the main volumes and side stories, and my ratings of the side stories. This chat designs ONE page: a side story's own page, where I see its score and how it was built, how far I've read, its chapters and what it is about. You only settle the design. Claude Code builds it, so the result has to be precise: layouts, components, words, states and motion.

# The spoiler rule (the most important one)
I have finished Volume 6 and not started Volume 7. You know the whole series; I don't. NEVER write a name, event, place, ability, relationship, camp, chapter title or summary from a later volume: not in the chat, not in mockups, not in sample data, not in file names. Use ONLY the made-up data below (invent more only if clearly made up), and no volume above 6. No official artwork, and no colour or symbol tied to something I haven't met. If unsure, leave it out and ask.
The attached screenshots of the old app contain real titles and names. Use them ONLY to see what was on the page and how it was laid out. Never repeat or reuse any word of the story content in them.

# How we work (follow this exactly)
- I often dictate by voice: work out garbled words, or ask.
- You ask NUMBERED design questions, each with THREE options: A, B and C. Draw every option IN THE CHAT, each on its own and large enough to judge (an inline HTML or SVG visual, one per option). NEVER put options into an artifact.
- For a layout question, show each option on the laptop AND the phone, and the tablet when it differs.
- Give a short recommendation per question, then wait. Ask 3 to 5 questions at a time.
- I answer "question 1, B". If none fits, give me THREE NEW options for that question, until one does.
- Only when EVERY question is settled, build ONE artifact with everything I chose (a device switch: laptop, tablet, phone; a state switch for every state below; a scene switch with at least four scenes; a theme switch: dark, light; a motion switch). Not before.
- Then write the picks file described under "What to bring back".

# Devices and words
- Phone: Samsung S26, 412 px wide, mostly installed as an app (bottom bar). Laptop: 1280 to 1440 px. Tablet: about 700 to 1000 px. It must also work at 320 px and at 200 % zoom with no sideways scroll.
- English UI. Decimal point (5.08). Dates as "28 Nov 2026". Thousands comma (2,032).
- Words follow my voice rules (attached `voice-and-tone.md`): plain, warm, short, never cute; buttons are a verb plus an object; sentence case; no "Submit" or "OK"; errors say what happened and what to do; an empty place has a headline, one line and one button.

# The page, part by part
Address `/side-content/{id}`, in the section "Side content". WHAT is on it is fixed; HOW it looks and in which order is for us to decide.

1. **Way back** to the Side content list (the list keeps its filters and scroll place and glows the row I came from).
2. **Title area:** the story's name (the page's one h1; some are very long), status (icon and word), score chip (with "10.43 uncapped" when capped at 10.00; "Unscored" when none), the dashed "to confirm" tag, a detail line ("Side story · Arc 3 · after Volume 6 · Camp Harbour"), and two actions: **Log reading** and **Edit**. Nothing else in the title area. Log reading opens my logging page on this story.
3. **Draft notice** (only when "to confirm"): "Imported, not confirmed yet." plus one line asking me to check the details, characters, camp and places, and a button **Confirm entry**. Design what happens after pressing it (saving, done, failed).
4. **Cover:** 2:3. Most of the time a placeholder ("Not reached yet", "Cover coming") or "No cover". Later: **Set cover** / **Remove cover**, with a line saying what the cover is shared with ("It is the cover of Harbour Lights Vol. 4, shared by 4 stories.").
5. **Files:** the story's attached files (name, size, date added; **Open**, remove) and **Attach file**; an empty line when none; "File missing" when one is gone. File names can be long and must wrap or truncate well. (The file buttons and Set cover arrive in a later phase: design them now so there is room.)
6. **Rating:** a big score chip (+ uncapped), the version ("v3 · Sidecontent Rating Index v3"), "Worth it: Yes / No", one bar per component with its value and range (Character 0 to 5, World 0 to 5, Reach 0 to 5, Craft −3 to +1; note Craft goes below zero, so its bar needs a clear zero point), "Yield 4.88", "Rated on 3 Dec 2026" or "Rated on an unknown date (before dates were kept)", then **Other versions** (version, a tag "Archived" or "Draft", its component values, its score chip) each with its **Shift**: ▲ 0.48, ▼ 0.90 or =. Also: not rated at all, and partly filled (a component missing, so no score).
7. **Reading:** a ribbon (progress line), "10 / 197 pages", Read day, Days taken, Days not read, Pages read, Pages / day, "Read after Volume 6"; the queue ("In the queue · #4", or an **Add to queue** button that arrives later); the list of **sessions** (date, day number, pages from–to, page count, "estimated" and "re-read" tags, a chapter line such as "Chapter 1 · finished Prologue"), each leading to its edit page. Design it for 0 sessions, 3 and 30.
8. **Chapters** (only for stories that track chapters): a heading line ("Chapter 1 of 4 · 42 pages to its end"), one row per part (name, title, pages "4–52", its own progress, finish date, a mark on the current part), marks on the reading ribbon where parts start. Variants: **complete**; **pages to fill in** (some parts have no start page); **problems** (a plain sentence says what to fix); **empty**; **titles hidden** (before I reach them a part shows only "Chapter 3" and pages). An edit button ("Fill in pages") arrives later. Stories that don't track chapters have no panel (a quiet "Track chapters" action arrives later: give it a place).
9. **About the story:** arc, story period ("Arc 3.5", "Prequel"), placement, source type and book, pages, camp; **people** (Main, Supporting; each with "first seen: Vol. 2", "Side stories" or "—") and **places**, as links that open the filtered Side content list; **focus note**, **rating note**, **notes** (free text, can be several paragraphs). I have met only some people in a story: the others leave NO trace at all, no "+ 3 more", no count, no gap.
10. **Delete** at the very end. A story with logged sessions, a queue place or attached files CANNOT be deleted: design how the page says so (and why) and how a delete that is allowed works (confirm first, or delete with Undo; a deleted story goes to a Trash for 30 days, the Trash screen itself comes later).

## Every state
Loading (skeletons shaped like the content) · normal, being read (everything full) · normal, completed · never read (no sessions, unscored, no people met, no notes, no cover: the page must not look broken) · to confirm · confirming / confirmed / confirm failed · delete refused · delete asked / deleted · not found (also a deleted story) · couldn't load (with what to do, an error ID) · offline (decide: the last copy of this story opens with "As of …" and every change is unavailable with its reason, or the page says it needs a connection) · scrolled down a long page · a very long title, a very long note, 30 sessions, 20 people.

## Access
One h1; real headings per part; everything by keyboard; focus never hidden under a sticky bar; 44 px touch targets; never colour alone (bars have their numbers, Shift has its arrow and value); progress bars are decoration next to the written numbers; changes announced (confirmed, deleted).

## No maths in the page
Every number, percentage, score band and sentence arrives from the server as text. If a design needs something new, design it anyway and mark it "needs the server to add this".

## What the server sends today (design should fit it)
```yaml
StoryView:
  id, version, title, status        # upcoming | reading | completed | bypassed | dropped
  arc: { number, label }            # "Arc 3", or its name once I've reached it
  period?, placement?, pages?, source?: { type, book? }, camp?: { id, name }
  toConfirm: boolean
  cover: { shown, placeholder? }
  rating:
    current?: Rating                # missing when not rated
    others: [Rating]
  Rating: { rubric: {code, name, status}, complete, line?: {score + band, uncapped, showUncapped},
            yield?, worthIt?: yes|no, ratedOn?, components: [{code, name, value?, min, max}],
            shift?: {value, direction: up|down|same} }
  reading:
    progress: { started, pagesRead, pagesDone, textPages, pagesLeft, nextPage, furthestPage,
                lastPageLogged, daysTaken, firstDate?, lastDate?, readDay?, lastDay?, pagesPerDay? }
    sessions: [{ id, date, day, from, to, pages, reread, estimated, chapters? }]
    queuePosition?, readAfter?
  chapters?: { state: empty|pages_to_fill|problems|complete, currentLine?,
               parts: [{ name, title?, start?, end?, pagesRead?, pagesDone?, finishedOn?, current }],
               ribbonMarks?: [percent] }
  characters: [{ id, name, role: main|supporting, firstSeen }]   # met only, main first
  locations: [{ id, name }]
  notes: { notes?, focusNote?, ratingNote? }
  files: [{ id, name, type, sizeBytes }]
```
Not sent yet: "Days not read", the words of the cover's "shared by" line, ready-made file sizes and dates added, why a delete is refused, the problem sentences of a chapter map, "File missing".

# Where the page lives
- **Laptop / browser tab:** a sticky top bar (Home, Reading, Side content, Explore, Settings gear); content column max about 1264 px.
- **Phone in a browser tab:** a menu button. **Installed phone app:** a bottom bar (Home, Reading, a raised Log button, Side content, Explore), plus gesture bar and camera cut-out.
- A round floating **Log** button (bottom right) is on this page too: keep it from covering anything. Question worth asking: does it log THIS story here?
- Page changes slide and settle (Full motion), fade (Reduced) or switch (Off).

# The design language (concept 3, "spirit lights through the year"), already built
- A painted scene per season and time of day (12) over a dark, calm deck; the whole app takes the current scene's palette. Default: summer evening. Each has a Light partner: design dark first, check Light.
- Scene palettes (ground / raised / line): summer evening `#1C1B3A / #25244A / #4A477E`; winter night `#0B1228 / #121B36 / #2E3F6E`; autumn morning `#2B2018 / #382A20 / #6A4C34`; spring day `#0F2C2A / #153A37 / #2F6A63`. All values are in the attached `tokens.ts`.
- Text `#EEF2F7`, secondary `#C9D3DE`, muted `#97A6B5`; text sits only on ground or raised. "Line" is decoration; control outlines use edge `#8A98AD`.
- Action cyan `#2EF2FF`; the primary button is a deep fill `#0F3440` with a cyan edge, text `#C8F7FF`, soft glow. **Filled bright shapes are scores only** (score chips): no other control is filled brightly. Focus ring and "reading now": ember `#F0C86A`. Danger `#F27D86` with words and an icon.
- Seven score bands colour the score chips (values in `tokens.ts`); a chip's label is the range ("Score band 5–5.99"), never a colour name.
- Spirit colours for progress bars: `#4F7CFF #BFDDF7 #9AA8FF #B9A0F0 #7CC8FF #4FE0E8 #2EF2FF`.
- Fonts: Alegreya (titles, 400/500), Alegreya Sans (the rest, 400/500), Bodoni Moda 500 only for one big number. No bold.
- Sizes phone / laptop: title 26/34; section 20/24; lead 16/20; body 16/17; label 13/14.
- Components that exist (use them): buttons (primary, secondary, quiet, destructive; 12 px corners, 44 px tall), icon and toggle buttons, filter chips, text field, select, switch, score chip, status icon and chip, "to confirm" tag, ribbon, list rows, panels, empty / error / loading states, snackbar, tooltips, Lucide icons, sheets and popovers.
- Motion: only transform and opacity. Full (slide, settle, a spring), Reduced (fades), Off; the device's reduce-motion setting means Off. Glide `cubic-bezier(0.2, 0.8, 0.2, 1)`, spring `cubic-bezier(0.2, 0.9, 0.3, 1.15)`.
- No third-party fonts or images, no official artwork.

# Follow the Side content list I picked (attached)
This page opens from that list, so it should feel like the same place: the scene band behind the top, open sections on the deck, the header backing and shade, secondary buttons in headers, a slim sticky bar when scrolled, bottom sheets on the phone, popovers on the laptop, "As of …" offline, Undo on a snackbar. Where the list already answers a question, say so and don't ask it again.

# The old page (gen 1), in words
A photo behind the title; "← Side content"; the name with a status-and-score pill and "to confirm"; a detail line; Log reading and Edit. Two columns: a narrow left one (cover with Set cover / Remove cover and the "shared by" line; a Files box) and a wide right one of stacked dark boxes (draft notice; Rating; Reading; Chapters; About the story), then Delete alone at the bottom right. It was complete but very long and boxy, the cover column was mostly empty space, and on a phone it was one endless stack. I want it to fit concept 3 and be quick to read on the phone.

# Made-up sample data (use ONLY this; it matches the list's samples)
Today is day 170, Thursday, 17 Dec 2026. Current version "v3". Others: "v2" (Archived, three components Psychology 0 to 4.5, Lore 0 to 4.5, Delivery −3 to +1, one decimal) and "v4" (Draft).

**Story 1 (being read, the full page):** "The Lantern Keeper's Long Night". Reading · 10.00 (10.43 uncapped) · to confirm · "Side story · Arc 3 · after Volume 6 · Camp Harbour". Cover: placeholder "Cover coming", shared line "It is the cover of Lanternbook 1, used by 1 story." Source: Special volume · Lanternbook 1. 197 pages. Story period: Prequel.
Rating v3: Character 5.00, World 4.80, Reach 4.20, Craft 0.73, Yield 9.70, Worth it: Yes, unknown date. v2 Archived: 4.5 · 4.5 · 1.0, score 10.0, Shift =.
Reading: 10 / 197 · read day 167 (14 Dec 2026) · days taken 3 · days not read 0 · pages read 10 · pages/day 3.3 · read after Volume 6 · In the queue · #4. Sessions: 14 Dec, day 167, pages 1–3, "Prologue · finished Prologue"; 15 Dec, day 168, pages 4–5, "Chapter 1"; 16 Dec, day 169, pages 6–10, "Chapter 1".
Chapters (complete): "Chapter 1 of 4 · 42 pages to its end". Prologue "A Light on the Water" 1–3 (finished 14 Dec); Chapter 1 "The Keeper Counts the Oil" 4–52 (current, 7 of 49 done); Chapter 2 "Fog Over the Quay" 53–101; Chapter 3 "A Letter Unsent" 102–150; Chapter 4 "Morning, at Last" 151–197.
People: Main: Alder (Vol. 1), Gideon (Vol. 5), Fenwick (Side stories). Supporting: Cassia (Vol. 1), Elowen (Vol. 2), Brannoch (—). Places: Harbour Town, The Old Lighthouse, Tidewater Mill. Focus note: "Alder, Gideon | a night in the lighthouse". Notes: two short made-up paragraphs. Files: "lantern-keeper-scan.pdf", 2.4 MB, added 6 Dec 2026.

**Story 2 (completed):** "The Lamplighter's Errand". Completed · 5.08 · to confirm · Arc 1 · after Volume 1 · Camp Lantern · Collection · Harbour Lights Vol. 1 · 10 pages. v3: 2.40 · 1.20 · 2.70 · craft 0.20, Yield 4.88, Worth it: Yes, rated 3 Dec 2026. v2: 2.6 · 1.5 · 0.5 = 4.6, Shift ▲ 0.48. v4 Draft: 5.40, Shift ▲ 0.33. One session: 5 Jul 2026, day 5, pages 1–10, estimated. In the queue · #2. No chapters. No files.

**Story 3 (nothing yet):** "An Alternate Ending". Bypassed · Unscored · to confirm · Web novel. No pages, no placement, no camp, no cover, no sessions, no notes, no files, people: Alder and Cassia. This one CAN be deleted.

**Story 4 (Worth it: No):** "Notes From the Lighthouse". Upcoming · 0.79 · Arc 2. v3: 1.80 · 0.60 · 1.00 · craft −2.11, Yield 2.90, Worth it: No. v2: 1.9 · 0.8 · −1.0 = 1.7, Shift ▼ 0.91. 3 pages, never read.

Long-title case: "A Long Morning at the Mill That Takes Two Lines to Read, and on a Small Phone Rather More Than Two".

# Questions I expect (change them if a better order exists)
A. The top: the scene band (height, what sits on it); title, status, score, tag and detail line; Log reading and Edit; the way back.
B. The overall layout: two columns as before, one column, or a summary rail that stays while the rest scrolls; the order of the parts on each device; tabs or jump links or one long scroll; what folds on the phone; what the slim sticky bar holds.
C. Cover and files: where they go; how a placeholder looks without wasting a column.
D. Rating: how the components are drawn (including Craft around zero), where Yield, Worth it and the date sit, how other versions and Shift are shown.
E. Reading and chapters: the summary numbers; the ribbon with chapter marks; long session lists; chapters separate or combined with reading; unfilled and broken maps.
F. About: facts, people, places, notes.
G. Actions and states: the draft notice and Confirm entry; Delete (allowed and refused); offline; loading, not found, couldn't load; motion.

# What to bring back to Claude Code
When all is settled and the one artifact is built, write ONE file, `story-page-picks.md`, shaped like my attached `side-content-list-picks.md`:
- my answers, numbered like the questions, with the option chosen and a short description;
- the page on the laptop, the tablet and the phone, top to bottom: components, exact words, sizes, colours (tokens only; name and contrast-check any new value);
- every state; motion at Full, Reduced and Off; access notes;
- what the server must send ready-made, and what today's contract above doesn't send;
- where the prototype differs, the file wins; list the prototype's files; all sample data made up.
Give me the artifact's HTML and a few screenshots too (laptop normal, phone normal, the rating part, the never-read story).
````

## PROMPT (to here)

---

## Attach these (from `C:\dev\rezero-db`)
1. `docs/design/side-content-list-picks.md` (the look to follow).
2. `docs/design/side-content-list-prototype/side-content-normal-laptop.png` and `side-content-normal-phone.png`.
3. `web/src/design/tokens.ts`.
4. `docs/voice-and-tone.md`.
5. `docs/gen1-screens/screen-11-story-finished.jpg`, `screen-12-story-reading-part1of2.jpg`, `screen-12-story-reading-part2of2.jpg` (layout only: they show real content, and the prompt says never to repeat it).

## Notes for Claude Code (not part of the prompt)
- Today `/side-content/$id` is a stand-in (`web/src/pages/side-content/StandIns.tsx`). Phase 33 builds over it with made-up data; phase 34 adds the server.
- Unmet names: `03` and `04` describe gen 1's "+ N names not met yet". Gen 2 sends no count (D8), so the brief asks for none.
- Set cover, attach and remove files belong to the media phase; Add to queue, Track chapters and the map editor to their own phases; Edit to phases 35 and 36.
- `GET /views/stories/{id}` exists since phase 9. Phase 34 needs at least the "not sent yet" list in the prompt, plus Confirm entry and Delete routes.
