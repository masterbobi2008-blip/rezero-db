# Add / edit entry: Bobi's picks (25 Dec 2026)

Settled in the Claude desktop app from the brief "Add / edit entry: design brief" (planning chat, 25 Dec 2026, phase 35). All 12 questions were drawn in the chat, three options each. After that came one clickable prototype with a Device switch (laptop, tablet, phone, 320 px), 36 states, a Scene switch (all 12 painted scenes), a Theme switch (dark, light) and a Motion switch. It is in Bobi's Claude account and is private: https://claude.ai/artifact/NqpeJwQJA7jEy7MFQj55Et. All sample data is made up, and nothing comes from a volume above 6.

## How it was settled
- **One form, two uses**: Add entry (`/side-content/new`) and Edit story (`/side-content/{id}/edit`), in the section Side content.
- **Built in three phases**: 36 (everything but the rating), 37 (the rating, the draft versions, the tappable focus note), 39.2 (pick from library). See "Which phase builds what".
- Where this file and the prototype differ, **this file wins**. The differences are listed near the end.
- Not asked again, because earlier picks settle it: the scene band and its shade, the backing behind controls on the band, fields straight on the deck, sheets on the phone and popovers on the laptop, the phone's Save bar in place of the bottom bar (Log reading), the shared −3 to +5 scale (Story page), no round Log button on a form.
- **Two changes from the first plan**, both in the roadmap now: there is no confirm tick box (7B), and no Delete on this page.

## Bobi's answers
1. **The Story page made editable** (B). A centred title page with the name editable in place; two columns (the story, people and notes on the left, the rating on the right); a floating bar at the bottom with the changes, the score, Cancel and Save. A changed field says what it was, with Undo. The phone is one column with the Save bar, and a slim bar with the name once scrolled.
2. **Four fields always open, four folded** (B). Arc, Status, Placement and Pages are always there. Source, Book, When it happens and Camp fold under `More details`, and the folded line says what is filled in.
3. **One box for people** (A). Everyone added starts as Supporting; an arrow on the chip moves them to Main and back; × removes. Suggestions open in the page under the box. Places work the same, without arrows.
4. **Drag a light or type the number** (B). Each value has a bar on one shared scale and a number box. Under them, a raised panel with the sum, Worth it and a big score chip.
5. **Both notes always there, each saying where it shows** (B). `Note while it has no score` and `Note about the rating`, each marked `Shown now` or `Not shown now`.
6. **The names in the focus note are buttons** (C), only on a story still to confirm: tap one to add it, or `Add all 3`. This is Fill from Focus; there is no separate button for it.
7. **Two buttons** (B): `Save changes` and `Save and confirm`. With nothing changed: `Confirm entry`. On a confirmed story: only `Save changes`.
8. **The library shows up while I type the name** (A), as suggestions under the Name box. No button, no browsing.
9. **Every field filled from the library is marked** (B) with a small books icon and `library`, until I change it. One line on top says so, with Undo.
10. **The list of problems opens in the bottom bar** (B), with links to the fields, and folds away while I fix them. The message is also at each field. (The brief asked for a list at the top of the page. This pick replaces that.)
11. **Changed on the other device: pick field by field** (B). Only the fields that differ, yours beside the other device's, then `Save these`.
12. **After saving, back to the list** (B), where I was, filters kept, with the story's row glowing and a snackbar.

