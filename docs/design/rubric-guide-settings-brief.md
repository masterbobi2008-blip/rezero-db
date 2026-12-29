Rubric, Rubric versions, How it's calculated, Settings: one design brief

Written in the planning chat on 28 Dec 2026 (design phases 59, 62, 64 and 67, in that order), for Bobi to paste into ONE new chat in his project. The builds follow: 60, 61, 63, 65, 66 and 68. These phases ship no app code.

How to use this file (Bobi)
Open a new chat in your project.
Attach all the files in the attach folder.
Paste everything between the two PROMPT lines, as it is.
Answer in the chat: "2A 3C 4B". If none fits, say so.
After each page, keep its files in Downloads while Claude Code is building. Save them in docs\design\ when it is done.
PROMPT (paste from here)
You are designing pages of my personal app, one after the other: **1. Rubric (the big one), 2. an older or trial Rubric version (small), 3. How it's calculated (small), 4. Settings (big)**. Finish one completely (questions, prototype, picks file) before you start the next. Load the `huashu-design` skill for this chat and use its craft. Where the skill and this prompt disagree, THIS PROMPT WINS.

# Who and what
I'm Bobi. I'm rebuilding my personal reading app for the Re:Zero light novels ("Re:Zero DB", generation 2: React with TypeScript, Go and Postgres, installable on my phone). It records my reading of the main volumes and side stories, and my ratings of the side stories. You only settle the design. Claude Code builds it, so the result has to be precise: layouts, components, words, states and motion.

# The spoiler rule (the most important one)
I have finished Volume 6 and not started Volume 7. You know the whole series; I don't. NEVER write a real character, place, event, ability, relationship, camp, story title, chapter title or summary: not in the chat, not in mockups, not in sample data, not in file names. Use ONLY the made-up data below (invent more only if clearly made up). A volume above 6 may appear ONLY as its number. No official artwork. If unsure, leave it out and ask.
The attached screenshots of the old app contain real story titles. Use them ONLY to see what was on the page. Never repeat or reuse any story title in them.

# How we work (follow this exactly)
- I often dictate by voice: work out garbled words, or ask.
- You ask NUMBERED design questions, each with THREE options: A, B and C. Draw every option IN THE CHAT, each on its own and large enough to judge (an inline HTML or SVG visual), with its letter and one line of explanation directly next to its picture. NEVER put options into an artifact.
- For a layout question, show each option on the laptop AND the phone.
- Give a short recommendation per question, then wait. For each page: question 1 (the whole page, three layouts that differ in STRUCTURE) comes alone; after that ask 3 or 4 at a time.
- **How many questions: about 15 for Rubric, about 6 for a Rubric version, about 6 for How it's calculated, about 14 for Settings.** Never more than 18 for one page. If a pick from an earlier page already answers one, say so and drop it.
- Anything I will SEE, PRESS or WAIT for is a question, not your choice. Yours are only the invisible things: spacing, contrast, focus order, screen-reader words, edge cases at 320 px. **At most 5 "Claude's choices" per page** that I could notice, each in one plain sentence.
- Before you build the prototype, ask the small visible ones that are left as ONE quick round: numbered, one line each, with your suggestion, answered "all yes" or "3 no". That round doesn't count towards the number above.
- I answer "2A 3C". If none fits, give me THREE NEW options for that question.
- When a page's questions are settled, build ONE artifact for that page (a device switch: laptop, tablet, phone, 320 px; a state switch; a scene switch with at least four scenes; dark and light; a motion switch), look at your own screenshots and fix the worst thing. I say "ok" or name changes. Then write its picks file and go straight on to the next page.
- The app's look is settled: the attached `tokens.ts` and picks files are the brand. No new palette, fonts or style, nothing from the skill's style library, no pictures from the web or generated. Reply in English. The skill's own files and logs stay out of what you hand over.

# Devices and words
- Phone: Samsung S26, 412 px wide, mostly installed as an app (bottom bar). Laptop: 1280 to 1440 px. Tablet: about 700 to 1000 px. It must also work at 320 px and at 200 % zoom with no sideways scroll.
- English UI. Decimal point. v3 and v4 scores have two decimals (5.08), v2 scores one (4.6). A real minus sign (−2.11). Dates as "28 Nov 2026". Thousands comma.
- Words follow the attached `voice-and-tone.md`: plain, warm, short, never cute; buttons are a verb plus an object; sentence case.

