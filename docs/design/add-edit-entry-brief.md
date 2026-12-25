# Add / edit entry: design brief (for Claude in the desktop app)

Written in a planning chat on 25 Dec 2026 (phase 35, the first design phase under D18), for Bobi to paste into a new chat in his project in the Claude desktop app. Bobi's answers come back as `add-edit-entry-picks.md` next to this file. **This phase ships no app code:** phase 36 builds the form without the rating, phase 37 the rating, phase 39.2 "pick from library".

## How to use this file (Bobi)
1. Open a **new chat in your project** in the Claude desktop app.
2. **Attach the files** listed under "Attach these" at the end.
3. **Paste everything between the two lines marked PROMPT**, as it is.
4. Answer in the chat: "question 1, B". If none of the three fits, say so.
5. Put the picks file, the prototype and the screenshots in `docs\design\` (names under "What to bring back"). Phase 36 commits them.

---

## PROMPT (paste from here)

````
You are designing one page of my personal app: the form that adds a side story and edits one. Load the `huashu-design` skill for this chat and use its craft. Where the skill and this prompt disagree, THIS PROMPT WINS (see "How the skill is used here").

# Who and what
I'm Bobi. I'm rebuilding my personal reading app for the Re:Zero light novels ("Re:Zero DB", generation 2: React with TypeScript, Go and Postgres, installable on my phone). It records my reading of the main volumes and side stories, and my ratings of the side stories. This chat designs ONE form with two uses: **Add entry** (a new side story) and **Edit story** (an existing one, often an imported one I still have to check). You only settle the design. Claude Code builds it, so the result has to be precise: layouts, components, words, states and motion.

What I do here most: open an imported story, fix two or three things, rate it, confirm it, save. On the laptop mostly, on the phone sometimes. It should feel quick, not like paperwork.

# The spoiler rule (the most important one)
I have finished Volume 6 and not started Volume 7. You know the whole series; I don't. NEVER write a name, event, place, ability, relationship, camp, chapter title or summary from a later volume: not in the chat, not in mockups, not in sample data, not in file names. Use ONLY the made-up data below (invent more only if clearly made up), and no volume above 6. No official artwork, and no colour or symbol tied to something I haven't met. If unsure, leave it out and ask.
The attached screenshots of the old app contain real titles and names. Use them ONLY to see what was on the page and how it was laid out. Never repeat or reuse any word of the story content in them.

# How the skill is used here
- Its "three directions" are my question 1: three whole-page layouts that differ in STRUCTURE, not only in style. After I pick, the smaller questions follow.
- The app's look is settled: the attached `tokens.ts` and picks files are the brand. No new palette, fonts or visual style, and nothing from the skill's style library.
- No official art, no logos, no pictures fetched from the web or generated, whatever the skill says about real assets.
- Do its self-check before you show me anything: look at your own screenshots, fix the worst thing, look again.
- Ask in the chat as described below, not with its own question flow. Reply in English. Its own files and logs stay out of what you hand over.

# How we work (follow this exactly)
- I often dictate by voice: work out garbled words, or ask.
- You ask NUMBERED design questions, each with THREE options: A, B and C. Draw every option IN THE CHAT, each on its own and large enough to judge (an inline HTML or SVG visual, one per option). NEVER put options into an artifact.
- For a layout question, show each option on the laptop AND the phone, and the tablet when it differs.
- Give a short recommendation per question, then wait. Question 1 comes alone; after that ask 3 to 5 at a time.
- **At most about 12 questions in all.** Settle smaller things yourself, following the earlier picks, and list them as "Claude's choices" so I can object.
- I answer "question 2, B". If none fits, give me THREE NEW options for that question, until one does.
- Only when EVERY question is settled, build ONE artifact with everything I chose (a device switch: laptop, tablet, phone, 320 px phone; a state switch for every state below; a scene switch with at least four scenes; a theme switch: dark, light; a motion switch). Not before.
- Then write the picks file described under "What to bring back".

# Devices and words
- Phone: Samsung S26, 412 px wide, mostly installed as an app (bottom bar). Laptop: 1280 to 1440 px. Tablet: about 700 to 1000 px. It must also work at 320 px and at 200 % zoom with no sideways scroll.
- English UI. Decimal point (5.08). Dates as "28 Nov 2026". Thousands comma (2,032).
- Words follow my voice rules (attached `voice-and-tone.md`): plain, warm, short, never cute; buttons are a verb plus an object; sentence case; no "Submit" or "OK"; errors say what happened and what to do.

# The form, part by part
Addresses: `/side-content/new` and `/side-content/{id}/edit`, in the section "Side content". WHAT is in it is fixed; HOW it looks, in which order, and what is folded away is for us to decide.

1. **Top:** the way back, and the page's h1: `Add entry`, or `Edit story` with the story's name (some names are very long).
2. **Story**
   - **Name** (required, up to 200 characters). If another story of mine has the same or a very similar name, a quiet warning names it with a link. It never blocks, except for exactly the same name.
   - **Arc** (required): which arc's list it stands in ("Arc 1" to "Arc 10"; an arc I haven't reached has only its number). A new or moved story goes to the end of that arc.
   - **Status** (required): Upcoming (the default), Reading, Completed, Bypassed, Dropped.
   - **Placement** (optional): "after Volume N", when I read it. Empty is normal.
   - **When it happens** (optional): the story period: Prequel, Arc 1, Between Arc 1 and 2, Arc 2, Arc 2.5 … IF route.
   - **Pages** (optional, a whole number).
   - **Source** (optional): one of 13 kinds, for example Web novel or Shop special.
   - **Book** (optional): the book it comes from. Type to find one, or type a new name to add it. All stories of a book share its cover.
   - **Safe after** (optional, a volume): the old app stored it and never used it. Suggest where it goes, or that it isn't shown.
3. **People and places**
   - **People**, each Main or Supporting, never both, any number of each. **Places**, any number. Type a name; Enter or a + adds it; names I've used before are offered. A name that isn't offered is simply added as a new one.
   - The old form had two separate boxes (Main, Supporting), each with a wall of about 12 name buttons and "+70 more: keep typing". That was the ugliest part. Find something better for adding five or six people fast, and for switching one between Main and Supporting.
   - **Camp** (optional): five fixed ones, or a typed one.
   - **Focus note** (optional, one line of free text, "Alder, Gideon | a night in the lighthouse").
   - **Fill from Focus** (only on a story still to confirm): reads the focus note and adds the people (as Supporting), places and camp it finds. It only adds, never removes, and I check before saving. Design how I see what it just added.
4. **Rating** (the version in use now, "v3")
   - Four values with two decimals: **Character** 0 to 5, **World** 0 to 5, **Reach** 0 to 5, **Craft** −3 to +1.
   - All four or none: a half-filled rating can't be saved, and the form says so before I press Save.
   - **The live line**: Yield + Craft = Score · Worth it (`4.88 + 0.20 = 5.08 · Worth it: Yes`), with dashes until all four are in. It is the heart of the form: I watch it while I type. The score is a real score chip in its band colour; "10.43 uncapped" shows beside a 10.00.
   - **Rated on** (optional date): becomes today when a value changes, unless I pick one. **Clear rating** empties the four values.
   - **Two notes the old form had side by side, and that I kept mixing up:** a note about this rating, and a note shown on the story while it has no score ("Waiting for the full text"). Make the difference obvious, or show only the one that applies.
5. **Notes** (optional, free text, can be several paragraphs).
6. **Draft versions** (only when a draft rubric exists): the same rating again under another version ("v4 · Draft"), its own live line, clearly second to the real rating. Folded by default is fine.
7. **Confirm** (only on a story still to confirm): the old form had a tick box, "This entry is checked and complete: confirm it when saving". The Story page already has a bar with `Confirm entry` (see its picks). Decide how confirming and saving go together here.
8. **Save and Cancel.** `Add entry` or `Save changes`, and `Cancel`. The Log reading picks already settled the phone's Save bar (it takes the bottom bar's place and rides on the keyboard): start from that.
9. **Delete story** (Edit only). The Story page has it already, with its rules: refused while the story has logged sessions, a place in the queue or attached files, otherwise deleted at once with Undo. Decide whether it is on this page too, or only there.

Not on this form (they live on other pages): cover, files, chapters, sessions, the queue.

## Pick from library (Add only; built later, in phase 39.2, so design it as a part that can be absent)
Later I'll have a **story library**: about 340 side stories, imported in bulk, most of them unread. When I add an entry I should be able to pick a story from it and have the details filled in: name, arc, placement, source, book and pages. People, places, camp and rating are never filled in.
- Design: where it sits (the first thing on Add entry? a button by the name? suggestions while I type the name?), how I search and pick, what the form looks like right after (which fields came from the library, how I undo it), and how typing one by hand stays just as easy.
- Pages from the library are **estimates**: show a small mark ("about 24 pages") until I type a number.
- A story already in my list isn't offered.
- **Stories I haven't reached are not in the picker, and nothing may hint at them:** no "12 more later", no locked rows, no count of the whole library. Searching a hidden title gives the same "no match" as a title that doesn't exist.
- The form must also be complete without the library (that is how phase 36 builds it).

# Rules that shape the design
- **Hidden people:** an imported story can be linked to people and places I haven't met. The form never mentions them: no count, no gap, no "others are kept". The server keeps them when I save.
- **Suggestions offer only names I've met.** If I type a name the app doesn't offer, it is added like any new name. The form never says "this name already exists" about one I haven't met.
- **No maths in the page:** the live line, its band and every problem sentence come from the server while I type (a short moment later). Design the waiting: the line must not jump or flicker.
- **Leaving with unsaved changes** asks first (closing the tab, the back gesture, a menu link). Not when nothing changed.
- **Changed elsewhere:** if the story was changed on my other device meanwhile, saving is refused. Design the choice: load the new version, or save mine over it.
- **Offline:** adding and editing need a connection. An already open form keeps what I typed, and Save says why it is unavailable.
- **After saving:** decide where I land (the story's page, or the list with its row glowing), with a snackbar.

# Every state
Add, empty · Add, partly typed (name and arc in, rating half filled) · Add, filled from the library · Edit, everything filled · Edit, to confirm · right after Fill from Focus · a new person being typed, with suggestions open · 12 people · a very long name · a similar name exists · rating at 10.00 with uncapped · rating with "Worth it: No" · a value out of range ("6" for World) · the live line waiting · with a draft version · saving · saved · couldn't save (with what to do) · several problems at once (a summary at the top that leads to each field, and the message at the field) · changed elsewhere · leaving with unsaved changes · offline with the form open · loading · story not found · scrolled down a long form · the phone with the keyboard open.

# Access
One h1; real headings per part; every field with a visible label (never only a placeholder); hints and errors tied to their field; everything by keyboard, with Enter adding a name and not saving the form; focus never hidden under a sticky bar; after a failed save the focus goes to the summary; 44 px touch targets; never colour alone; changes announced (a person added or removed, the score, saved). Number fields open the number keyboard and must allow a minus for Craft on the phone (many phone number keyboards have none: design for that).

# What the server has today
- `POST /previews/score` takes the values as typed and answers `{ complete, problems: [{field, message}], line: { score + band, uncapped, showUncapped }, yield, worthIt }`.
- `PATCH /side-stories/{id}` changes the two notes only; Confirm, Delete, Restore and Status have their own routes. Every save sends the version it started from.
- The Side content view offers the met people, places and camps, the placements and the sources in use.
- **Not there yet** (design it anyway and mark it "needs the server to add this"): opening the form with all its values and options, adding a story, saving the whole form, similar-name warnings, Fill from Focus, the library.

# Where the page lives
- **Laptop / browser tab:** a sticky top bar (Home, Reading, Side content, Explore, Settings gear); content column max about 1264 px.
- **Phone in a browser tab:** a menu button. **Installed phone app:** normally a bottom bar (Home, Reading, a raised Log button, Side content, Explore), plus gesture bar and camera cut-out.
- The round floating **Log** button shouldn't be on this page (a form has its own main button).
- Page changes slide and settle (Full motion), fade (Reduced) or switch (Off).

# The design language (concept 3, "spirit lights through the year"), already built
- A painted scene per season and time of day (12) over a dark, calm deck; the whole app takes the current scene's palette. Default: summer evening. Each has a Light partner: design dark first, check Light.
- Scene palettes (ground / raised / line): summer evening `#1C1B3A / #25244A / #4A477E`; winter night `#0B1228 / #121B36 / #2E3F6E`; autumn morning `#2B2018 / #382A20 / #6A4C34`; spring day `#0F2C2A / #153A37 / #2F6A63`. All values are in the attached `tokens.ts`.
- Text `#EEF2F7`, secondary `#C9D3DE`, muted `#97A6B5`; text sits only on ground or raised. "Line" is decoration; control outlines use edge `#8A98AD`.
- Action cyan `#2EF2FF`; the primary button is a deep fill `#0F3440` with a cyan edge, text `#C8F7FF`, soft glow. **Filled bright shapes are scores only** (score chips): no other control is filled brightly. Focus ring and "reading now": ember `#F0C86A`. Danger `#F27D86` with words and an icon.
- Seven score bands colour the score chips (values in `tokens.ts`); a chip's label is the range ("Score band 5–5.99"), never a colour name.
- Fonts: Alegreya (titles, 400/500), Alegreya Sans (the rest, 400/500), Bodoni Moda 500 only for one big number. No bold.
- Sizes phone / laptop: title 26/34; section 20/24; lead 16/20; body 16/17; label 13/14. Inputs at least 16 px.
- Components that exist (use them): buttons (primary, secondary, quiet, destructive; 12 px corners, 44 px tall), icon and toggle buttons, filter chips, text field, search field, a suggest field (matches listed under the box, in the page), select, checkbox, radio group, switch, score chip, status icon and chip, "to confirm" tag, list rows, panels, empty / error / loading states, snackbar, tooltips, Lucide icons, bottom sheets and popovers.
- Motion: only transform and opacity. Full (slide, settle, a spring), Reduced (fades), Off; the device's reduce-motion setting means Off. Glide `cubic-bezier(0.2, 0.8, 0.2, 1)`, spring `cubic-bezier(0.2, 0.9, 0.3, 1.15)`.
- No third-party fonts or images, no official artwork.

