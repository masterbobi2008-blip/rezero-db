# Chapter map editor: Bobi's picks (28 Dec 2026)

Settled in the Claude desktop app from the brief "Chapter map editor, Journey and Stats" (28 Dec 2026, phase 46). All 6 questions were drawn in the chat, three options each, on the laptop and the phone. After that came one quick round of small things and one prototype with a Device switch (laptop, tablet, phone, 320 px), 20 states, a Scene switch (4 scenes), a Theme switch (dark, light) and a Motion switch. It is in Bobi's Claude account and is private: https://claude.ai/artifact/Y7zmaConVCSN8g5XFyNeVK. All sample data is made up, and nothing comes from a volume above 6.

## How it was settled
- **Six questions in three rounds**, then twelve small ones answered in one go, then the prototype. Bobi accepted all of it with no changes.
- **Claude Code builds this one pick** (phase 47): laptop, tablet and phone, every state below, for volumes and side stories.
- Where this file and the prototype differ, **this file wins**. The differences are listed near the end.
- Not asked again, because earlier picks settle it: the scene band and its shade, sheets on the phone and popovers on the laptop, the ⋮ menu (Volumes 10A), the phone's Save bar in place of the bottom bar and on top of the number keyboard (Log reading), `As of …` offline, the leave and couldn't-save words (Add and Edit entry).

## Bobi's answers
1. **A page of its own** (A). You leave the volume, type on a calm page, and Save takes you back.
2. **One field per part, and the line when you want it** (C). Enter goes to the next field. A quiet `All in one line` opens one field for the whole row of numbers.
3. **Only the name and the page, the rest behind ⋮** (B). `Edit name`, `Move up`, `Move down`, `Remove part`. `Add a part` stands under the list.
4. **A small bar in every row** (C). Each row has a bar for its length and its page count. No end pages.
5. **A problem shows at its row, at once** (A). The sentence comes when you leave the field. Save is unavailable and says why until every problem is gone.
6. **A side story: switch and list together, and you choose the book** (C). The switch, the list (faint while off) and `Use parts from a book` are all in view.

## The quick round (all yes)
1. On the laptop the cursor is already in the first empty field. On the phone the keyboard waits until a field is tapped.
2. A row's bar grows in from the left as soon as its length is known, which is when the next part's page is typed.
3. `All in one line` opens with the numbers already typed in it, and closes after `Fill in the pages`.
4. Too many numbers there: nothing is filled in, and it says `7 numbers for 6 parts. Take one out or add a part.`
5. `Edit name` turns the row into kind, number and title on the laptop; on the phone the same three open in a sheet.
6. `Remove part` works at once, with `Undo` on a snackbar.
7. `Add a part` puts a new chapter with the next number after the last chapter, before an Epilogue, and opens its name for editing.
8. After saving you are back on the volume or story, at its chapters, and `Pages saved` shows for a few seconds. Empty pages are fine and nothing asks about them.
9. Leaving with unsaved changes asks `Leave without saving?` with `Keep editing` and `Leave without saving`.
10. On the phone the Save bar takes the place of the bottom bar on this page.
11. Coming from `Track chapters` on a story, the switch is already on. While it is off, the list is faint and nothing can be typed in it.
12. In `Use parts from a book`, the book that matches the story is at the top. Picking a book replaces the parts in the list, with `Undo`.

**Added after the prototype (Bobi said yes): `Edit pages`.** Once every start page is right, `Fill in pages` no longer shows, so nothing led back here. A quiet `Edit pages` (pencil) now stands beside the `Chapters` heading on a volume and on a story, whenever at least one start page is saved. **This adds a button to the Volumes page and the Story page**; phase 47 builds it with the editor.

## Claude's choices (Bobi saw the list and said ok)
1. **`Cancel` stands before `Save pages`**, and on the phone Save fills the rest of the row, as on Log reading and Edit entry.
2. **The longest part fills its whole bar**; the others are measured against it.
3. **A moved part takes its page number with it.** If the order is then wrong, the row says so.
4. **A problem's sentence goes away as soon as the number is right**, without leaving the field.
5. **Changed on the other device**: a small table with both versions, then `Keep mine` or `Take the other device's`.