## Claude's choices, to confirm by trying the prototype
- **Delete story is only on the Story page.** It has its own rules there (sessions, queue, files), and a form's main job is saving. Settled with the roadmap update of 25 Dec 2026.
- **Safe after isn't shown.** The old app stored it and never used it. The server keeps the old values untouched when saving.
- **List fields** (Arc, Status, Placement, Source, When it happens, Camp) open a popover on the laptop and tablet, a sheet on the phone.
- **Rating values don't say "was …"**: there is no room for it in the row. The bar at the bottom names them as changes.
- **The rating date**: a changed value makes it today. If the four values are put back to what they were, the old date comes back too. A date Bobi picks himself always stays.
- **`Undo clearing`** takes the place of `Clear rating` right after clearing, until the next change.
- **A note that isn't shown now keeps its text.** It is only marked, never emptied.
- **The draft version** is one folded line under the notes, with its score at the end.
- **Cancel, the back arrow and the way back** go to where he came from, and ask only when something changed.
- **A new story glows at the end of its arc.** If the list's filters would hide the saved story, the snackbar carries a link to it: `Open the story`.
- **Exactly the same name blocks saving; a similar name only informs.**
- **The label `Name` is visible** above the title on Edit too, small, because every field needs one.
- **The slim bar shows on the laptop and tablet too** once the title has scrolled away. It has no score: the bottom bar already has it.
- **The waiting icon appears only after 600 ms.** Until the server answers, the old line stays where it is.
- **`12 characters left`** shows under the name above 180 of its 200 characters.

## The page on the laptop (above 1000 px; designed at 1280 × 800)
Content column max 1264 px, 40 px side margins, two columns with a 64 px gap: the left takes the rest, the right is 440 px. Parts are 36 px apart, and things inside a part 14 px.

1. **Sticky top bar**, 56 px, as on the list; `Side content` current.
2. **Scene band** behind the top bar and the title area, 40 px taller than the title area; aria-hidden; it fades into ground from 22% to 80% of its height.
3. **Way back**: `Side content` with a left arrow (500), 44 tall, 12 px corners, on the ground backing (bandBacking), top left, 20 px under the bar.
4. **Title area**, centred, max 640 px wide, on the soft shade (see Colours).
   - **Edit**: `Edit story` (the h1; 17, 500, secondary), then `Name` (14, secondary), then the **name field**: Alegreya 500, 34, line 1.15, centred, balanced lines, no box, only a 1 px edge line under it. It grows with its text. Focused: a 2 px ember line. Then, 12 px below, the dashed `to confirm` tag while it applies.
   - **Add**: `Add entry` (the h1; Alegreya 500, 34), then `Name` and an ordinary boxed field, max 560 px, left-aligned, Alegreya 500, 22.
   - Under the name, when they apply: the problem, the similar-name line, the library's suggestions, or `Filled in from your library` with `Undo`.
5. **The deck**, 36 px under the title area. Headings are h2, Alegreya 500, 24.

### Fields, everywhere on the page
Label above (14, 500, secondary), 6 px, then the control: 46 tall, 1 px edge outline, 12 px corners, the field tint, 14 px inside, value 17, 500. An empty choice reads `None`, `Not set`, `No camp` or `Pick an arc` in muted. Focused: ember outline. With a problem: 1.5 px danger outline and the message under it (14, danger, with a circled exclamation icon).
A **changed** field (Edit only) has `was 10` (14, muted) and `Undo` (underlined, 44 px target) under it; an empty old value reads `was empty`.

### Left column
**The story**
- `Arc`, `Status`, `Placement`, `Pages` in one row of four, 14 px apart. Status options carry their status icon. `Pages` is typed (number keyboard).
- **`More details`**: a full-width line, 52 tall, 1 px line above and below, chevron at the right. Folded: `More details` (500) and what is filled in, muted: `· Collection · Harbour Lights Vol. 1 · happens in Arc 1 · Camp Lantern`, cut with an ellipsis when too long; `· nothing yet` when empty. Open: `· source, book, camp, when it happens`.
- Open, in two columns: `Source`, `Book`, `When it happens`, `Camp`.
- **Book**: with a book set, its name in the box (pressing it opens the search) and an × that removes it. Without one, the same type-to-find box as for people, with `Add “…” as a new book`.
- **Camp** offers the met camps, `No camp`, and a new one typed in: the last line of its list is `Type another camp`, which opens a text box in place.