# Follow what I already picked (attached)
- **Log reading** is my other form: its scene band, fields straight on the deck with no boxes, a "This session" panel that stays in view with the result and Save, More options folded, the phone's Save bar.
- **Story page** is where Edit is pressed and where the saved result shows: its rating is built up like a sum, with bars on one shared scale; people are chips and places have a pin; its confirm bar.
- **Side content list** is where Add entry is pressed: the header's shade and backing, sheets on the phone, popovers on the laptop.
Where one of them already answers a question, say so and don't ask it again.

# The old page (gen 1), in words
A photo behind the title, then one narrow column of four big dark boxes (Story, People and places, Rating v3, Notes), half the screen empty beside it, about 2,400 px tall on a laptop. Every field looked equally important, though I usually change three. The live score line sat in the middle of the page and scrolled away. Save was at the very bottom. It was complete and clear, but slow.

# Made-up sample data (use ONLY this; it matches the other pages' samples)
Today is day 170, Thursday, 17 Dec 2026. The version in use is "v3 · Sidecontent Rating Index v3"; "v4" is a Draft with the same four components.

**Edit, to confirm:** "The Lamplighter's Errand". Arc 1 · Completed · after Volume 1 · happens in Arc 1 · 10 pages · Collection · Harbour Lights Vol. 1 · Camp Lantern. People: Alder (Main), Cassia and Brannoch (Supporting). Places: Harbour Town. Focus note: "Alder, Cassia, Brannoch | Harbour Town". Rating v3: 2.40 · 1.20 · 2.70 · Craft 0.20, so Yield 4.88, score 5.08, Worth it: Yes, rated on 3 Dec 2026. Draft v4: 2.60 · 1.40 · 2.80 · Craft 0.25, so Yield 5.15, score 5.40. No notes.

