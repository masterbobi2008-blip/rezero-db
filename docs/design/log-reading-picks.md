# Log reading: Bobi's picks (17–18 Dec 2026)

Settled in the Claude desktop app with clickable prototypes, the laptop first and then the phone (S26), from the brief "Log reading: design brief" (Claude Code, 17 Dec 2026). The design canvas is in Bobi's Claude account (private): https://claude.ai/artifact/TSuyxFpBL5adRsGyGShr8U. Its two prototype sources and three screenshots are in `log-reading-prototype/` next to this file. All sample data is made up; nothing comes from a volume above 6.

## How it was settled
- **One direction, refined in rounds** (as in phases 16 and 16.1), not three versions. Round 1 was accepted on both devices without changes.
- **Phase 24 builds this one pick** in the app: laptop and phone, every state below, with the made-up data. **Phase 25 wires it to real data** and the server.
- **Laptop first**, then the phone.

## Bobi's answers: the laptop
1. **Direction: two columns.** The form sits straight on the deck with no box; a raised "This session" panel on the right shows the result and holds Save.
2. **Device lead: the laptop.**
3. **States: all eight**, plus the opening state.
4. **Scene: a short band** on top that fades into the deck.
5. **"Set Completed?": a dialog with a small celebration**: the bar inside it is full and spirit lights burst at its tip.
6. **Picking the item: the item at the top with "Change"**, which opens a list with search, grouped in the fixed order, with each item's progress.
7. **Pages: drag along the thread.** Turned down on the way: two fields, a big Bodoni "to" number, a clickable chapter path, a page tape, a sentence with fields in it.
8. **Save: in the "This session" panel**, which stays in view while the page scrolls.
9. **After saving: back at once with a snackbar**; Home's bar fills from the old progress to the new.
10. **Date: "Today" and "Yesterday" chips plus "Other date".**

## Bobi's answers: the phone
1. **"This session": at the end of the form**, below More options.
2. **The Save bar takes the bottom bar's place** on this page (installed app).
3. **"Change": a bottom sheet** with search.
4. **Thread: a bubble above the thumb while dragging** (the page, large, and its chapter), then **−1 and +1** beside "Pages to". "Pages to" stays a field you can tap and type into.
5. **"Set Completed?": a bottom sheet** with the same celebration.
6. **Number keyboard: the Save bar rides on top of it.**

## Claude's choices, accepted by trying the prototype
- The thread snaps to a chapter end when a drag lands within 2 pages of it. Keyboard: arrows ±1, Shift + arrow ±10.
- Unknown last page: no thread to drag; an open-ended line and a short explanation instead.
- Re-read: this session's stretch is drawn at 45% over the full bar, so it reads as "nothing changes".
- Overlap: the doubled pages are hatched in ember on the thread; the warning sits in "This session" with "Change pages", and Save reads "Save anyway".
- Picking a finished item turns Re-read on and sets "Pages from" to its first page.
- Phone: since "This session" is at the end of the page, the Save bar shows one alert line with "Show" when there is an overlap or a field problem.
- The date line under the chips appears only for Yesterday or Other date (the header already shows today).
- The header shows only the date; "Day N" stays on Home.

## The page on the laptop (above 700 px)
Content column: max 1264 px, 32 px side margins, everything left-aligned.