**People and places**
- On a story to confirm that has a focus note, the **focus note comes first** (6C): label `Focus note · tap a name to add it`; a box with the note's words, 44 tall each. A name not yet added: dashed outline and a plus. Added now: a solid cyan outline and a tick (pressing it again removes it). Already there before: a tick and no outline. Words the server doesn't know as a met name are plain secondary text. A pencil at the right opens the text itself, with `Done`.
- Under it `Add all 3` (secondary), or `Everything in the note is added` (secondary text) once all are in. The place it takes stays 46 tall, so nothing jumps.
- Then two columns, 28 px apart. Left: `Add a person`, a search field; then `Main` and `Supporting` (h3, 14, muted) with chips. Right: `Add a place`, then `Places`. An empty group says `None yet`.
- **Suggestions** open in the page under the box (raised, edge outline, 12 px corners, rows 44 tall): met names that contain the typed letters, names that start with them first, at most five; then `Add “Fe” as a new name`. The first is highlighted, and Enter or the plus in the box takes it. The box empties and keeps the focus, so the next name can be typed at once.
- **A chip**: 46 tall, fully rounded, edge outline, the name (500), an arrow (`Make Hollis Main` / `Make Hollis Supporting`) and an ×, each a 44 px target. Places have a pin in place of the arrow.
- Typing someone who is already there: `Cassia is already here.` and no suggestion.
- When the focus note isn't shown as buttons, a plain `Focus note` field ends this part.

**Notes**: heading, then a field at least 96 tall that grows with its text.

### Right column
**Rating**, with `v3` at the right (14, muted).
- **Four rows**, 60 px each: name (17) with its range under it (14, muted), 78 px wide; the bar; the number box, 76 × 44.
- **The bar area** runs from −3 to +5, so zero sits at 37.5%, with a 2 px zero line (edge colour) through all four rows. A row's own range is a 16 px track with the field tint; the filled part is 12 px, `#7CC8FF` right of zero and `#B9A0F0` left of it; the **light** is 28 px, the same light as on the Log reading thread. Dragging moves in steps of 0.05. The number box takes any value with two decimals. Without a value the light waits at zero, dimmed.
- **The score panel**, 12 px under the rows: raised, 1 px line, 12 px corners, at least 82 tall. Left: `4.88 + 0.20` (500) and `Worth it: Yes` (secondary), with `· 10.43 uncapped` (muted) after it when capped. Right: the score chip, 28, 500, at least 104 × 44. Without a full rating: `– + –`, `Worth it: –`, `–`.
- One line kept free under the panel for a message.
- **`Rated on 3 Dec 2026`** (14, secondary) with a pencil that opens a date field and `Done`; or `No rating date`. At the right, **`Clear rating`** (14, underlined). Neither shows while all four are empty.
- **The two notes** (5B). Each: its label, `Shown now` or `Not shown now` at the right (14), the field, and where it shows (14, muted): `On the story, in place of the score` and `On the story, under the rating`. The one not shown now has a dashed outline and muted words. The first applies while the score is missing, the second once all four values are in.
- **The draft line**: like More details, `v4 · Draft` (500), `· try-out, doesn't count` (muted), its score chip and a chevron. Open: the same four rows, 52 px each, and a smaller score panel (chip 19), in a box with a 1 px line. Only when a draft rubric exists. Two drafts are two lines.

### The bar at the bottom
Floats 20 px from the bottom, as wide as the content: raised, edge outline, 14 px corners, shadow, padding 12 / 14 / 12 / 22. The page fades to ground behind it. Left: what changed (500) and a second line (14, secondary). Right: the score chip or `Unscored`, `Cancel` (quiet), then the buttons, all 46 tall.