**Before Fill from Focus:** the same story with only Alder (Main) and no camp; Fill from Focus adds Cassia, Brannoch and Harbour Town.

**Edit, everything full:** "The Lantern Keeper's Long Night". Arc 3 · Reading · after Volume 6 · Prequel · 197 pages · Special volume · Lanternbook 1 · Camp Harbour. Main: Alder, Gideon, Fenwick. Supporting: Cassia, Elowen, Dunmore. Places: Harbour Town, The Old Lighthouse, Tidewater Mill. Focus note: "Alder, Gideon | a night in the lighthouse". Rating v3: 5.00 · 4.80 · 4.20 · Craft 0.73, so Yield 9.70, score 10.00 (10.43 uncapped), Worth it: Yes, no date. Notes: two short made-up paragraphs. It has 3 logged sessions, a place in the queue and 1 file, so it can't be deleted.

**Worth it: No:** "Notes From the Lighthouse". Arc 2 · Upcoming · Event special · Autumn Fair bonus 2018 · 3 pages · no placement, no people. Rating v3: 1.80 · 0.60 · 1.00 · Craft −2.11, so Yield 2.90, score 0.79.

**Unscored:** "An Alternate Ending". Arc 1 · Bypassed · Web novel · no pages, no placement, no camp. People: Alder and Cassia (Main). The note while it has no score: "Waiting for the full text".

