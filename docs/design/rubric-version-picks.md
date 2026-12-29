# An older or trial Rubric version: Bobi's picks (29 Dec 2026)

Settled in the Claude app from the brief "Rubric, Rubric versions, How it's calculated, Settings" (28 Dec 2026, phase 62). Four questions were drawn in the chat, three options each, on the laptop and the phone. After that came one quick round and one prototype with a Device switch (laptop, tablet, phone, 320 px), 19 states, a Scene switch (4 scenes), a Theme switch (dark, light) and a Motion switch. It is in Bobi's Claude account and is private: https://claude.ai/artifact/MUNpUHZNyyEARMhayBBUe4. All sample data is made up.

## How it was settled
- **Four questions in two rounds.** The quick round was asked with them, Bobi answered only the questions, so it was built as suggested and said so. Bobi said "everything is great" to the prototype, without changes.
- Where this file and the prototype differ, **this file wins**. The differences are listed near the end.
- Phase 63 builds it. Its parts come from Rubric (`rubric-picks.md`): the plates, the opened part, editing, the three dots, the windows.

## Bobi's answers
1. **Three buttons, went up / went down / stayed, and the chosen group under them** (1C), biggest change first. The formula stands at the end.
2. **One story's change: the old score as an outline, an arrow, today's score as a chip, then the Shift** (2C). No dots.
3. **Pressing a story opens its parts beside the list, on the phone and the tablet in a sheet** (3B).
4. **A Draft with few ratings shows cards, one per story** (4C).

**In the whole app: an outlined score belongs to a version that isn't Current. Only a Current score is a filled chip.**

## The quick round
1. The page opens on `went up`; if that is 0, on the first button that isn't.
2. A group shows its ten biggest changes, then `Show all 15`.
3. `stayed` means exactly `=`. A Shift of 0.04 already counts as up or down.
4. Stories rated in only one of the two versions stand at the end in one quiet line that opens: `1 story without a Shift`.
5. The formula at the end can be pressed. It opens the version's parts, as on Rubric.
6. On a Draft those parts can be edited there, with the fields of Rubric.
7. The three dots hold `Rename`, on a Draft also `Delete Draft`. `Make Current` is a button on a Draft and in the dots on an Archived version.
8. `Rate next story` goes through the stories rated with the Current version in the order of Rankings, best first.
9. A Draft without ratings says `Nothing rated with v5 yet`, with `Rate a story`.
10. The opening: the older score stands first, then the newer one slides out from it into its place. (Asked with dots; changed to fit 2C.)

## Claude's choices (Bobi saw the list and said everything is great)
1. **A Draft shows cards up to 9 rated stories.** From 10 on it has the three buttons and the list.
2. **The outlined score is always the version of this page**, the filled one always the Current version.
3. **The arrow points from the older version to the newer one.** v2: old → now. v4: today → trial. So ▲ on v4 means v4 would score it higher.
4. **On the phone the three dots stand at the top right**, across from `Rubric`.
5. **A line above the phone's list explains the two kinds of score**, because there is no room for column names.

## The page on the laptop (above 1000 px; designed at 1280 × 800)
Content column max 1264 px, 40 px side padding. `Explore` is current in the top bar. **No tabs.**

1. **Scene band**, 330 px, as on Rubric.
2. **The way back** `Rubric` (chevron left, on the shade). It leads to Rubric with `Versions` open.
3. **The head**, one line, the ends at the bottom. Left the name without its code (h1, Alegreya 500, 46) and under it `v2, Archived` or `v4, Draft` (18, 500, text-2). Right, on a Draft, `Make v4 Current` (secondary), and always the three dots (icon button, 1 px edge line, 12 px corners).
4. **The three buttons**, 28 px under it, equal columns, 16 px apart: raised, 1 px line, 12 px corners. The number (Alegreya 500, 38, lining figures), under it `went up`, `went down`, `stayed` (17, 500). The chosen one has a 2 px cyan outline. A button with 0 is at 50% and can't be pressed.
5. **The list**, 28 px under them. Column names (14, muted): `With v2`, `Now`, `Shift`; on a Draft `Today`, `With v4`, `Shift`. Then rows of 52 px with a 1 px line above:
   - the story's name;
   - the older score (74 px column), a right arrow (18 px, muted), the newer score (84 px column);
   - the Shift at the right (500, tabular figures): `▲ 2.99`, `▼ 2.41`, `=`.
   - **Outlined score**: 2 px text-colour outline, no fill, fully rounded, 58 px wide, 15, 500. **Filled score**: the score chip in its band's colour.
   - Order: the size of the Shift, biggest first; ties by name. `Show all 15` (cyan, 52 px) after ten.