| | Left | Buttons |
| --- | --- | --- |
| Edit, to confirm, nothing changed | `No changes yet` / `Not confirmed yet` | `Confirm entry` (primary) |
| Edit, to confirm, changed | `2 changes` / `Pages, World` | `Save changes` (secondary), `Save and confirm` (primary) |
| Edit, confirmed, nothing changed | `No changes yet` | `Save changes`, unavailable |
| Edit, confirmed, changed | `1 change` / `Pages` | `Save changes` (primary) |
| Add | `New story`, with `Needs a name and an arc` until both are in | `Add entry` (primary) |

More than three changes: `Pages, World and 3 more`.

### The slim bar
Once the title has scrolled away: 60 px, right under the top bar, solid ground, a 1 px line below: a back arrow (44 × 44, `Back to Side content`) and the name (500, one line, ellipsis); `Add entry` when there is no name yet.

## The page on a tablet (700 to 1000 px; designed at 820 × 1080)
- 28 px side margins, one column: The story (four in a row), People and places (two columns), Rating, Notes.
- **Rating** uses the width: the four rows, the panel and the date on the left; the two notes and the draft on the right, 40 px apart.
- The `±` button beside Craft, as on the phone.
- The bar and the slim bar are as on the laptop. Lists are popovers.

## The page on the phone (700 px and below; designed at 412 × 915)
20 px side margins (16 at 320 px). Sizes: title 26, headings 20, body 16, labels 14, tags 13. Add's name field is 18.