**Add, typed by hand:** "The Cartographer's Apprentice", Arc 2, Upcoming. Half filled: 3.10 · 2.00 · – · –. Filled: 3.10 · 2.00 · 2.40 · Craft 0.50, so Yield 5.58, score 6.08, Worth it: Yes.
**A similar name:** typing "The Lamplighters Errand" when "The Lamplighter's Errand" exists.
**Out of range:** World 6.

**Library rows (made up):** "The Net-Mender's Bargain" (Arc 2, after Volume 3, Shop special, Tide Tables Vol. 3, about 12 pages); "A Bell for the Harbour" (Arc 2, after Volume 4, Collection, Harbour Lights Vol. 3, about 24 pages); "Snow on the Ferry Rope" (Arc 3, after Volume 5, Web novel, no book, about 31 pages); "The Glassblower's Second Try" (Arc 3, after Volume 6, Collection, Harbour Lights Vol. 4, about 18 pages).

**More people for the 12-people state and the suggestions:** Alder, Brannoch, Cassia, Dunmore, Elowen, Fenwick, Gideon, Hollis, Isolde, Jorah, Linnet, Maren. Two camps: Camp Lantern, Camp Harbour.

# Questions I expect (change them if a better order exists)
1. **The whole page** (alone, first): three layouts with a different structure. Think about: what is in view when I open Edit, where the live score and Save stay while I scroll, and what the phone does with a form this long.
Then, in rounds:
- Story: how much shows at once, and what is folded (three fields I change often against six I rarely touch).
- People: adding fast and switching Main and Supporting.
- Rating: how the four values are entered (typed, stepped, dragged like the Log reading thread, or both) and what the live line looks like. Craft goes below zero.
- The two rating notes, and the draft version.
- Fill from Focus: how I see what was added.
- Confirming together with saving.
- Pick from library: where it starts, the picker, and the form right after.
- Problems and "changed elsewhere".
- Delete here or not, and where I land after saving.