# The design language, already built
- A painted scene per season and time of day (12) over a dark, calm deck; the app takes the current scene's palette. Default: summer evening. Design dark first, check Light.
- Text sits only on ground or raised. Action cyan; the primary button is a deep fill with a cyan edge. **Filled bright shapes are scores only** (score chips). Focus ring and "reading now": ember. Danger with words and an icon. All values are in `tokens.ts`.
- Seven score bands colour the score chips; a chip's label is the range, never a colour name.
- Fonts: Alegreya (titles), Alegreya Sans (the rest), Bodoni Moda 500 only for one big number. No bold.
- Components that exist (use them): buttons, icon and toggle buttons, filter chips, underlined tabs, text and search fields, a date field, select, checkbox, radio group, switch, score chip, status icon and chip, list rows, panels, the side panel and its phone sheet (Characters), windows, the ⋮ menu, empty / error / loading states, snackbar with Undo, tooltips, Lucide icons, bottom sheets and popovers.
- Motion: only transform and opacity. Full, Reduced (fades), Off.
- **Laptop:** a sticky top bar (Home, Reading, Side content, Explore, Settings gear); content column at most 1264 px. **Installed phone app:** a bottom bar (Home, Reading, a raised Log button, Side content, Explore).
- **Explore is a menu, and its pages have tabs at the top** (`section-pages-picks.md`): Characters, Locations, Camps, `Rubric`, `How it's calculated` (on the phone `Maths`). Pages 1 and 3 have those tabs. A single Rubric version has none; it has a way back to Rubric, like a single volume. Settings has none either.

# Follow what I already picked (attached)
- **Story page** (rating part): the component bars on ONE scale from −3 to +5 with a zero line, and the score **built up like a sum**: Character, World, Reach, then Yield, then Craft, then the score chip with Worth it. The Rubric must speak the same language.
- **Stats**: one stage with three buttons; the scores by group are already a chart there, and a pressed group lists its stories. Small facts folded away.
- **Characters, Locations, Camps**: one big number or only the title at the top; what I press opens beside it, on the phone in a sheet; rare things behind ⋮; a picture that shows what will happen before I say yes (the merge).
Where they already answer a question, say so and don't ask it again. I usually pick the simple, calm option: few numbers at rest, the rest behind one press.

# On every page
- **No maths in the browser:** every number, bar and sentence comes ready-made from the server.
- **Hidden things leave no trace:** no "3 hidden", no gap, no count that doesn't add up.
- Offline: the page shows its last copy with "As of 17 Dec 2026, 21:40"; changes are unavailable, with the reason.
- Loading (skeletons), couldn't load, empty, and "changed elsewhere" where something is edited.
- One h1, real headings, everything by keyboard, 44 px targets, never colour alone, changes announced.
- What is open lives in the address, so Back works.

---

# PAGE 1: RUBRIC (`/rubric`), the big one
**What it is for:** "How do I score a side story, and how have I been scoring?" It is my own scoring system, made by me, and I'm proud of it. I open it when I rate a story and forgot what a part means, or when I want to change the system. It should feel like the rules of something well made, not like a statistics page.

**The system (v3, Current since 28 Nov 2026, full name "Sidecontent Rating Index v3")**
- Four parts: **Character**, **World**, **Reach** (0 to 5 each) and **Craft** (−3 to +1).
- Character, World and Reach are sorted from high to low: Top, Mid, Low. **Yield = (5 × Top + 2 × Mid + Low) ÷ 4.** So what a story does best counts most.
- **Score = Yield + Craft**, kept between 0 and 10, shown with two decimals. The value before that limit is the "uncapped" score; it orders the stories that stand at 10.00.
- **Worth it** is No only when Craft is −2 or lower and Yield is under 3. Otherwise Yes.
- What each part means (my own text, can be edited):
  - Character: items weighted 0.50 / 0.75 / 1.00 / 1.25 / 1.50: Focus, Interiority, New (canon), Pressure, Origin. Plus Substance: −0.25 + 0.5 × page share.
  - World: the same weights: Detail, Explained, New (canon), History, Rules. Plus Substance.
  - Reach: the same weights: Anchored, Linked, Bridges, Reframes, Required (all but Anchored need canon). Plus Substance.
  - Craft: Amplified +0.5, Elevated +0.5 (needs Amplified), trope share −2 × share (at most −1.0), out of character −1.0, fanservice premise −1.0. Translation quality never counts.