1. **Installed app**: no top bar and no bottom bar; the band runs behind the camera cut-out; the way back starts 50 px down, and the title area comes under it.
2. **One column**: The story (fields two by two; More details' fields one under the other), People and places (people, then places), Rating, Notes. Parts are 32 px apart.
3. **Rating rows**: name 74 px, number box 76 px. **`±`** (44 × 44, edge outline) sits at the right end of Craft's bar area, in the free space above +1. It turns plus into minus, because many number keyboards have no minus key.
4. **The Save bar**, fixed at the bottom, full width: raised, a line on top, padding 10 / 16 / 30. First row: the changes and the score chip. Second row: `Cancel`, then the buttons. A single button takes the rest of the row.
5. **With the number keyboard open** the Save bar rides on top of it with one row only: the score chip and the button. The score panel stays in view above it while a value is typed.
6. **The slim bar**: 104 px with the 44 px safe area.
7. **Sheets** for lists and dialogs, same rules as on the list. Dialog buttons are full width, one under the other, the main one first.

At **320 px**: Cancel moves up to the first row beside the score, and the buttons share the second row. Labels are never cut. Nothing scrolls sideways.

## States (the preview switch)
| State | What shows |
| --- | --- |
| Add, empty | `Add entry`, an empty name, Status `Upcoming`, `Needs a name and an arc`. Nothing is red |
| Add, partly typed | two values in; under the panel `Fill in Reach and Craft to get a score. A half-filled rating can't be saved.` (secondary, info icon) |
| Typing a name that is in the library | under the name, `In your library` and up to five rows: the title (500), then `Arc 2 · after Volume 4 · Collection · about 24 pages` (14, secondary). Arrow down and Enter take one; Enter alone never does; Escape closes them. No match: nothing at all |
| Filled from the library | `Filled in from your library` with `Undo`; the mark on Name, Arc, Placement, Pages, Source and Book; More details opens; Pages reads `about 24` with `An estimate` under it. A press on Pages selects the number; typing removes `about`, the mark and the hint. Undo gives back what was there before. **Library pages are counted from PDFs (D18 L6), so `about` and `An estimate` show only on a story marked as an estimate;** any other shows a plain `24` with the library mark |
| A similar name exists | `You already have a story with a similar name: The Lamplighter's Errand` (secondary, info icon, the name a link) |
| Exactly the same name | `You already have a story with this name. Change the name to save.` (danger) |
| Edit, to confirm | the tag under the name, the focus note as buttons, `Confirm entry` |
| Edit, two changes made | `was 10` and `Undo` under Pages, `2 changes`, the new score in the panel and in the bar, `Save changes` and `Save and confirm` |
| Everything filled | 10.00 with `· 10.43 uncapped`, a plain Focus note field, `Save changes` unavailable until something changes |
| Worth it: No | Craft's fill goes left of zero in violet, `Worth it: No`, 0.79 |
| No score yet | `Unscored` in the bar, `Note while it has no score` is the one shown |
| A very long name | the name wraps as far as it needs and the band grows; one line with an ellipsis in the slim bar |
| More details open, scrolled down | as described above |
| A new person being typed | the suggestions, the first highlighted |
| 12 people | the chips wrap over more rows |
| Focus note, before and after adding | as described above; after adding, the new names keep their cyan outline until the form is saved |
| A value out of range | the light stops at the end, the number keeps what was typed, danger outline, no score, `World goes from 0 to 5.` This shows at once, not only after Save |
| The live line waiting | the old line stays; after 600 ms a small turning icon beside the chip |
| Draft version open | as described above |
| Phone, number keyboard open | as described above |
| Saving | the main button reads `Saving…` with a turning icon; every button is unavailable |
| Saved | the list where he was, the row with a cyan outline for about 4 s, a snackbar: `Saved and confirmed`, `Changes saved` or `Entry added` |
| Couldn't save | danger outline on the bar, `Couldn't save your changes` / `Check your connection and try again. Nothing is lost.`, `Try again` (it repeats the button that was pressed) |
| Several problems at once | pressing Save opens the list in the bar: `3 things to fix before saving`, then a link each: `Pick an arc`, `World goes from 0 to 5`, `Fill in Craft, or clear the rating`. The message is at each field too |
| Problems, one fixed | on the phone, pressing a link folds the list to `2 left to fix` with `Show them`; on the laptop it stays open. The last one reads `1 left to fix`, `Show it`. All fixed: the normal bar |
| Changed on the other device | see the next part |
| Leaving with unsaved changes | `Leave without saving?` / `You changed Pages and World. Those changes will be lost.` / `Leave without saving` (danger outline), `Keep editing`. On Add: `This story isn't added yet. What you typed will be lost.` |
| Offline with the form open | a banner above the first part: `You're offline. What you typed stays here, and you can save when you're back.` The bar: `You can save when you're back online` / `What you typed stays here.`, its buttons unavailable. The score shown is the last one the server sent; once a value changes, dashes and `The score is worked out when you're back online.` |
| Loading | skeleton shapes in the page's own layout. Hidden `Loading…` status |
| Story not found | `Story not found` / `It may have been deleted, or the address is wrong. Deleted stories stay in the Trash for 30 days.` / `Go to Side content` |
| Couldn't load | `Couldn't load this story` / `Check your connection and try again.` / `Try again` / `Error ID: E-4F9RTA` |

Other problem sentences: `Enter a name.`, `Pick an arc.`, `Enter a whole number of pages.`, `Fill in Reach and Craft, or clear the rating.`; for a draft they start with `v4: `, and saving opens the draft line. The links in the bar have no full stop.

### Changed on the other device (11B)
- When saving is refused because the story changed meanwhile: a dialog (laptop, tablet: max 580 px) or a sheet (phone), titled `This story was changed on your other device`, with `Pick what to keep. Everything else is the same.`
- A row per field that differs, and nothing else: its name, then `Yours` and `Other device`, two choices of which one is ticked (cyan outline and a tick).
- **Ticked at first**: yours where he changed the field, the other device's where he didn't.
- People, places and the notes are one row each, with the whole value. **The four rating values are one row** (the score with its four values under it), because half of one rating and half of another makes no sense.
- `Save these` (primary) and `Go back` (quiet; back to the form, nothing lost). If it changed again meanwhile, the dialog opens again with the new values.
- If he had pressed Save and confirm, `Save these` confirms too.
- A field that involves someone he hasn't met is compared by its visible part only. If only hidden people differ, there is no row, and the save goes through.

## Colours
Tokens only (`tokens.ts`): the scene's ground, raised and line; text, text2, muted, edge; action, actionDeep, onActionDeep, actionEdge, actionInk, actionGlow; danger and dangerInk; focus; spirits 4 and 5; the seven bands and bandOutline; bandBacking, bandShade, popShadow. **Score chips are the only filled bright shapes**; the lights are the same small lights as on the Log reading thread. Values this page adds, or uses in a new way:

| Value | Used for | Check |
| --- | --- | --- |
| bandShade as a blurred block behind the title area: blur 34 px (phone 24), reaching 48 px above and 64 px past its sides (phone 34 and 44) | the shade on the band | see below |
| `#040410` at 22% over ground (Light: white at 55%) | fields and bar tracks, the same tint as on Log reading | text on it at least 14.30, muted 6.24, edge 4.54 |
| spirit 5 `#7CC8FF` (Light: actionInk) | the library's books icon | on ground at least 6.11 |
| spirits 5 and 4 | the bars right and left of zero | on the track at least 8.85 and 7.16 in dark. In Light only 1.68 and 2.08, so they get a 1 px bandOutline. The written value carries the meaning |
| edge at 60% into ground | the lines around More details and the draft | decoration |
| `#E6FBFF` to `#86DFE7`, 78% strength | a light without a value yet | decoration; the empty number box says it |
| actionInk at 8% | behind the chosen option in a list | decoration; the tick says it |
| actionInk at 4%, 1.5 px outline | the glowing row after saving | decoration; the snackbar says it |

**Measured on all 12 painted scenes, on the laptop, tablet, phone and 320 px, lowest value**, dark / light:
- On the band: the name 8.37 / 9.92; `Add entry` 5.77 / 7.83; `Edit story` 4.87 / 5.33; the label `Name` 5.47 / 5.78; `to confirm` 10.29 / 8.23; the way back 9.80 / 11.43; the problem line 6.22 / 6.31; the similar-name line 10.71 / 8.40; the line under the name 5.00 / 3.86.
- On the deck: text on ground 12.88 / 13.81, on raised 10.76 / 11.96; text2 on raised 7.98 / 7.24; muted on ground 5.82 / 5.66, on raised 4.86 / 4.90; edge on ground 4.95 / 4.12, on raised 4.13 / 3.56; danger on ground 5.55 / 6.29, on raised 4.64 / 5.45; the primary button's text 11.48 / 7.05.

The shade was too narrow at first: `Edit story` fell to 2.01 above a long name on spring day. The size in the table is the corrected one, so measure again if it changes.

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Opening | each part rises 12 px and fades in (650 ms glide, 60 ms apart); from 500 ms the four lights come on (500 ms spring, 90 ms apart) | parts fade in, 300 ms | none |
| A light and its fill, after typing or `±` | glide to the new place, 200 ms spring; while dragging they follow the finger with no delay | jump | jump |
| The score chip | the new one fades in, 200 ms; the panel never changes size | none | none |
| A new chip (person, place) | scales in from 0.8, 400 ms spring | fade | none |
| Bottom bar, slim bar, snackbar | rise or drop 12 px, 420 ms glide | fade | appear |
| Popover, dialog | scale in, 500 ms spring; the scrim fades | fade | none |
| Sheet | slides up, 420 ms glide | the scrim fades | none |
| The row after saving | glows, then the glow fades over 1.6 s from 2.4 s on | the same | shows about 4 s, then goes |
| Buttons | press scales to 0.97 (160 ms) | none | none |
| Scene, skeletons | particles drift; skeletons pulse, 1.6 s | twinkle only; the same | still |

Only transform and opacity animate. The device's reduce-motion setting means Off. Nothing waits for the opening motion.

## Access
- **Headings**: one h1, `Edit story` or `Add entry` (or the message). The browser tab's title also has the story's name. h2: The story, People and places, Rating, Notes. h3: Main, Supporting, Places.
- **Every field has a visible label.** Hints, `An estimate`, ranges and problems are tied to their field (`aria-describedby`), and a field with a problem has `aria-invalid`.
- **Enter never saves the form.** In a name box it adds the highlighted name; in the name field it does nothing, or takes the library row chosen with the arrow keys.
- **Lists**: arrow keys move, Enter picks, Escape closes; the focus goes back to the field. The suggestion boxes are comboboxes.
- **A bar** is a real range input: arrow keys move 0.05. Its spoken value is `2.40`, or `not set`. The number box is the other way to do the same.
- **After a failed save** the focus goes to the list's headline in the bar; a link moves the focus into its field, scrolled to the middle.
- **Dialogs** keep the focus inside, start on the safe or main button, close with Escape, and give the focus back.
- **Announced** (polite): `Hollis added as Supporting`, `Hollis is now Main`, `Hollis removed`, `Harbour Town added`, `Filled in from your library: …`, `Score 5.13, Worth it: Yes`, `Rating cleared`, `Saving…`, the snackbar. A failed save and the list of problems are alerts.
- **Never colour alone**: problems have an icon and words, the two notes say which one shows, picked choices have a tick, score chips add `score band 5–5.99`.
- **Focus** is never hidden: scroll-padding 140 / 130 px (laptop), 150 / 170 px (tablet, phone). Checked by tabbing through Edit on the laptop.
- **Number boxes** use `inputmode="decimal"`, take a comma or a point, and take − or -. Pressing one selects its value.
- **Targets** are at least 44 px. Links inside a sentence are the exception.
- **Checked** in all 36 states at 1280, 820, 412 and 320 px: no sideways scroll, nothing cut off, no field without a label, one h1. 200% zoom on a 1280 laptop gets the phone layout.
- **In a short window** (200% zoom) the slim bar and the Save bar should not stick: the Save bar sits at the end of the page, as decided for the Story page's confirm bar. Not drawn.

## What the server must send or accept
Today there is `POST /previews/score`, `PATCH /side-stories/{id}` for the focus note and the rating note only, and separate routes for Status, Confirm, Delete and Restore. **Needs the server to add this**:

**Phase 36**
- **Opening the form**: every value of the story in the form's own shape (ids and words), its version, whether it is to confirm, and the choices: arcs, statuses, placements, periods, sources, books, met people, met places, met camps. For Add, the choices alone.
- **Adding a story**: the whole form; it goes to the end of its arc. The answer has the new id.
- **Saving the whole form** in one request, with the version it started from, and optionally "and confirm", so saving and confirming succeed or fail together. The page sends only what changed.
- **Links to people and places he hasn't met stay** when saving. The page doesn't know about them, so the server keeps them itself, without saying so in any answer.
- **A new name that belongs to someone not met yet** is accepted like any new name: the server reuses that person or place, who becomes met (`03`, "Story form rules"). The answer must be the same as for a really new name.
- **Similar names**: from the name typed (and the story's id), nothing, a similar story (name and link), or the same name. The server decides what "similar" means. Both look only at the stories in the app. A title in the story library that is hidden from him never causes a warning or a refusal (D18; the library is a table of its own).
- **Problem sentences** for the whole form, each with the field it belongs to, in page order.
- **Changed elsewhere (409)**: the new version, and for each field that differs its label, his value and the other device's, as words, plus whether he changed it. The rating counts as one field.
- **The words for the bar**: the names of the fields. The page counts and joins them; that is not a rule or a score.
- **Offline**: nothing new; the form keeps what was typed on the page.

**Phase 37**
- `POST /previews/score` for a named version, so a draft gets its own line. Its answer already has complete, problems, the score with its band, uncapped, Yield and Worth it. Also needed: **the sentence for a half-filled rating before Save**, and the ready words `4.88 + 0.20` and `10.43 uncapped`.
- **For each value, where its light, fill and track sit** on the −3 to +5 scale, in percent, as the Story page already needs. During a drag the page places the light itself from the pointer; it never works out a score.
- **The rating** in the form's save: the four values or none, the date when he picked one (otherwise the server sets it), the two notes, and each draft's values.
- **The focus note in pieces**: each word or name in order, whether it is a met person, place or camp, and whether the story has it already. **A name he hasn't met comes as plain text, exactly like a word the server doesn't know.** A camp found in the note is a button too, but only while the story has no camp.

**Phase 39.2**
- **Searching the library by name**: up to five stories with name, arc, placement, source, book and pages (and whether they are an estimate). Stories he hasn't reached, and stories already in his list, are never in the answer, and there is no count. A hidden title answers exactly like one that doesn't exist, also in how long it takes.
- **Pages can be an estimate**, only for a story that couldn't be counted: a mark saved with the number until he types one.

## Which phase builds what
| Phase | What |
| --- | --- |
| **36** | the whole page, laptop, tablet and phone: the title area, The story, People and places with a plain Focus note field, Notes, the bottom bar with saving and confirming, the slim bar, problems, changed elsewhere, leaving, offline, loading, not found, landing in the list |
| **37** | Rating, the two notes in it, the draft line, the score in the bottom bar, the phone's `±` and number-keyboard bar, and the focus note's names as buttons |
| **39.2** | the suggestions under the name, `Filled in from your library`, the library marks, estimated pages |

**While 37 isn't built** (states "Edit, without the rating" and "Add, without the rating or the library"): on the laptop **Notes stands in the right column**, where the rating will be; on the tablet and phone the Rating part is simply missing. The bar has no score and no `Unscored`. A story's rating stays as it is when the form is saved. Nothing says that something is coming.
**When 37 arrives**, Notes moves under People and places on the laptop.
**While 39.2 isn't built**, the name is an ordinary field. Nothing else changes.

## Where the prototype differs
- **The server is imitated** in the page (the live line, problem sentences, similar names, the library). The app does none of this in the page.
- **Dragging in the prototype** changes the score only after a short pause, as the server would.
- **Typed camp** (`Type another camp`) and a **camp in the focus note** aren't in the prototype.
- **The conflict dialog** always shows Status and Pages; other fields and the rating row aren't drawn.
- **After a list or `Saved`** the page is a short stand-in for the Side content list. Filters, the scroll place and the snackbar's link belong to the build.
- **The number keyboard** is only a drawing to show where the Save bar goes.
- **The way back and Cancel** always go to the list; the build goes back to where he came from (the list or the Story page). The browser's back button and closing the tab don't ask in the prototype.
- **`Couldn't save` and `Changed on the other device`** can only be opened with the State switch.

## Not settled here
- **The phone in a browser tab** (56 px bar with the menu button): not drawn. The Save bar should be the same.
- **High contrast and Black and white**: not drawn.
- **More than about six drafts, or more than about 30 people**: not drawn.

## Files
In `add-edit-entry-prototype/`:
- `add-edit-entry-source.js` and `add-edit-entry-source.css`: the prototype's own code, readable. For reference; don't copy it as it is.
- `add-edit-entry-prototype.html`: the same prototype as one HTML file, with the fonts and the 12 scenes inside; it opens without a connection. The spoiler guard may block it, as it did with the Story page's; then leave it uncommitted. The source above is the same prototype.
- `add-edit-entry-edit-laptop.png`, `add-edit-entry-edit-phone.png`: Edit, to confirm, summer evening.
- `add-edit-entry-add-from-library-laptop.png`: Add, filled from the library.
- `add-edit-entry-rating.png`: the rating part on the laptop, with one value changed.
- `add-edit-entry-problems-phone.png`: several problems at once on the phone.

All sample data is made up.