Top to bottom:
1. **Sticky top bar**, 56 px: `Re:Zero DB` (Alegreya 500, 20), `Home`, `Reading` (current: text colour and a 2 px cyan underline), `Side content`, `Explore`, the Settings gear. Background: ground at 70% over the scene; bottom edge: line colour at 55%.
2. **Scene band**: the current scene, 300 px tall from the top of the window (under the bar), fading into ground at its bottom. aria-hidden. Its particles stay inside it.
3. **Header block** (64 px top padding, 188 px tall; 40 / 150 with the offline banner): `Log reading` (h1, Alegreya 500, 34, line 1.1) and the date, `Thursday, 17 Dec 2026` (Alegreya Sans 500, 20, secondary). A soft shade behind the text block only (radial, #060512 at 42% fading to 0), so it reads on bright scenes.
4. **Two columns**, 7fr and 5fr, gap 48, top-aligned, 120 px space after them.

Left column (no panel; 34 px between groups):
- **Item row**: a cover stand-in 48 × 70 (raised, 1 px line, a small ring in ember for an item being read, muted otherwise); the title (h2, Alegreya 500, 24); the status (8 px dot and word, 14, 500, secondary; ember dot for Reading, muted otherwise); the ribbon line (17, secondary); the chapter line (16, muted); **Change** (secondary button) at the right.
- **Something else only**: `What you read` (placeholder `Its title`) and `Pages in it` (160 px) side by side.
- **Date**: label `Date`; chips `Today`, `Yesterday`, `Other date` (pills, 44 tall; the chosen one has a cyan outline and a tick). Other date opens a date field (260 px, from 1 Jul 2026 to today) and a muted line with the full date.
- **Pages**: `Pages from` and `Pages to` fields (140 px each), `of 258` muted beside them, errors under the row.
- **The thread** (its own section below).
- **Quick buttons**: `+5`, `+10`, `+20`, `To the end` (secondary buttons; the one matching "Pages to" gets the cyan outline and tick). To the end is dashed and disabled when the last page is unknown, with a line saying why.
- **More options** (quiet button with a chevron; a line above it). Inside: `Re-read` (`Progress and status stay as they are.`), `Estimated` (`The pages are a guess.`), `Notes` (text area, 88 px).

Right column: **This session**, a raised panel, 16 px corners, 24 px padding, a 1 px line at 70%, sticky 80 px from the top. Its contents are below; under them `Save session` (primary, full width, 48 tall) and `Cancel` (quiet).

Between 700 and 860 px the two columns stack.

## The page on the phone (700 px and below; designed at 412 × 915)
Side padding 20, 30 px between groups. Sizes: title 26, item title 20, body 16, ribbon 15, chapter line and hints 14, labels 13. Inputs 16 px (no zoom on focus).

Top to bottom:
1. **Installed app**: no top bar; the scene band (150 px) runs behind the camera cut-out and the header starts 56 px down. **Browser tab**: a 56 px bar with `Re:Zero DB` and a menu button (44 × 44); band 180 px; header 26 px under the bar.
2. **Header**: `Log reading` (26) and the date (16, 500, secondary), with the same shade.
3. **Offline banner** when offline.
4. **Item row**: cover 40 × 58, title with the status under it, Change at the right; the ribbon and chapter lines full width under the row.
5. **Something else** fields (`Pages in it` is 110 px).
6. **Date** chips.
7. **Pages**: `Pages from` (92), `Pages to` (92), `−1` and `+1` (44 × 44, named `One page less` and `One page more`), `of 258`.
8. **The thread**, with only the current chapter named under it (ember).
9. **Quick buttons.**
10. **More options.**
11. **This session** (raised panel, 16 px corners, 20 px padding, no buttons in it).
12. **Save bar**, fixed at the bottom over the content: raised, a line on top, padding 10 / 20 / 32 (room for the gesture bar); an optional alert line; then `Cancel` (quiet) and `Save session` (primary, 48 tall, takes the rest). In the installed app it replaces the bottom bar on this page; you leave with Cancel or the back gesture. With the number keyboard open it sits on top of the keyboard, with 10 px bottom padding.

- `Pages from` and `Pages to` use `inputmode="numeric"`. (The prototype used a fake keyboard only to preview the Save bar on a laptop.)
- **Change** opens a bottom sheet: top edge 96 px from the top, 22 px top corners, a 40 × 4 grab handle, `Pick what you read` (h2, 20) with a Close button (X, 44), the search field, then the grouped list scrolling inside the sheet. The scrim behind it is a button, `Close the list`; in the build, swiping down closes it too.
- **Set Completed?** opens a bottom sheet: the full bar with the lights, `156 / 156 pages`, `Set as completed?` (22), the sentence, then `Set completed` (primary, full width) and `Not now` (quiet), stacked.

## The thread
The page's one bold element: the item's progress bar, which is also the control for "Pages to".
- **Track**: 16 px, fully rounded. The seven spirit colours run as one gradient along the **whole** track; the unread part is hidden by a cover in the raised colour, so later colours only show as progress grows. A 1 px outline in the line colour at 60%.
- **Chapter ends**: 2 px ticks in the ground colour at 80%, at the end of every part but the last.
- **Chapter names** (laptop): every part at least 9.5% of the track gets its name centred under it (14, 500, muted); the current chapter in ember. Phone: only the current chapter (13, ember).
- **This session's stretch**: solid cyan #2EF2FF from "Pages from" to "Pages to"; at 45% for a re-read.
- **Overlap**: the doubled pages hatched in ember (135°, 4 px stripes of ember and ember at 30%).
- **The light** (the handle): a 28 px circle, radial #F4FEFF to #2EF2FF, a 2 px ring in the ground colour, a soft cyan glow. Before "Pages to" is set it is paler (#86DFE7 to #E6FBFF, weaker glow) and sits where progress ends. Focus: a 2 px ember ring, 4 px out.
- **Its label**: once "Pages to" is set, the page in a small label above the light (14, 500, raised, 8 px corners). **Phone, while dragging**: a bubble 116 px wide above the thumb with the page in Bodoni Moda 500, 40, and its chapter under it (13, secondary); near either end it shifts so it stays on screen.
- **The control**: a slider (React Aria Slider) from "Pages from" to the last page, step 1, with a 48 px tall hit area laid exactly over the track, from the end of the "Pages from" page to the end of the track (the light sits at the end of page "to"). Arrows ±1, Shift + arrow ±10, Home and End to the ends. Name `Pages to, on the thread`; value text `page 130`, or `not set yet, starts at page 121`.
- **Snapping**: during a drag (not with the keyboard), a page within 2 of a chapter end becomes that chapter end.
- Typing in "Pages to", the quick buttons and −1 / +1 all move the light.
- **Hint under it.** Laptop: `Drag the light to the page you reached. It settles on chapter ends. With the keyboard, the arrows move one page and Shift with an arrow moves ten.` Phone: `Drag the light to the page you reached. It settles on chapter ends. Use −1 and +1 for the last page or two, or tap Pages to and type it.` Without a chapter map, leave out `It settles on chapter ends.`
- **Unknown last page**: no thread. An open-ended line (raised, fading to nothing at the right) and `The last page isn't known yet, so the thread has no end to drag along. Type the page you reached, or press +5, +10 or +20.` (phone: `…so there's no thread to drag. Type the page you reached, use −1 and +1, or press +5, +10 or +20.`). Something else with no page count: `Enter how many pages it has to get a thread you can drag.`

## Words on the item row
- Ribbon: `110 / 248 pages · next page 121 · last page 258`; a finished item: `30 / 30 pages · finished`; unknown last page: `No pages yet · next page 1 · last page not known yet` (or `18 pages so far · …`).
- Chapter line: `Chapter 3 of 6, 21 pages to its end` (a prologue or epilogue: `Prologue, 5 pages to its end`).
- Status: the status word (`Reading`, `Upcoming`, `Not started`, `Completed`); Something else: `Moves no progress`.
- To the end's reason: `To the end needs the last page. You can add it on the story's page.` (Something else: `To use To the end, enter how many pages it has.`)

## "This session"
Heading `This session` (h2, Alegreya 500; 24 on the laptop, 20 on the phone). Then, in this order:
- **Before a valid "Pages to"**: `Drag the light along the thread, type the page you reached, or press +5, +10, +20 or To the end.` (without a thread: `Type the page you reached, or press +5, +10 or +20.`). With a typed page that has a problem: `Fix the pages to see this session.`
- **The live line**: `10 pages read · pages 121–130 · 120 / 248 after this`. The `· X / Y after this` part is left out when the last page is unknown, for a re-read and for Something else.
- **The chapter line** (secondary): the chapters covered, then either `· finishes Chapter 3` or `· 11 pages to its end` (the chapter holding "Pages to"). For example `Chapter 3 · 11 pages to its end`, `Chapter 3, Chapter 4 · finishes Chapter 3`.
- **Notes**, each with an icon and words (info in cyan, flag in ember, wifi-off):
  - re-read: `A re-read keeps progress and status as they are (30 / 30).`
  - status automation: `Saving moves it from Upcoming to Reading.` (also from Bypassed and Dropped)
  - last page: `This reaches the last page. After saving, you'll be asked whether to set it Completed.`
  - Something else: `Counts in your daily pages. It moves no volume or story.`
  - estimated: `Marked as an estimate.`
  - offline: `You're offline. This session waits on this device until you're back.`
- **Overlap or duplicate** (role alert): a box with a 1.5 px ember edge, ember at 6% inside, 12 px corners, a warning triangle:
  - overlap: `Today you already logged pages 110–120 of Volume 5. Pages 115–120 would count twice.`
  - duplicate: `This looks like the session you logged earlier today: Volume 5, pages 110–120.`
  - a `Change pages` button (sets "Pages from" to the next page). While the warning shows, Save reads `Save anyway`; Cancel stays as it is.
- **Problems** (laptop panel; the phone puts this in the Save bar): `Fix the problem above to save.` or `Fix the 2 problems above to save.`, in danger with an icon. Save looks unavailable (aria-disabled, 50% opacity); pressing it with "Pages to" empty shows `Enter the page you reached.`
- **Phone Save-bar alert** (one line, 14, with a `Show` button that scrolls to the place): the problem text in danger, or `Some of these pages are already logged today.` in ember.

## Problems next to fields
Icon and words in danger, a 1.5 px danger edge on the field, aria-invalid. Never colour alone.
- Pages from: `Enter the first page you read.`, `Enter a page number.`, `The text starts on page 11.`, `Volume 5 ends on page 258.`; a finished item without Re-read: `You've read all of it. To log it again, turn on Re-read under More options.`
- Pages to: `Enter the page you reached.` (after pressing Save), `Enter a page number.`, `Pages to can't be before pages from (121).`, `Volume 5 ends on page 258. Enter 258 or less.`
- Date: `Pick a date.`, `Pick a day from 1 Jul 2026 to today.`
- Something else: `Enter what you read.`, `Enter how many pages it has.`

## The item list ("Change")
- A search field, `Search volumes and stories` (its label visually hidden, a search icon inside).
- Groups in the fixed order: `Being read`, `Not finished`, `Finished`, `Something else` (14, 500, muted).
- Rows 44 px (laptop) or 48 px (phone): an ember dot for items being read, the title, and at the right `110 / 248`, `Last page not known` (`No last page` on the phone), `Upcoming`, `Not started`, `Completed` or `Type a title`. The current item: cyan at 8% inside and a 1 px cyan outline at 50%.
- No match: `Nothing matches "xyz".`
- Laptop: a popover under the item row (440 px wide, at most 460 tall, 16 px corners). Escape, a click outside or a pick closes it. Focus goes to the search on opening and back to Change on closing.
- Picking resets the form for that item: "Pages from" = its next page (its first page, with Re-read on, for a finished item); "Pages to" empty.

## States (the preview switch)
| State | Sample | What shows |
| --- | --- | --- |
| Opening | Volume 5, from 121, "to" empty | the pale light where progress ends; the hint in This session; at Full motion the light nudges once |
| First session | The Lantern Keeper's Wager (Upcoming), 1–12 | the note that saving moves it to Reading; snackbar `Session logged. The Lantern Keeper's Wager is now Reading.` |
| Re-read | A Quiet Week at the Mill (Completed), 1–30 | Re-read ticked, the stretch at 45% over the full bar, the live line without `/ Y`, the re-read note |
| Overlap | Volume 5, 115–130 (110–120 logged today) | the hatch on 115–120, the warning box, `Save anyway` |
| Last page | Ashes on the Northern Road, 143–156 | To the end ticked, the last-page note; Save opens Set Completed? |
| Unknown last page | The Glass Orchard, 1–18 | no thread, To the end disabled with its reason, `18 pages read · pages 1–18` |
| Something else | Short essay collection, 40 pages, 1–12 | the title and page-count fields, a thread 1–40 with no progress, the note |
| Problems on fields | Volume 5, 121–115 | the danger edge and message, Save unavailable, the problem line |
| Pending offline | Volume 5, 121–130, offline | the banner and the offline note; after Save, `Saved on this device. It's sent when you're back online.` and a `1 session waiting to send` chip (clock icon) on Home |

## After Save
1. Problems: the page stays and shows them.
2. The session reaches the last page (not a re-read, not Something else): **Set Completed?**, a dialog on the laptop and a sheet on the phone. The full bar with the lights, `156 / 156 pages`, `Set as completed?`, `You reached page 156, the last page of Ashes on the Northern Road.`, then `Not now` (quiet) and `Set completed` (primary, gets the focus). Escape means Not now. The app never sets Completed by itself.
3. Back to the page it came from (`?from=`, only the app's own pages; Home otherwise), with a snackbar: bottom left on the laptop, above the bottom bar on the phone, role status, gone after 6 s.
   - `Session logged`
   - `Session logged. <title> is now Reading.`
   - `Session logged. <title> is now Completed.`
   - offline: `Saved on this device. It's sent when you're back online.`
4. On Home, the Now reading bar reveals the new stretch from the old progress to the new: a raised-colour cover over that stretch slides away.
- **Cancel** goes back too, saves nothing and shows no snackbar.

## Colours
Tokens only (`tokens.ts`), the scene's ground, raised and line, plus text, text2, muted, edge, action #2EF2FF, actionDeep, onActionDeep, actionGlow, focus and reading (ember #F0C86A), danger #F27D86 and the spirits. Values added by this page, all tints or decoration:

| Value | Used for | Check |
| --- | --- | --- |
| #134555 | primary button hover fill | #C8F7FF on it: 9.06 |
| #040410 at 22% over ground | inside text fields | text: 15.2 to 16.9 |
| #F0C86A at 6% over raised | inside the overlap warning | text: 10.8 to 13.5 |
| #2EF2FF at 8% over raised | the current row in the item list | text: 10.3 to 12.6 |
| #86DFE7 to #E6FBFF | the pale light before "Pages to" is set | 10.8 on summer evening ground |
| #060512 at 42% fading to 0 | shade behind the header text | decoration |
| #050512 at 60–66% | scrim behind sheets and the dialog | decoration |
| ember stripes | overlap hatch on the thread | decoration; the words carry the meaning |

Measured in summer evening, autumn morning and winter night: danger text at least 5.30 on raised and 6.09 on ground; muted at least 5.55 on raised; ember text at least 8.67; the field edge #8A98AD at least 5.43 on ground; the cyan light at least 10.0 on the track.

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Page entrance | header, form and panel rise 12 px and fade in, 650 ms glide, 80 ms apart | fade | none |
| Opening nudge | the pale light slides 14 px right and back once, 1.1 s, after 0.9 s | none | none |
| Light and stretch | follow quick buttons, typing and ±1 with a 200 ms spring; no animation while dragging | jump | jump |
| List popover and dialog | scale up from 20% and fade in, 500 ms spring | fade | none |
| Sheets (phone) | slide up, 420 ms glide | fade | none |
| Completion lights | eight lights pop in, 400–500 ms spring, staggered 0–460 ms | fade | still |
| Bubble (phone) | pops in | fade | appears |
| Snackbar | rises 12 px and fades in | fade | appears |
| Home bar after Save | the cover slides away, 1.5 s glide, after 0.35 s | the cover fades | end state |
| Scene | its one ambient motion, inside the band | only the opacity parts (twinkle, glow) | still |
| Buttons | press scales to 0.97 (160 ms), hover fill (200 ms) | no transitions | none |

Only transform and opacity animate: the bar's fill and stretch use a sliding cover and scaleX, the light uses translateX. The device's reduce-motion setting means Off.

## Access
- One h1, `Log reading`; the item title, `This session` and the dialog titles are h2.
- Every target at least 44 px; the primary button 48.
- Focus ring: ember, 2 px, 3 px out (on the light: 4 px out, drawn on the light itself, since the slider's own input is invisible).
- Errors: words, an icon, the danger edge and aria-invalid. The ember dot for "being read" always comes with the word `Reading`.
- The thread is a real slider with a name and value text; the light, its label and the bubble are decoration.
- Dialog and sheets: aria-modal, labelled and described, focus to the main button, Escape closes; the scrim behind the list is a button, `Close the list`.
- The scene is aria-hidden.
- Not checked in the prototype yet: 320 px wide, 200% zoom, Light theme, High contrast, Black and white.

## What the server sends ready-made (no maths in the page)
- **The item list**: id, kind, title (cover, met and chapter-title rules applied in the API), group in the fixed order, status; for each item its first text page, last page or null, furthest page, next page, pages done and text pages, the ribbon line, the current chapter and its pages to the end.
- **The chapter map for the thread**: each part's name, first and last page, and its start and end as a percentage of the track; which part is current; which parts get a name under the track (at least 9.5%).
- **A preview** for every change of item, from, to, date, re-read or the Something else fields: the field messages; the live line and chapter line; the notes (status change, last page); the overlap or duplicate result (the earlier range and the doubled range); whether Save is allowed; and the thread's geometry (progress %, stretch start and end %, the light's %, overlap start and width %, the slider's left edge %).
- **The quick buttons' targets** for the current "Pages from": +5, +10, +20 and To the end (or none).
- **−1 / +1**: the allowed range (from "Pages from" to the last page); the page only steps within it.
- **Snapping**: the chapter-end pages and the 2-page window. If even that one comparison should stay off the page, send a snap table instead (for example pages 139–143 → 141).
- **After saving**: the status change, whether to ask Set Completed?, the snackbar words, and for Home the old and new progress %.
- Dates and numbers through the format module (`Thursday, 17 Dec 2026`, `1 Jul 2026`).

## Not settled here
- **Editing a session** (`/log/{id}/edit`): the same page; its words (`Save changes`, and `Delete session` with a confirmation) are still to design.
- **The scenes**: the prototype draws quick stand-in bands. The build uses the 12 painted scenes from phase 16, cropped to a band with each scene's focal point in view (winter night: the cabin, right-aligned on the phone).
- **Themes and zoom**: Light, High contrast, Black and white; 320 px and 200% zoom.
- **Fonts**: the prototype loads them from Google Fonts for viewing; the build uses the self-hosted files.
- **Home**: only a placeholder in the prototype, there to show the way back and the snackbar.

## Files in `log-reading-prototype/`
- `log-reading-laptop.dc.html` and `log-reading-phone.dc.html`: the prototype sources, in the design canvas's format (markup first, the logic in the script at the end). For reference, not to copy as they are.
- `log-reading-opening-laptop-and-phone.png`: the opening state on both devices.
- `log-reading-overlap-laptop-autumn.png`: the overlap state on the laptop, autumn morning.
- `log-reading-overlap-phone-browser-winter.png`: the overlap state on the phone in a browser tab, winter night.