## Addresses and ways in
- `/volumes/6/chapters` and `/side-content/{id}/chapters`. Tab title `Chapters of Volume 6 · Re:Zero DB`; with a problem showing it starts `Error: `.
- Opened by `Fill in pages` and `Edit pages` (volume, story), `Add start page` and `Fix the pages` (story: the cursor goes to that part's field), and `Track chapters` (story: the switch is on).
- Back, `Volume 6` / `Story`, `Cancel`, saving and leaving all go to the place it was opened from, scrolled to its chapters. After a save this step is replaced, so Back doesn't reopen the form.
- `All in one line`, the menus and the sheets are not in the address.

## The page on the laptop (above 1000 px; designed at 1280 × 800)
Content column max 1264 px with 40 px side padding. `Reading` is current in the top bar for a volume; `Side content` for a story.

1. **Scene band**, 310 px, fading into ground.
2. **Way back**, 28 px under the bar: `Volume 6` (or `Story`), secondary, back arrow, 44 px.
3. **Title**, 20 px under it, on the shade: `Chapters of Volume 6` or `Chapters of The Lantern Keeper's Long Night` (h1, Alegreya 500, 34), then `4 of 6 start pages filled in` (18, 500, text-2). No parts: `No parts yet`.
4. 26 px under it, **two columns**, 72 px apart: the list takes the rest, `The book` is 230 px.

**The list**
- **Heading row**, 48 px, 1 px line under it: `Start pages` (h2, 24) and `All in one line` at the right (quiet, 44, icon of a field).
- **A row**, at least 60 px, 1 px line under it, four columns 18 px apart: the name (`1.15fr`), the field (84 px), the bar with its count (`1fr`), ⋮ (44 × 44).
  - **Name**: `Chapter 1` (17, 500) and, 8 px after it, the title (17, text-2). No title sent: only the name, nothing else.
  - **Field**: 84 × 44, 10 px corners, 1 px edge, the field tint, 18, 500, lining figures. At most 4 digits; anything that isn't a digit is dropped.
  - **Bar**: 8 px tall, 4 px corners, `#7CC8FF`, at least 4 px wide; `52 pages` (15, muted) in a 64 px column at its right. Both stay away until the length is known.
  - **Problem**: the field gets a 2 px danger edge; under the row a warning icon and the sentence (16, danger).
- **`Add a part`** (quiet, plus), 8 px under the list.

**The book** (h2, 24): `First text page` `1`, `Last page` `256` (label 14 muted, value 17, 500), then the link `Change these on Volume 6` (cyan, 500) or `Change these on the story`. The link goes to where the book's pages are edited, and asks first if something is unsaved.

**The Save bar**, fixed at the bottom, full width: raised, 1 px line on top, 12 px padding, its content on the page's column. Left: `Fix 2 problems to save` (16, text-2, danger icon), only when there are problems. Right: `Cancel` (quiet), `Save pages` (primary, 48, at least 132 wide). The page keeps 130 px of space at the end.

**The slim bar**: once the title has scrolled under the top bar, 60 px, solid ground: a back arrow, the title (17, 500), `4 of 6` (14, muted) at the right.

### All in one line (2C)
Opens under the heading row, and its button goes away meanwhile: label `Start pages in order`, a field 50 px tall (19, wider word spacing), the hint `Any separator: a space, a comma or a new line` (15, muted), then `Fill in the pages` (secondary) and `Close` (quiet).
- Any run of characters that aren't digits separates two numbers.
- Fewer numbers than parts fill the first ones and leave the rest empty. More: `7 numbers for 6 parts. Take one out or add a part.` (two too many: `Take 2 out or add 2 parts.`), and nothing changes.
- After filling in, problems show at their rows at once. `Close` and Escape leave the rows as they were.

### ⋮ and Edit name (3B)
- ⋮ opens a popover, 216 px, raised, 16 px corners, rows 46 px: `Edit name`, `Move up`, `Move down`, `Remove part` (danger). It opens upwards near the end of the list. `Move up` is unavailable on the first part, `Move down` on the last.
- **`Edit name`** turns the row into a raised strip (12 px corners): `Kind` (select, 150 px: Prologue, Chapter, Interlude, Epilogue, Other), `Number` (74 px, only for a Chapter), `Name` (only for Other), `Title`, and `Done` (secondary). Enter is Done; Escape puts it back.
- **A hidden title**: the Title field is empty and says nothing about it. Left empty, the server keeps the hidden title.
- An Interlude that appears more than once gets its count by itself (`Interlude 1`, `Interlude 2`).
- **After adding a part**, Done puts the cursor in its page field.

### A side story (6C)
Above the heading row:
- **`Track chapters`** (500) with `Its chapters show on the story, on Home and in Log reading.` (14, muted) and the switch (52 × 30) at the right. The whole line is the button.
- **`Use parts from a book`** (secondary, books icon). It works with the switch off too, and doesn't turn it on.
- While off: the heading row and the rows at 45%, fields disabled, ⋮, `All in one line` and `Add a part` unavailable. Saving keeps the parts and the pages for later.
- **The matching book's parts are already in the list** when the app knows one. If it knows none, the list is empty (`No parts yet`).
- **The book list** opens as a popover (400 px) or a sheet: rows of 60 px with the book's name (500), `Prologue and 3 chapters` (14, muted), `matches this story` on the match, a cyan tick on the one in use. More than 8 books: a search field on top.
- Picking one: the parts change, the pages are empty, a snackbar says `Parts from The Glass Orchard` with `Undo`.
- **Only books he may know about are listed**, under the app's title rules. A book kept back leaves no trace and no count.

## The page on a tablet (700 to 1000 px; designed at 820)
As the laptop with 28 px side padding and a band of 290 px. `The book` is one line under the list: `First text page 1 · last page 256` (15, muted) and its link.

## The page on the phone (700 px and below; designed at 412 × 860)
20 px side padding. Titles 26, headings 20, body 16, meta 14.

1. **Band** 250 px behind the camera cut-out; the way back starts 50 px down.
2. **A row**, at least 64 px: the name and title; under them the bar and `52 pages`; at the right the field (80 × 44) and ⋮ (40 × 44). Without a length the name is centred in the row.
3. **The Save bar**, padding 10 / 20 / 32: an alert line on its own when there are problems (`Fix 2 problems to save`), then `Cancel` and `Save pages`, which takes the rest. No bottom bar on this page.
4. **With the number keyboard open** the Save bar sits on top of it. The slim bar (104 px with the safe area) shows the title and `4 of 6`, and the list scrolls so that the open field is in view. **All six rows of a six-part book fit between the slim bar and the Save bar** at 412 × 860. `Next` on the keyboard goes to the next field; after the last one the keyboard closes.
5. **⋮, Edit name and Use parts from a book** are bottom sheets (the list's sheet rules). The menu's title is `Chapter 2`, the form's `Edit Chapter 2`.
6. **Dialogs** stand at the bottom edge with full-width buttons.
7. The snackbar sits 112 px from the bottom, 370 px with the keyboard open.

At **320 px**: the title goes under the name, the field is 70 px, ⋮ 36 px wide. Nothing scrolls sideways.

## Problem sentences
| Problem | Sentence |
| --- | --- |
| Before the part before it | `Chapter 2 starts on page 11, but Chapter 1 starts on page 13. Change one of them.` |
| The same page twice | `Chapter 1 and Chapter 2 both start on page 13. Change one of them.` |
| Past the last page | `The Epilogue starts on page 266, but the last page is 256. Type a smaller page.` |
| Before the first text page | `The Prologue starts on page 5, but the text starts on page 13. Type 13 or more.` |
| The first part starts too late | `The Prologue is the first part, so it starts on page 1, where the text starts. Type 1.` |

- A part is compared with the nearest part before it that has a page. Prologue and Epilogue get `The`; chapters and interludes don't.
- One sentence per row. A row with a problem has no bar, and neither has the part before it.
- Pressing an unavailable Save goes to the first problem's field.

## States (the preview switch)
| State | What shows |
| --- | --- |
| Nothing typed | empty fields, no bars, `0 of 6 start pages filled in` |
| Half typed | four typed, bars for three, the cursor in Chapter 4; on the phone the keyboard is open |
| All typed | six bars, `6 of 6 start pages filled in` |
| Two problems | Chapter 2 on 11, Epilogue on 266, both sentences, `Fix 2 problems to save`, Save at 50% |
| All in one line / Too many numbers | the field open; its problem under the hint |
| The ⋮ menu / Editing a name | popover and strip (laptop, tablet), sheets (phone) |
| No parts yet | `No parts yet`, `Add the parts and the pages they start on.`, `Add a part` (secondary). No `All in one line` |
| Story, opened from Track chapters | the switch on, four parts without titles, the cursor in the first field |
| Story, tracking off | the switch off, the list faint |
| Story, choosing a book | the popover or the sheet |
| Leaving | `Leave without saving?`, `You typed 4 start pages. They will be lost.` (only names or order changed: `Your changes to the parts will be lost.`), `Keep editing`, `Leave without saving` (danger outline) |
| Saving | `Saving…` with a turning icon; both buttons unavailable |
| Saved | back on the volume, `Pages saved` (6 s) |
| Couldn't save | a danger line on the bar: `Couldn't save your changes.` `Check your connection and try again. Nothing is lost.`, `Try again` |
| Changed elsewhere | on saving: `These pages were changed on your other device`, `Pick what to keep. Everything else is the same.`, a table `Part`, `Yours`, `Other device`, then `Keep mine`, `Take the other device's`. With nothing typed yet, the page takes the new version by itself: `The pages were changed on another device.` |
| Offline | the banner `You're offline. This is the copy saved on this device. You can make changes when you're back.`, `As of 17 Dec 2026, 21:40` under the title, fields disabled, every change at 50% with the reason as tooltip |
| Loading | skeletons for the back button, title, line and six rows; hidden `Loading…` status; no Save bar |
| Couldn't load | `Couldn't load these chapters`, `Check your connection and try again.`, `Try again`, `Error ID: E-4F9RTA`; role alert |

**A volume or story that doesn't exist**: the app's own Page not found. **A volume not reached**: no editor; its address gives Page not found too, so it says nothing.

## Snackbars
`Pages saved` · `Chapter 4 removed` + `Undo` · `Parts from The Glass Orchard` + `Undo` · `Put back`. With Undo they stay 10 s, otherwise 6 s. Undo here only changes the form; nothing is saved until `Save pages`.

## Colours
Tokens only. The bar is spirit 5 (`#7CC8FF`), one colour for every row, so it can't be read as a score. In Light it has a 1 px `bandOutline`. Danger and dangerInk for problems; action tokens for Save and the switch; ember only for focus. The field tint and the title's shade are as on the Story page. The build measures the title on the 12 painted scenes, as before.

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Opening | each part and row rises 12 px and fades in (650 ms glide, 40 ms apart); from 420 ms the bars grow from the left (500 ms, 80 ms apart) | fade, 300 ms | none |
| A bar while typing | grows from the left (500 ms glide); when the longest part changes, the others glide to their new width (scaleX from the old one) | a new bar fades in | at once |
| A problem | its sentence fades in, 200 ms | fade | at once |
| Moving, removing, adding, Undo | the rows slide to their places (FLIP, 420 ms glide) | at once | at once |
| Popover / dialog | from 96% and fades in, 260 ms | fade | none |
| Sheet | slides up, 420 ms | fade | none |
| Switch, slim bar, snackbar, buttons, scene, skeletons | as on the Story page | as there | as there |

Only transform and opacity animate. Nothing waits for a motion; the cursor is in the first empty field from the start. The device's reduce-motion setting means Off.

## Access
- **Headings**: one h1, the page's title. h2: `Start pages`, `The book`, sheet and dialog titles.
- The list is an ordered list. Each field is named `Chapter 2 starts on page`, points at its problem's sentence (aria-describedby) and has aria-invalid while it shows. The bars are aria-hidden; `52 pages` is text.
- **Keyboard**: Enter goes from field to field, and from the last one to `Save pages`. Tab also stops at each ⋮. Escape closes a menu, a sheet, the line or a dialog (`Keep editing`), and focus returns to its button.
- After a move focus stays on that part's ⋮; after a removal it goes to the next part's ⋮.
- **Announced**: a problem's sentence (alert), the number of problems left (polite), the filled-in count when a field is left, `Saving…`, the snackbars. Couldn't save is an alert.
- Save when unavailable uses aria-disabled, stays focusable and is described by its reason.
- The page fields use `inputmode="numeric"` and `enterkeyhint="next"`.
- **In a short window** (200% zoom) the Save bar stands at the end of the page instead of sticking.
- Targets at least 44 px high. Focus ember, 2 px, 3 px out, clear of the bars.
- **Checked in the prototype**: 20 states at 1280, 820, 412 and 320 px, no sideways scroll.

## What the server sends ready-made, and accepts (no maths in the page)
- **Load**: the title, the way back, `4 of 6 start pages filled in`, the first text page and last page, and per part: id, kind, number, label, name as words, title (only when it may show), start page. For a story also the switch and whether a matching book is known. The version it starts from.
- **A preview for every change** (as on Log reading, debounced; the old answer stays until the new one is there): per part the bar's width in percent, `52 pages` as words, and its problem sentence or none; the count line; the number of problems as words; whether Save is allowed. **The page never adds, subtracts or compares pages.** The page decides only when to show a sentence: once its field has been left.
- **The one line**: the page sends the text; the server splits it and answers with the start pages, or the "too many numbers" sentence.
- **Save**: the whole list in order (id or new, kind, number, label, title, start page), the switch for a story, and the version. It refuses problems with the same sentences. A title left empty on a part whose title is hidden **stays as it is**, and the answer must not say that there is one.
- **Changed elsewhere (409)**: the new version, and per part that differs its name, his value and the other one, as words.
- **Books for a story**: name, parts as words, whether it matches, in order; filtered by the title rules on the server.
- **After saving**: the snackbar's words. The volume and the story refresh their chapters.
- **For Volumes and the Story page**: whether `Edit pages` shows.

## Where the prototype differs
- **The server is imitated** in the page (lengths, bars, problems, the count, splitting the line). The app does none of this in the page.
- **The number keyboard** is only a drawing. In the one-line field its last key reads `Space`; a real keyboard may offer only `.` or `-`, which work as separators too.
- **The page after saving** is a short stand-in for the volume's and the story's own Chapters, there to show `Edit pages`.
- `Reading` stays current in the top bar for the story too; the build marks `Side content`.
- `Change these on Volume 6` opens that stand-in, not the book's form.
- **Changed elsewhere** and **Couldn't save** can only be opened with the State switch. The version with nothing typed yet isn't drawn.
- The scenes are stand-ins. Focus isn't kept inside the sheets, and swiping them closed isn't there.
- **Fonts are embedded** as base64. If the spoiler guard trips on random letters in them, delete the three `@font-face` lines.

## Not settled here
- **A book with very many parts** (more than about 15): the page just gets longer. `All in one line` helps.
- **The phone in a browser tab**, High contrast, Black and white: not drawn. The Save bar should be the same.

## Files in `chapter-editor-prototype/`
- `chapter-editor-prototype.html`: the prototype as one HTML file. The switches at the top are for previewing only. Use it for reference; don't copy it as it is.
- `chapter-editor-half-typed-laptop.png`: Volume 6, four pages typed, summer evening.
- `chapter-editor-typing-phone.png`: the same on the phone, with the number keyboard open.
- `chapter-editor-two-problems-laptop.png`: both problems, Save unavailable.
