# 4. Pages and features

The pages as gen 1 had them after phase 29 (6 Dec 2026). Routes are gen 1's; gen 2 can keep them (bookmarks) or change them. How each page looks is in `05-look.md` section 7; the maths behind every number is in `03`. Every page has its own photo (`05` section 9).

## Everywhere
- **Top menu:** "Re:Zero DB" (Home), four drop-downs (Reading, Side content, Explore, Ratings), a sheet status dot ("Sheet up to date" / "behind since …"), **Log reading**, a gear for Settings. On phones one menu button opens the groups as expandable sections, and Log reading is a round floating button (hidden on the Log reading page itself).
- **Sheet error banner** under the menu while the last push failed, with Retry.
- **Crash panel:** "Something went wrong on this page. Your data is safe." with an error ID (e.g. `E-TS38NQ`, the same ID as in the log) and Reload. Navigating away clears it.
- **Empty states** (dashed box: headline, one line, one button) and **loading placeholders** shaped like the content.
- **List density** (Comfortable / Compact), set in Settings and by a toggle on each list, remembered.
- Pages reload their data when a session is logged elsewhere (gen 1 used an in-app event; gen 2 needs its own way).

## Home `/`
Greeting by Sofia time and "Day N" as the big title, "of your journey · Thursday, 3 Dec 2026". **Currently reading:** medium cover, detail line, ribbon, current chapter line, "Log pages". **Up next** with "Queue finishes {date}". **Your shelf** (spines, side-story stack, bookmarked current item, dashed next volume; spines open `/volumes#volume-N`). **This week** Monday–Sunday with today outlined and a line under it. A quiet row of four section links.

## Reading

### Daily Log `/log`
Subtitle "110 reading days out of 159". A strip of four: **Today** (day, last 7 days), **Streaks** (current, longest; "Today counts once you log"), **Days** (reading, rest), **Pages** (total, per reading day, best day with its date). A full-width calendar heatmap from 1 Jul (four shades). Sessions as a diary under date headers ("18 Nov · Wednesday · day 141 · 5 pages"), 20 days at a time, each naming the chapters it covered and finished. Edit and delete sessions.

### Log reading `/log/new`, `/log/{id}/edit` (a page, not a dialog)
Opens on the item being read that was logged most recently (or `?story=`, `?volume=`), with "pages from" set to the next page. Shows the item's ribbon ("10 / 197 pages · next page 11 · last page 197"), the current chapter, date, pages from and to, quick buttons **+5 / +10 / +20 / To the end** (never past the last page), and a live line "N pages read · pages a–b · 24 / 197 after this". Re-read, estimated and notes are folded under "More options". The item list: being read first, then unfinished volumes and stories, then finished ones, then "Something else" (typed title). After saving: the status automation, the "Set Completed?" question, a confirmation, then back to the page it came from (`?from=`, only paths inside the app).

### Journey `/journey`
Two tabs.
- **Volumes:** arc chips (Arc 1–10; finished arcs ticked), an **arc chart** (one row per started volume: a bar from first to last day, a tick per reading day, a triangle per chapter finish; a "Side stories" lane of circles; month marks; table view), and the volume table (cover, dates on one line "1 Jul – 12 Jul 2026", days, pages, pages / day; unstarted volumes dashed; an arc total row). Edit pages, first text page, edition, cover.
- **Timeline:** one card per started arc: a day bar (volume, side content striped, both, not read; hover shows date, item and pages), the blocks table (read and not-read days in own-arc and overall numbering, active, inactive, from, to), arc totals. Blocks not reached are faint.

### Volumes `/volumes`
Title "6 of 30 volumes read". Lists Volumes 1 to the "volumes out in English" setting (30). A shelf of spines grouped by arc; arcs not started are folded. One row per volume (small cover, state, status icon, dates, pages, days). A volume's view: cover, facts, ribbon while reading, **its chapters** (one row per part: state icon, name and title, pages, its own ribbon, day pills with the finish day ticked, pages/days/pace, then a total), **"Side stories read after it"** (from the log; Move and Add a story), **"Scheduled after it"** (the queue's stretch after it, with pages left and projected dates; "#N in your Reading Queue; then Volume M", or "Add to queue"), and folded "More details" (edition, pages, first text page, days, notes, Edit). A volume past reach shows only its number, pages and the queue's plan. `/volumes#volume-N` opens that one.

### Chapter map editor `/volumes/{n}/chapters`, `/side/{id}/chapters`
One row per part: kind, number, title (left out if hidden), "Starts on", the worked-out end ("to p. 24 · 12 pages"), move up/down, delete. "Start pages in order": type them all at once. Problems in a red-edged box; Save waits until they are fixed. A side story's "Track chapters" switch; attach a parked map.

### Reading Queue `/queue`
Title = the forecast ("187 pages left · done by 20 Dec 2026"), eyebrow "Reading Queue". Items grouped (folding) as in `03`, each with bridge label, score, pages, status, days needed, projected day and date; the current item with a ribbon and "about N reading days". Drag to reorder **and** up/down buttons (drag is unreliable on phones). Side panel: finish date, planning pace (measured shown; empty = measured), Add (story, volume or typed item with pages). "Remove finished" exists but the queue holds Bobi's reading history (46 items): never suggest it without asking.