# What to bring back to Claude Code
When all is settled and the one artifact is built, write ONE file, `add-edit-entry-picks.md`, shaped like my attached `story-page-picks.md`:
- my answers, numbered like the questions, with the option chosen and a short description; then "Claude's choices";
- the page on the laptop, the tablet and the phone, top to bottom: components, exact words, sizes, colours (tokens only; name and contrast-check any new value);
- every state; motion at Full, Reduced and Off; access notes;
- what the server must send ready-made or accept, and what today's contract above doesn't have;
- **which parts belong to which phase:** 36 (everything but the rating), 37 (the rating, the draft versions, Fill from Focus), 39.2 (pick from library), and how the page looks while 37 and 39.2 aren't built yet;
- where the prototype differs, the file wins; list the prototype's files; all sample data made up.
Give me the artifact's HTML and a few screenshots too, named `add-edit-entry-….png`: Edit on the laptop and the phone, Add from the library on the laptop, the rating part, and several problems at once on the phone.
````

## PROMPT (to here)

---

## Attach these (from `C:\dev\rezero-db`)
1. `docs/design/story-page-picks.md`, `docs/design/log-reading-picks.md` and `docs/design/side-content-list-picks.md` (the look and the answers already given).
2. `docs/design/log-reading-prototype/log-reading-opening-laptop-and-phone.png`, `docs/design/story-page-prototype/story-page-normal-laptop.png` and `story-page-normal-phone.png`.
3. `web/src/design/tokens.ts`.
4. `docs/voice-and-tone.md`.
5. `docs/gen1-screens/screen-13-add-entry-part1of2.jpg`, `screen-14-edit-entry-part1of2.jpg` and `screen-14-edit-entry-part2of2.jpg` (layout only: they show real content, and the prompt says never to repeat it).

## Notes for Claude Code (not part of the prompt)
- Files to bring back: `docs/design/add-edit-entry-picks.md` and `docs/design/add-edit-entry-prototype/` (the HTML and the screenshots). Phase 36 commits them with this brief. If the spoiler guard blocks the HTML, keep it on the laptop, as with the Story page's.
- Today `/side-content/new` and `/side-content/{id}/edit` are stand-ins (`web/src/pages/side-content/StandIns.tsx`).
- `03` has the form's rules ("Story form rules", "Version rules" for ratings, "Fill from Focus" under Indexes). `03`'s "+ N names not met yet" was dropped in phase 5 (D8, pick 1a).
- **A typed name that matches a hidden one** is reused and becomes met (`03`). The answer must be the same as for a new name, so the page can't tell them apart (D8, the differential test).
- **An exactly equal story name** is refused by the database, among the stories in the app. A hidden library title is in its own table (D18) and must never cause a refusal or a warning.
- The manual "read after" volume isn't on this form: it is moved on the Volumes page (phase 45).
- Draft autosave ("Restore draft?") is phase 99, not this one.