6. **An opened story** (3B): its row gets a 2 px cyan outline with 10 px corners. A panel of 380 px opens at the right, the list keeps the rest, 30 px apart. The panel is raised, 16 px corners, and stays in view while the list scrolls (76 px from the top):
   - the name (h3, Alegreya 500, 23) and the X;
   - `With v2` and the outlined score; its parts as bars;
   - `Now, with v3` (on a Draft `Today, with v3`) and the chip; its parts as bars;
   - a 1 px line, `Shift` and its value; the link `Open the story`.
   - **The bars** are the Story page's, on the scale −3 to +5: name 92 px, the bar 11 px high, the value 46 px; `#7CC8FF` above zero, `#B9A0F0` below, a 2 px zero line in edge colour. v2 with one decimal, v3 and v4 with two.
7. **`1 story without a Shift`**, a fold line of 56 px, only when there is one. Open: the name, its outlined score, `Not rated with v3` (15, muted). A row leads to the story. A story rated with v3 but not with this version isn't listed: `3 of 27 stories rated` says it on a Draft.
8. **The formula**, a raised bar over the full width (14 px corners): `Score = Psychology + Lore + Delivery` (Alegreya 500, 26) and a chevron. Pressed, the parts stand under it as Rubric's plates, three or four columns. A part without items (v2) opens with only its text. On a Draft an opened part has `Edit part`.
9. 110 px of space at the end. No round Log button.

### A Draft with 1 to 9 rated stories
Instead of the buttons and the list:
- `3 of 27 stories rated with v4` (18, 500).
- **Cards** in three columns, 14 px apart (two while the panel is open), biggest change first: raised, 1 px line, 14 px corners. The name (Alegreya 500, 21), then three lines of 40 px: `With v4` and the outlined score, `Today, with v3` and the chip, `Shift` and its value. Pressing a card opens the same panel; its outline becomes cyan.
- `Rate next story` (secondary) under them.

### A Draft with 10 or more
The buttons and the list. Under the list `Rate next story` with `12 of 27 stories rated with v4` (text-2) beside it. When all are rated, the button is gone.

### A Draft with none
`Nothing rated with v5 yet` / `Rate a story with it and see what it does to your scores.` / `Rate a story` (primary). The formula stays under it.

### Windows
`Rename v4`, `Make v4 Current?` and `Delete v4 and its 3 ratings?` as on Rubric. After Make Current, Rubric opens on Versions with the snackbar `v4 is Current` and `Undo`. After Delete Draft, Rubric opens on Versions with `v4 deleted`.

## The page on a tablet (700 to 1000 px; designed at 820)
As the laptop with 28 px side padding, the title 42. Cards in two columns. **An opened story comes as a sheet from below**, not beside the list.

## The page on the phone (700 px and below; designed at 412 × 860)
20 px side padding. Installed app: no top bar, the bottom bar with the raised `Log`.

1. **`Rubric` at the left and the three dots at the right**, one line.
2. **The title** 31, `v2, Archived` 16. On a Draft `Make v4 Current` under it.
3. **The three buttons** in one row, 8 px apart, the number 30.
4. **The key** (15, muted): `Outlined: with v2. Filled: now, with v3.`, on a Draft `Filled: today, with v3. Outlined: with v4.`
5. **A row has two lines**: the name, under it the two scores with the arrow, and the Shift at the right.
6. **An opened story is a sheet**: a grip, the name, the X, the same content as the panel.
7. **The formula** 19. v2's parts under each other, each opening under its own plate; four parts in two columns as on Rubric.
8. **Cards** under each other, `Rate next story` over the full width.

At **320 px**: the title 26 and may take two lines, the formula 17 and may take two lines. Nothing scrolls sideways.