### Stats `/stats`
Title "2,032 pages read in 159 days". Four figures (link to the Daily Log). Pages per week bars (partial weeks lighter), total pages over time (labelled at each volume finish), score distribution in the seven band colours. "More stats" folded: every other Dashboard number, each linking to the list behind it.

## Side content

### Side content `/side`
Search, status chips with counts, arc chips with counts (All, Arc 1, Arc 2, Arc 3…), More filters (placement, source, camp, character, location, score, to confirm), Add entry. Rows: name with its source line, score chip (+ uncapped at 10.00), status icon, pages, placement, main characters, camp, "to confirm" tag; cover preview on hover. All view: arc banners with count and average. Phones: cards (tap to open details, "Open story"). Tablets: placement, characters and camp on a line under the name.

### Story page `/side/{id}`
Title area: name, status and score, "to confirm", detail line, **Log reading** and **Edit** only. Left: cover (set cover: sets the book's cover and says what it's shared with) and files (attach, open, remove; "File missing" if gone from the folder). Right: the draft notice with **Confirm entry**; **Rating** (big chip, version, Worth it, a bar per component with its range, Yield, rated on, other versions with Shift); **Reading** (ribbon, sessions, Add to queue / "In the queue · #N"); **Chapters** (with Track chapters on); **About the story** (details, people and places as links to the filtered lists, notes). **Delete** at the very end. Unmet names show as "+ N names not met yet".

### Add / edit entry `/side/new`, `/side/{id}/edit`
One column in sections: **Story** (name, banner arc, placement, story period, status, pages, source, source book picker), **People and places** (character and location pickers: type, Enter or + adds; met names used before show as buttons; role Main/Supporting; camp), **Rating v3** with a live line "Yield + Craft = Score · Worth it" (dashes until complete). Then Notes, then one block per Draft version. Fill from Focus (drafts). Confirm tick box. Delete with confirmation.

### Rankings `/rankings`
"N stories scored with v3". Filters: arc, status, camp, density. Rows: big rank (top 3 in the accent), name with "Arc 3 · after Volume 6 · Crusch camp", chip and uncapped on one line, status icon. Footnote explains ties at 10.00 and the unscored entries.

## Explore

### Characters `/characters`, Locations `/locations`
Subtitle a finding ("82 characters met so far, 74 of them in your side stories"). Rows: monogram, name and aliases, first-seen tag, Main / Supporting counts, pages bar (pages read of pages, "N read · M to read"), average and top chips; Locations add a volume ladder. A name opens the filtered list; the row arrow shows its stories as chips. Add, rename, merge, aliases, hide. Footer: not-met count and "Hidden by you".

### Camps `/camps`
A strip of how the stories split between camps (linked segments). Rows: the five camps, an "Other camps" band with each typed camp, "No camp yet"; a done-versus-to-read bar (read, to read, bypassed or dropped) and pages read / pages.

## Ratings

### Rubric `/rubric`
The Current formula typeset (v3 as a fraction plus the Score line). Five figures: Entries, Rated, Unscored (→ list), Held at 10.00 (→ Rankings), Worth it. A range chart per component (range track, span of the ratings, average marked, zero line). Score distribution. "How a score is built" (version text and each component's definition). The unscored list with each reason. Versions: add a Draft (pick a formula), edit definitions, Make Current, delete a Draft.

### Rubric version `/rubric/{code}` (v2 archive is `/rubric/v2`)
Slim formula with range chips, the version's text folded. On every non-Current version, a dot chart: hollow dot the older score, filled dot the Current one in its band colour, a line between, Shift on the right, in sheet order. Then every rating with its components and score next to the Current score and Shift.

### How it's calculated `/guide`
A topic index and folding topics (13 in phase 26, then "Volumes and side stories" in phase 27), each starting with a worked example from today's real numbers: journey day, pages read, pace, Home and Stats, arcs and the timeline, streaks, scores (preferring an example whose exact value ends in a half, to show the rounding), Shift and Drafts, queue projections, names, covers, the sheet, volumes and side stories. Examples only use Completed stories and finished volumes (nothing past the reading position). "Open all / Fold all".

## Settings `/settings`
An index and rows (explanation left, control right):
- **Display:** row density; volumes out in English (1–46).
- **Rubric:** "v3 current since" (not after today).
- **Files and covers:** folder; "Show all covers" switch.
- **Google Sheet:** status, last push, the shortened service-account address, Push now, Pull from the sheet (preview with tick boxes). (Import and Switch to the app are done and refused now.)
- **Sync history:** every SyncRun with its report.
- **Backups:** list with date, size and kind; Back up now; Verify; Restore (typed "restore"); Delete; second folder; Download everything as Excel.
- **About:** runtime, database provider, library versions, logs folder.
- **Credits:** each photo's scene and photographer (linked), the two fonts.

## Developer page
`/dev/crash` (development only, in no menu) throws on purpose to show the crash panel.