**What else it knows**
- How many stories there are, how many are rated, how many have no score (each with a reason, or `No reason noted`), how many stand at 10.00, how many are Worth it.
- For each part: the lowest, the highest and the average value I ever gave.
- The scores by group (already a chart on Stats).
- **The versions:** exactly one is **Current**; older ones are **Archived**; a **Draft** is for trying out a new system. Only the Current one counts anywhere in the app.

**What I can do** (all rare)
- Add a Draft: a short code (`v4`), a name, and one of two formulas: "like v3" (starts from v3's four parts) or "the sum of the parts" (any parts I like, each with a name and a range).
- Edit a version's texts. Its code and formula never change. Its parts can't change once stories are rated with it, and a range can't become smaller than a value already given.
- **Make another version Current.** This changes every score, average and ranking in the app, and stories not yet rated with the new version have no score. It can be undone by making the old one Current again. I must understand this before I say yes.
- Delete a Draft, with its ratings. Only Drafts.

**Real size:** 106 stories, 102 rated, 4 without a score, 6 at 10.00, 102 Worth it and 0 not.

**The old page** had the formula on top, then five figures, bars per part, the score chart, all the texts, the unscored list and the table of versions, all open at once. Everything was right, and it was a wall.

**Questions I expect (about 15)**
1. The whole page (for example one sheet of rules with the formula as its centre, a story's score built up step by step with the parts to press, or one stage with a few buttons like Stats).
2. The top: what greets me.
3. The formula: written as maths, drawn, or both. I study maths and like a properly typeset fraction.
4. Whether a real story of mine runs through the formula as an example, and how I change which one.
5. How a part is explained: its items and their weights as text, as a small table, or as a picture.
6. Where that explanation opens when I press a part.
7. How I have been scoring: lowest, highest and average for each part.
8. The scores by group: again here, small, or only a link to Stats.
9. Which figures stay visible (rated, no score, at 10.00, Worth it), and which are folded or gone.
10. The Worth it rule: where it stands and how it is said.
11. The stories without a score: how they are shown, and what I do there.
12. The versions: where they live, so that they don't disturb the page.
13. Adding a Draft: a page, a window or steps.
14. Making another version Current: how I see what will change before I say yes.
15. The opening of the page.
Editing the texts can follow from 6 and 13; ask it if it doesn't.

**States:** normal · a part opened, laptop and phone · the example swapped · every story rated · a list of 4 without a score · versions open · adding a Draft, both formulas · a taken code · editing texts · a range that is too small · making v4 Current with 24 stories unrated · made Current · deleting a Draft · no ratings at all yet · loading · couldn't load · offline · changed elsewhere · 320 px.

---

# PAGE 2: AN OLDER OR TRIAL VERSION (`/rubric/v2`, `/rubric/v4`)
**What it is for:** "What did I think with the old system, and what changed?" For a Draft: "What would my new system do to my scores?" It takes its parts from Rubric.

**What it knows**
- The version: name, Archived or Draft, its formula and parts. v2 is simply Psychology (0 to 4.5) + Lore (0 to 4.5) + Delivery (−3 to +1), one decimal.
- For every story rated with it: its score here, its score in the Current version, and the **Shift** between them with an arrow (`▲ 0.48`, `▼ 0.87`, `=`). On an Archived page: Current minus old. On a Draft page: Draft minus Current. A story rated in only one of the two has no Shift.
- The values of its parts for each story.

**Real size:** 102 stories in v2.

**The old page** drew each story as a line with an empty dot (old) and a filled dot (now), and then repeated all 102 in a table. I liked the dots; it was very long.

**Questions I expect (about 6)**
1. The whole page.
2. How the change shows for one story, and that the filled bright dot belongs to the Current score.
3. The order: biggest change first, by score, or grouped into went up, went down, about the same.
4. What the top says about all of them together (`15 went up, 9 went down, 1 stayed`).
5. Where the parts' values are: always, or when I press a story.
6. What is different on a Draft with only 3 rated stories.

**States:** v2 · a story opened · v4 with 3 stories · a Draft with none · a story without a Shift · loading · couldn't load · offline · 320 px.

---

# PAGE 3: HOW IT'S CALCULATED (`/guide`)
**What it is for:** "Where does this number come from?" Every number in the app is explained here, each with an example from today's real numbers. I come from a small info icon beside a number on another page, straight to its topic, or I read around because I like the maths.

**Topics (14):** Journey day · Pages read · Pace · Home and Stats · Started, finished, days · Arcs and the timeline · Streaks and rest days · Scores · Older versions, Shift and Drafts · When the queue will be finished · Volumes and side stories · Characters, locations, camps · Covers and files · The Google Sheet.
Each topic has the worked example first, then two to five sentences.

**The old page** was 14 folded panels under each other with an index at the left. Useful, never inviting.

**Questions I expect (about 6)**
1. The whole page (for example a contents list with one topic open beside it, all topics as their finished sums, or one long readable page).
2. A worked example: as a line of maths, step by step like a sum, or with a small drawing.
3. How the topics are found: groups, search, or only the list.
4. Arriving from an info icon: how I see the right topic and get back to where I was.
5. The info icon itself on the other pages: how it looks, and whether it first says the answer in a small bubble.
6. How the phone does all this.

**States:** normal · arrived from an info icon · a topic that has no example yet, because nothing is logged · day 1 · loading · couldn't load · offline · 320 px.

---

# PAGE 4: SETTINGS (`/settings`), big
**What it is for:** I come here rarely, for one thing, and want to find it in two seconds. And now and then to see that everything is all right: the backup ran, the sheet is up to date.

**What is in it**
- **Display:** row density (Comfortable, Compact; the same setting as the button on the lists) · text size (90, 100, 115, 130 %) · which page the app opens on (Home, Daily Log or Side content) · how much moves (Full, Reduced, Off, with one line each; it already exists) · **later** the theme (Automatic, Dark, Light, High contrast, Black and white).
- **Reading:** how many volumes are out in English (30 now; I raise it when a new one comes out).
- **Rubric:** the date since when v3 is Current.
- **Covers and spines** (already exist): `Show all covers` (off: covers of volumes I haven't reached stay hidden) · a picture of the spine for a volume: choose the volume, see the picture, add, replace or remove it.
- **Google Sheet** (comes some phases later): is it up to date, last push, `Push now`, push after each save on or off, which sheet, and **`Pull from the sheet`**. I rate stories in my sheet. Pull shows every changed rating and every new row, each with a tick box, old and new value side by side, and only what I tick comes into the app.
- **Backups** (comes some phases later): one every night to my Google Drive. When was the last, a list with date and size, `Back up now`, `Check this backup`, `Download everything` (Excel or JSON). A warning when the last one is too long ago (`Last backup 4 days ago`). Restoring is not done in the app.
- **How the app is doing:** version, the last backup, the last push and pull, the jobs that ran lately and whether they went well; a **log** with the last 30 days (time, what happened, an error ID like `E-7K2M4P`), searchable by that ID.
- **Account** (a page of its own already): signed in on which devices, sign out.
- **What's new** (a page of its own already): what each version brought. A small dot on the gear says there is something new.
- **About and credits:** version, the fonts, the tools.
Some settings hold for the whole app, others only for this device (text size, motion, start page). I should be able to tell.

**The old page** was one very long page with an index at the left, an explanation at the left and the control at the right of every row, and 20 lines of sync history in the middle.

**Questions I expect (about 14)**
1. The whole page (for example a list of rooms that open beside it, one page with a health line on top and folded groups, or a page of cards), and what the phone does.
2. The groups and their order.
3. The top: whether it says at once that everything is all right, or what isn't.
4. A setting: name, explanation, control, and how much explanation stays visible.
5. Saving: at once with a sign that it worked, or with a button.
6. "Only on this device": how it shows.
7. Text size: how I see the effect before I leave.
8. The spines: how I choose a volume and see what is there.
9. The Google Sheet at rest: what I see and press.
10. **Pull:** how the changed ratings and new rows are shown for ticking (this one needs the phone and the laptop).
11. Backups: how the list and the warning look.
12. The recent jobs and the log: where they are, and how a failed one stands out.
13. How the parts that come later look until they are built, or whether they aren't there at all.
14. Account, What's new, About and credits: inside, or as links.

**States:** normal · each group open · saved · couldn't save · a spine added, too small a picture, removed · the sheet up to date, pushing, failed · Pull with 5 changes and 2 new rows, with nothing new, after accepting · no sheet linked · backups all right, old, running, failed · a job that failed, opened · the log, searched by an error ID, empty · What's new unread · loading · couldn't load · offline · changed elsewhere · 320 px.

---

# Made-up sample data (use ONLY this; it matches the other pages' samples)
Today is Thursday, 17 Dec 2026, day 170; day 1 was 1 Jul 2026.

**Figures:** 27 side stories, 26 rated with v3, 1 without a score, 3 at 10.00, 25 Worth it, 1 not. Average 5.85.
**The parts in v3** (lowest · average · highest): Character 0.28 · 3.21 · 5.00 | World 0.22 · 2.19 · 4.80 | Reach 0.23 · 2.23 · 4.94 | Craft −2.11 · −0.14 · 1.00
**Scores by group:** 0–1.99: 4 | 2–3.99: 3 | 4–4.99: 2 | 5–5.99: 4 | 6–7.99: 6 | 8–8.99: 3 | 9–10: 4
**Without a score:** An Alternate Ending (`No reason noted`, rated with v2). For four of them add: The Visitor's Book, The Second Lantern and The Painted Almanac, all `Waiting for the full text`.

**The example that runs through the formula:** The Lamplighter's Errand. Character 2.40, World 1.20, Reach 2.70, so Top 2.70, Mid 2.40, Low 1.20. Yield = (5 × 2.70 + 2 × 2.40 + 1.20) ÷ 4 = 19.50 ÷ 4 = 4.875. Craft 0.20. Score 5.075, shown as 5.08. Worth it: Yes. (Good, because 5.075 lies exactly between two values and is rounded up.)
**At 10.00:** The Lantern Keeper's Long Night. 5.00 / 4.80 / 4.20, Yield 9.70, Craft 0.73, uncapped 10.43, score 10.00.
**Worth it: No:** Notes From the Lighthouse. 1.80 / 0.60 / 1.00, Yield 2.90, Craft −2.11, score 0.79.

**All stories** (Character / World / Reach / Craft · v3 score · v2 Psychology / Lore / Delivery · v2 score · Shift):
The Lamplighter's Errand: 2.40 / 1.20 / 2.70 / 0.20 · 5.08 · 2.6 / 1.5 / 0.5 · 4.6 · ▲ 0.48
A Ferry Too Early: 0.71 / 0.22 / 0.80 / 0.30 · 1.71 · 1.4 / 0.1 / −0.9 · 0.6 · ▲ 1.11
Cassia Counts the Stars: 4.80 / 0.35 / 2.25 / 0.00 · 7.21 · 3.8 / 2.5 / −1.4 · 4.9 · ▲ 2.31
The Tinker's Busy Week: 2.75 / 2.34 / 2.30 / 0.60 · 5.78 · 4.5 / 0.2 / −1.3 · 3.4 · ▲ 2.38
A Long Morning at the Mill That Takes Two Lines to Read: 2.37 / 4.18 / 1.57 / 0.00 · 6.80 · 3.8 / 3.3 / −0.1 · 7.0 · ▼ 0.20
An Alternate Ending: not rated with v3 · 0.5 / 0.5 / −2.5 · 0.0 · no Shift
Elowen's Winter Lessons: 0.42 / 1.95 / 0.93 / −0.25 · 2.76 · 2.7 / 1.5 / 0.3 · 4.5 · ▼ 1.74
The Lamp-Lit Study Circle: 2.00 / 1.55 / 1.05 / 0.00 · 3.54 · 2.0 / 2.3 / −1.2 · 3.1 · ▲ 0.44
Tea Leaves for Beginners: 3.79 / 0.92 / 0.92 / −1.50 · 3.93 · 4.0 / 2.6 / −1.8 · 4.8 · ▼ 0.87
The Clerk's Splendid Year: 0.28 / 0.23 / 1.64 / −1.00 · 1.25 · 2.7 / 0.0 / −0.2 · 2.5 · ▼ 1.25
The Boathouse Party: Evening Edition: 1.41 / 1.31 / 1.30 / −1.50 · 1.24 · 2.5 / 0.3 / −0.1 · 2.7 · ▼ 1.46
A Lost Letter in the Archive: 3.30 / 1.01 / 0.23 / 0.00 · 4.69 · 2.1 / 1.1 / −1.5 · 1.7 · ▲ 2.99
The Quiet Festival: 3.89 / 1.25 / 0.49 / 0.50 · 6.11 · 4.3 / 1.4 / 0.6 · 6.3 · ▼ 0.19
Fenwick's Day Off: 1.47 / 3.22 / 3.09 / −1.50 · 4.44 · 1.6 / 3.7 / −0.4 · 4.9 · ▼ 0.46
A Map Without Names: 4.63 / 3.24 / 3.18 / 0.50 · 8.70 · 4.4 / 1.2 / 0.2 · 5.8 · ▲ 2.90
Notes From the Lighthouse: 1.80 / 0.60 / 1.00 / −2.11 · 0.79 · 1.9 / 0.8 / −1.0 · 1.7 · ▼ 0.91
The Weaver's Promise: 4.83 / 3.22 / 3.60 / −0.25 · 8.39 · not rated with v2 · no Shift
The Harbour Master's Promise: 4.19 / 4.12 / 2.37 / 0.10 · 7.99 · 3.8 / 3.7 / −0.6 · 6.9 · ▲ 1.09
The Salt Merchant's Road: 4.77 / 1.49 / 3.11 / 0.50 · 8.39 · 4.2 / 4.3 / −0.4 · 8.1 · ▲ 0.29
The Cartographer Meets Cats: 4.70 / 1.58 / 4.87 / 0.30 · 9.13 · 4.4 / 4.1 / 0.3 · 8.8 · ▲ 0.33
A Quiet Night Before the Voyage: 4.23 / 1.41 / 0.28 / 0.00 · 6.06 · 1.6 / 4.4 / −1.6 · 4.4 · ▲ 1.66
The Tabby's Sunny Tricks: 3.63 / 3.03 / 2.16 / 0.40 · 6.99 · 4.0 / 4.5 / 0.9 · 9.4 · ▼ 2.41
The Lantern Keeper's Long Night: 5.00 / 4.80 / 4.20 / 0.73 · 10.00 (10.43 uncapped) · 4.5 / 4.5 / 1.0 · 10.0 · =
The Glass Orchard: 2.99 / 2.89 / 0.23 / 0.20 · 5.44 · 2.0 / 0.7 / 0.3 · 3.0 · ▲ 2.44
Ashes on the Northern Road: 3.40 / 2.08 / 3.99 / −1.50 · 5.71 · 1.1 / 2.1 / −0.1 · 3.1 · ▲ 2.61
The Night the Bells Rang: 4.88 / 4.65 / 4.66 / 1.00 · 10.00 (10.59 uncapped) · 3.0 / 4.4 / 0.0 · 7.4 · ▲ 2.60
Harbour in Winter: 4.69 / 4.00 / 4.94 / 0.60 · 10.00 (10.12 uncapped) · 3.7 / 3.5 / 0.7 · 7.9 · ▲ 2.10
v2 altogether: 26 rated, average 4.90. Of the 25 with a Shift, 15 went up, 9 went down, 1 stayed. For "102 stories", repeat these.

**Versions:** v3, "Sidecontent Rating Index v3", Current since 28 Nov 2026, 26 ratings · v2, "The Observer's Refined Index v2", Archived, 26 ratings, no date · v4, "Sidecontent Rating Index v4", Draft, like v3, 3 ratings.
**v4's ratings** (Character / World / Reach / Craft · v4 score · v3 score · Shift): The Lamplighter's Errand 2.60 / 1.40 / 2.80 / 0.25 · 5.40 · 5.08 · ▲ 0.33 | The Cartographer Meets Cats 4.80 / 1.80 / 4.90 / 0.20 · 9.18 · 9.13 · ▲ 0.04 | Tea Leaves for Beginners 3.50 / 1.20 / 1.00 / −1.00 · 4.23 · 3.93 · ▲ 0.30. (Shifts are worked out before rounding.)
**Making v4 Current:** 3 stories keep a score, 24 have none; the average goes from 5.85 to 6.27.

**Worked examples for page 3:** Journey day: 17 Dec 2026 − 1 Jul 2026 + 1 = day 170 · Pages read: 1,370 from volumes + 844 from side stories = 2,214 · Pace: 2,214 ÷ 170 days = 13.0 a day; 2,214 ÷ 115 reading days = 19.3 · Streaks: 5 reading days in a row; 55 rest days · Scores: the example above · Shift: 5.075 − 4.6 = 0.475, shown as ▲ 0.48 · The queue: 575 pages left ÷ 13.02 a day = 44.2, so 45 days counting today: 30 Jan 2027.

**Settings:** version 0.58 · last backup 17 Dec 2026, 03:10, 4.2 MB, all right (list: one per night back to 4 Dec, then 30 Nov and 31 Oct) · last push 17 Dec 2026, 21:38 · last pull 12 Dec 2026, 18:05 · jobs: Backup 03:10 done; Push 21:38 done; Push 20:52 failed, `Google didn't answer`, `E-7K2M4P`, tried again 20:53 done · signed in on 2 devices · volumes out in English 30 · spines stored for 6 volumes.
**Pull, changed ratings:** The Quiet Festival, World 1.25 → 1.75, score 6.11 → 6.36 · Tea Leaves for Beginners, Craft −1.50 → −1.00, score 3.93 → 4.43 · A Lost Letter in the Archive, Character 3.30 → 3.50, score 4.69 → 4.94 · Fenwick's Day Off, all four changed: 2.00 / 3.40 / 3.10 / −1.00, score 4.44 → 5.30 · An Alternate Ending, rated for the first time: 3.00 / 1.00 / 2.00 / 0.00, score 5.00. **New rows:** The Night Ferry (rated: 2.80 / 2.20 / 1.40 / 0.30, score 5.25) · The Visitor's Book (no rating).

# What to bring back, after EACH page
1. **`rubric-picks.md`**, then **`rubric-version-picks.md`**, then **`how-its-calculated-picks.md`**, then **`settings-picks.md`**, shaped like my attached `stats-picks.md`: my answers with the option chosen; the quick round; "Claude's choices" (at most 5 I could notice); the page on the laptop, the tablet and the phone, top to bottom (components, exact words, sizes, colours as tokens); every state; motion at Full, Reduced and Off; access notes; what the server must send ready-made or accept; where the prototype differs, the file wins; all sample data made up. In `settings-picks.md`, mark which parts can be built now and which wait for the sheet, the backups and the themes.
2. The prototype as one HTML file each (`rubric-prototype.html`, `rubric-version-prototype.html`, `how-its-calculated-prototype.html`, `settings-prototype.html`).
3. Three screenshots each: laptop, phone, and the most special state.
Save them in `C:\dev\rezero-db\docs\design\` when I say so. Send me the files of one page before you ask question 1 of the next.

Start now with Rubric, question 1.
PROMPT (to here)
Attach these (all in the attach folder)
story-page-picks.md, stats-picks.md, characters-picks.md, section-pages-picks.md
story-page-rating-laptop.png, stats-normal-laptop.png, characters-open-laptop.png
tokens.ts, voice-and-tone.md
The old app, layout only: screen-20-rubric.jpg, screen-21-v2-archive-part1of3.jpg, screen-22-how-its-calculated.jpg, screen-23-settings-part1of3.jpg, screen-23-settings-part2of3.jpg
Notes for Claude Code (not part of the prompt)
Files to bring back into docs/design/: the four picks files and their prototype folders. The first build phase also commits this brief.
Build order: 60, 61, 63, 65, 66, 68. The parts of Settings for the sheet (71, 72) and the backups (73, 74) are designed here, because block I has no design phase of its own for them; those phases build them. The themes' switch waits for 101 and 102.
Rules: docs/spec/03-rules-and-maths.md ("Scoring", "Version rules", "Shift"), 06-sheet-link.md (Pull), 07-operations.md (backups) and D13. Examples on /guide use only Completed stories and finished volumes.
The old "Files and covers: folder" setting is gone: gen 2 has no Windows folders.