## States (the preview switch)
| State | What shows |
| --- | --- |
| v2, went up / went down / stayed | 15, 9 and 1 stories |
| A story opened | the panel, on phone and tablet the sheet |
| All 15 shown | the whole group |
| Without a Shift | the line opened, one story |
| The formula opened | v2's three plates, Psychology open |
| Three dots open | `Rename`, `Make Current` |
| v4, 3 stories; a story opened; parts opened; editing a part | cards; the panel; Rubric's parts and fields |
| A Draft with 12 | 8 up, 3 down, 1 stayed |
| A Draft with none | the empty words |
| Make v4 Current, Delete Draft | the windows |
| Offline | `You're offline. This is the copy saved on this device. You can make changes when you're back.`, `As of 17 Dec 2026, 21:40`. Everything opens; rating, `Edit part`, `Make Current`, `Rename`, `Delete Draft` are at 50% with the reason |
| Loading | skeletons for the title, the buttons and the rows; `Loading…` |
| Couldn't load | `Couldn't load this version`, `Check your connection and try again.`, `Try again`, `Error ID: E-7K2MQD`; role alert |

**The address of the Current version** (`/rubric/v3`) leads to `/rubric`. An unknown code is the app's own "not found" page. A range that is too small, unsaved changes and "changed elsewhere" while editing a part: as on Rubric.

## The address
`/rubric/v2`; `?show=down`, `?show=stayed`; `&story=<id>`; `&formula=open&part=lore`; `&edit=yes`. Opening a story adds a step, so Back closes the sheet; the rest replaces it. Tab title `v2 · Re:Zero DB`.

## Colours
Tokens only, no new values. Measured on four scenes, worst case:

| Pair | Dark | Light |
| --- | --- | --- |
| text (outlined score, Shift) on ground; on raised | 13.21; 11.04 | 13.81; 11.96 |
| muted (column names, key) on ground; on raised | 5.97; 4.99 | 5.66; 4.90 |
| text-2 on ground | 9.80 | 8.37 |
| action ink (`Show all`, `Open the story`) on ground | 10.79 | 6.11 |

In Light the chips and the bars have their 1 px `bandOutline`.

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Opening, first time in a visit | the title rises (450 ms); the buttons (50 ms apart); from 320 ms the rows with the first score (45 ms apart); 260 ms after its row the second score slides out from the first into its place (620 ms); then the arrow and the Shift. About 1.9 s | everything fades in, 300 ms | none |
| Later in the visit, or with something open | fades in | fade | none |
| Changing the group | the same slide, from 0 ms | fade | at once |
| Show all | the new rows rise, 25 ms apart | fade | at once |
| A story | laptop: the panel rises 12 px, 320 ms; phone and tablet: the sheet rises, 420 ms | fade | none |
| Cards | rise, 80 ms apart | fade | none |
| The formula, a part, windows | as on Rubric | fade | none |

Only transform and opacity animate. Nothing waits for the opening. The device's reduce-motion setting means Off.

## Access
- **One h1**, the version's name. The panel's and the sheet's name is a heading; the opened part an h3.
- **The three buttons are tabs** (`tablist`); left and right change them and skip a 0.
- **A row is one button** with aria-expanded: `A Map Without Names: with v2 5.8, now 8.70, up 2.90`. Up and down arrows move through the rows; on the laptop with the panel open they change the story in it.
- **Escape** closes the panel, the sheet, the menu, the part; focus returns to what opened it. The sheet holds the focus; the panel doesn't.
- **Never colour alone**: outline and fill, the arrow's direction and the word in the label.
- Focus ember, 2 px, 3 px out.
- **Checked in the prototype**: 19 states at 1280, 820, 412 and 320 px, dark and light: no sideways scroll, targets at least 44 px, no errors while pressing through the paths.

## What the server sends ready-made (no maths in the page)
- **The version**: code, name, status, formula line, its parts (as on Rubric), what may be done with it.
- **The three counts**, and which group opens first.
- **Per story with a Shift**, already sorted in its group: id, name by the title rules, both scores as words, the Current one's band, the group, the Shift as words (`▲ 2.99`) and as a sentence (`up 2.99`), both sets of parts as words with their places on the −3 to +5 scale.
- **Stories without a Shift**, `rated of all` as one sentence, whether it shows cards or buttons, and the next story to rate.
- **Shift** as in `03`: from the exact scores, then rounded; Archived is Current minus old, a Draft is Draft minus Current. The group follows the rounded Shift.
- Nothing here counts anywhere else in the app.

## Where the prototype differs
- **The server is imitated**: scores, Shifts and places are worked out in the page. The app does none of this in the page.
- **The Draft with 12** has 9 invented ratings more than the brief.
- **v2's part texts** are a stand-in sentence; the app shows Bobi's own.
- **Links lead nowhere**; a snackbar says where they would lead. The browser's Back isn't wired; the address line above the page shows what it would be.
- **Later in a visit** the prototype always plays the full opening.
- `Saving…`, a range that is too small, unsaved changes and "changed elsewhere" are drawn in Rubric's prototype, not here.

## Not settled here
- **Where a story is rated with a Draft.** `Rate next story` should open that story's edit page with the Draft's fields; whether it then goes straight on to the next one is open.
- **Rubric when a version with another formula is Current** (left open in `rubric-picks.md`): the formula in one line, `Score = Psychology + Lore + Delivery`, at the size of Rubric's formula, with its plates under it as here. Drawn only at this page's size.
- 102 stories in v2: drawn with 26. The phone in a browser tab, High contrast, Black and white, 200% zoom, the 12 painted scenes: not drawn or measured.

## Files in `rubric-version-prototype/`
- `rubric-version-prototype.html`: the prototype as one HTML file, for reference only.
- `rubric-version-v2-laptop.png`, `rubric-version-v2-phone.png`: v2, went up, summer evening.
- `rubric-version-story-opened-laptop.png`: a story opened beside the list.
