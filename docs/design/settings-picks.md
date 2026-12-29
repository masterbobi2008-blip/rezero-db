# Settings: Bobi's picks (29 Dec 2026)

Settled in the Claude app from the brief "Rubric, Rubric versions, How it's calculated, Settings" (28 Dec 2026, phase 67). All 13 questions were drawn in the chat, three options each, on the laptop and the phone. After that came one quick round and one prototype with a Device switch (laptop, tablet, phone, 320 px), 43 states, a Scene switch (4 scenes), a Theme switch (dark, light) and a Motion switch. It is in Bobi's Claude account and is private: https://claude.ai/artifact/GRH9TYFpk6fANBadHcyv7K. All sample data is made up.

## How it was settled
- **Thirteen questions in four rounds**, then sixteen small ones in one go, then the prototype. Bobi said "everything is great" to it, without changes. The brief's question about Account, What's new and About went into the quick round (2).
- Where this file and the prototype differ, **this file wins**. The differences are listed near the end.

## What is built when
| Part | When |
| --- | --- |
| The page, the list, Display (without the theme), Reading, Rubric, Covers and spines, About and credits, the links to Account and What's new, the dot, How the app is doing with the version, the log | **now, phase 68** |
| Google Sheet: the room, linking, Push now, Push after each save; the Push plate | waits for the push (69 to 71) |
| Pull, its page, the Pull plate | waits for 72 |
| Backups: the room, Back up now, Download everything, the warning, the Backup plate | waits for 73 |
| `Check this backup` | waits for 74 |
| The line at the top | with the first of the two (71 or 73); it speaks only about what exists |
| The theme (Automatic, Dark, Light, High contrast, Black and white) | waits for 101 and 102 |

**Until then** (13B): `Google Sheet` and `Backups` stand in the list, muted, with a dashed tag `Later`, and can't be pressed; `Theme` stands the same way as the last row of Display. There is no line at the top and there are no plates. The state `Before the sheet and the backups` in the prototype is the page as phase 68 ships it.

## Bobi's answers
1. **A list of rooms, the chosen one open beside it** (1A). On the phone the list first, and each room is a page of its own.
2. **Ten groups under three small headings** (2B).
3. **A line at the top always says how everything is** (3B); a problem turns it red.
4. **A setting is a name with an info icon** (4B), its explanation in a bubble.
5. **Everything saves at once, with a small `Saved` beside it** (5A).
6. **Only the bubble says that a setting holds only on this device** (6C).
7. **The text size shows in a small sample; the app follows on leaving** (7B).
8. **The spines stand on a shelf** (8A), a missing one is a dashed gap.
9. **The sheet's room: one sentence, two buttons, the rest below** (9A).
10. **Pull is a table, the app and the sheet side by side, changed numbers underlined** (10C).
11. **The backups' room is built the same way: sentence, buttons, list** (11A).
12. **A plate per job with its last result; the log has a page of its own** (12B).
13. **What isn't built yet stands in the list, quiet, with `Later`** (13B).

## The quick round (all yes)
1. The laptop opens on Display, the phone on the list.
2. Account and What's new lead to their own pages. About and credits is a room.
3. Something new: `What's new` has a dot and `New`, the gear has the same dot.
4. The line turns red when the last backup is more than 2 days old, or when the last push failed and hasn't worked since. Pressing it opens that room; when all is right it opens How the app is doing.
5. No line until the sheet or the backups exist.
6. `Theme` has `Later` in Display.
7. The sample shows two rows, so it shows the row density too. The rest of the app follows on leaving Display.
8. Volumes out in English is a number with − and +, never below the volume he is reading.
9. Turning on `Show all covers` asks first; turning it off doesn't.
10. For a volume he hasn't reached the spines say only `Picture stored`.
11. Removing a spine happens at once, with `Undo`.
12. Pull is a page of its own. Everything is ticked at first, with one box on top for all.
13. A change left unticked isn't offered again until it changes in the sheet once more.
14. `Download everything` asks: Excel or JSON.
15. The log has a search, a switch `Only problems` and the days as headings. A failed line opens its details.
16. A failed job stays on its plate until the end of that day.

## Claude's choices (Bobi saw the list and said everything is great)
1. **On the phone and at 320 px Pull puts the app and the sheet under each other**, so the numbers line up. The tablet and the laptop have them side by side.
2. **The bubble ends with** `Holds only on this device.` or `Holds on all your devices.`
3. **Offline, the settings of this device still work**; the rest waits.
4. **Changed on another device**: the page asks which value he wants.
5. **A failed job's plate shows the error ID** and opens the log there.

## The page on the laptop (above 1000 px; designed at 1280 × 800)
Content column max 1264 px, 40 px side padding. The gear in the top bar is the current item (text colour, 2 px cyan underline). No tabs.

1. **Scene band**, 250 px.
2. **The title** `Settings` (h1, Alegreya 500, 46) on the shade.
3. **The line** (later), 30 px under it, a button over the full width, at least 64 px: raised, 1 px line, 14 px corners; an icon (25 px), two lines (500; 16, text-2), a chevron. All right: `Everything is all right` / `Backup today at 03:10, sheet written at 21:38`. Red: a danger outline, icon and first line: `Last backup 4 days ago` / `13 Dec 2026, 03:10. Everything else is all right.`; `The backup didn't work`; `Your sheet is behind`.
4. **Two columns**, 30 px apart: the list (270 px) and the room.
5. **The list**: three headings (h2, 15, muted) `The app`: Display, Reading, Rubric, Covers and spines; `Your data`: Google Sheet, Backups, How the app is doing; `More`: Account, What's new, About and credits. Rows 44 px, 10 px corners; the current one raised with a 2 px cyan outline. Account and What's new have a chevron. New: a 9 px cyan dot and `New`.
6. **The room**: raised, 16 px corners, padding 20 / 28, at least 300 px high. Its name (h2, Alegreya 500, 30), then rows of at least 68 px with a 1 px line between: the name (500) with its info icon (44 px target) at the left, the control at the right.

### The controls
- **A choice**: a segmented group, 44 px, 1 px edge line, 12 px corners; the chosen one in the primary's deep fill with its cyan edge. A radio group; arrows move.
- **A switch**: 52 × 30 px in a 60 × 44 px target.
- **`Saved`** (check icon, 16, text-2) stands left of the control (phone: under it) for 2.6 s. **`Couldn't save`** in danger ink with `Try again`; the control goes back to the stored value. It stays until it is pressed.
- **The bubble**: 330 px, as on the other pages (`how-its-calculated-picks.md`), without a sum and without `Read more`.

### Display
`Row density` Comfortable, Compact (account) · `Text size` 90%, 100%, 115%, 130% (device) · the sample · `The app opens on` Home, Daily Log, Side content (device) · `How much moves` Full, Reduced, Off (device) · `Theme` `Later`.
- **The sample**: a box on ground, 14 px corners, two list rows with a made-up or his own story, pages and score chip, in the chosen size and density. aria-hidden.
- **Bubbles**: `How close the rows stand in your lists. It's the same setting as the button on the lists.` · `Makes all words larger or smaller.` · `The page you see first when you open the app.` · `Full: pages slide and pictures build themselves. Reduced: things only fade. Off: nothing moves.` When the device asks for less motion, that sentence as it is today stays under the row.

### Reading
`Volumes out in English`: − , the number (Alegreya 500, 24), +. Bubble: `How many volumes you can buy in English. Raise it when a new one comes out.`

### Rubric
`v3 is Current since` with the app's date field; the name follows the Current version. Bubble: `Rubric shows this date under its name. It changes no score.` Errors: `This date can't be after today.`, `Type a date, for example 28 Nov 2026.` Then the row `Open Rubric`.

### Covers and spines
- `Show all covers`, a switch. Bubble: `Off: the cover of a volume you haven't reached stays hidden. On: every cover shows.` Turning it on: a window `Show all covers?` / `You'll also see the covers of volumes you haven't reached. They can give something away.` / `Keep them hidden`, `Show all covers` (primary).
- `Spines` (h3, 22): **the shelf** with the volumes he has reached (7 today), 58 × 180 px each, 11 px apart, on a 7 px plank; without a picture a dashed outline with the number. The pressed one has a 2 px cyan outline.
- Under it: `Volume 3`, `Replace picture`, `Remove`, or `Add picture`. Then `A photo of the book's back, taller than it's wide. JPEG, PNG or WebP, up to 10 MB.`
- `Show all 30 volumes`: the others as small outlines (44 × 88 px) with their number; a stored one has a lock, and its row says `Picture stored`.
- **Refused**, in danger ink under the buttons: `This picture is too small. Choose a larger one.`; the other refusals as they are worded today.
- Snackbars: `Picture of Volume 7 added`, `… replaced`, `… removed` with `Undo`.
- With more than seven volumes reached the shelf wraps onto a second plank.

### Google Sheet (later)
- **The sentence**: an icon (31 px), `Your sheet is up to date` (Alegreya 500, 26), `Pushed today at 21:38`, `Last pull 12 Dec 2026, 18:05`. Buttons `Push now`, `Pull from the sheet`. Rows: `Push after each save` (switch; bubble `A few seconds after every change the app writes it into your sheet. Off: only when you press Push now.`), `Your sheet` with its name.
- **Pushing**: a turning icon, `Writing to your sheet…` / `This takes a few seconds`; both buttons at 50%.
- **Failed**: danger, `Your sheet is behind` / `Google didn't answer at 21:38. The app tries again every minute. Error ID: E-7K2M4P`.
- **None linked**: `No sheet linked yet` / `The app can keep a copy of your reading and scores in a Google Sheet.` / `Link your sheet` (primary).
- **The window**: `Link to the sheet`, `Paste it from the address bar`, `Share the sheet with the app first, as Editor.` or `Now linked: Side stories`; `Cancel`, `Link sheet` / `Save link`.

### Pull (later, `/settings/pull`)
A page of its own without the list: the way back `Google Sheet`, `Pull from the sheet` (h1), `5 changed ratings, 2 new rows`.
- **The table**: a tick box (24 px in 44 px), the story (500), then `The app` and `Your sheet`, 350 px each: Character, World, Reach, Craft and the score chip. Rows 58 px. A changed number in text colour, 500, with a 2 px cyan underline.
- `All` on top, half ticked when some are. An unticked row at 50%.
- Under a name (15, muted): `Rated for the first time`, `New row`. In place of numbers: `No rating yet`, `Not in the app`.
- **At the foot**, always in view: `Cancel` and `Accept 7 changes` (primary); nothing ticked: `Tick a change first` at 50%.
- **After it**: the sheet's room, snackbar `7 changes taken from your sheet`.
- **Nothing new**: `Nothing new in your sheet` / `Your last pull was on 12 Dec 2026, at 18:05. Nothing changed since then.` / `Back to Google Sheet`.
- What can't be pulled (`06`, "Not pulled") stands under the table as a quiet list. Not drawn.

### Backups (later)
- **The sentence**: `Your data is backed up` / `Today at 03:10, 4.2 MB, to your Google Drive`. Buttons `Back up now`, `Download everything` with a menu `Excel`, `JSON`.
- **The list**: rows 54 px: date and time, what a check said, the size, three dots with `Check this backup`. Four at first, then `Show all 16`.
- **Old**: danger, `Last backup 4 days ago` / `13 Dec 2026, 03:10, 4.1 MB`; `Back up now` becomes the primary. **Running**: `Backing up…` / `This takes about a minute. You can leave this page.` **Failed**: `The backup didn't work` / `Google Drive didn't answer. Your older backups are safe. Error ID: E-4M8RTD` / `Try again`. **Checking**: `Checking…`, then `All right, checked today`.
- Restoring isn't done in the app and isn't mentioned.

### How the app is doing
- **Three plates** (later), on ground, 14 px corners: `Backup`, `Push`, `Pull`; the time (Alegreya 500, 25), one line (16, text-2). A failure of today under a 1 px line in danger ink with the icon: `20:52 failed, E-7K2M4P`, a button into the log.
- The rows `Open the log` with `Last 30 days`, and `Version` `0.58`.

### The log (`/settings/log`)
A page of its own: the way back `How the app is doing`, `Log` (h1), `The last 30 days`. A search field `Search, or type an error ID` and the switch `Only problems`. Then a heading per day (h2, Alegreya 500, 20) and rows of 58 px: the time (muted), what (500), the result (16, text-2), a check or, for a problem, danger ink with the alert icon and the error ID.
- **A problem opens** under its row: `What`, `Why`, `After that`, `Error ID`.
- **It shows what the log table holds** (sign-ins, jobs, warnings, errors) in plain words. **The log never holds names or titles**, so none is shown; the sample lines `Reading saved` and `Rating saved` with a title are only the prototype's.
- **Nothing found**: `Nothing in the last 30 days has “E-9XX2PQ” in it.`, only problems and none: `No problems in the last 30 days.`; `Show everything`.

### About and credits
Two columns: `Version`, `Made by`, `Fonts`, `Icons`, `Built with`. The real licences and versions come from the build.

## The page on a tablet (700 to 1000 px; designed at 820)
As the laptop: 28 px side padding, the list 206 px, 20 px apart, the room's padding 16 / 20. The plates under each other. Pull's columns 272 px each, small labels 13.

## The page on the phone (700 px and below; designed at 412 × 860)
1. **`/settings` is the list**: the title 31, the line, the three groups with rows of 52 px, a 1 px line above and a chevron.
2. **A room is a page**: the way back `Settings`, its name as the h1 (31), the same rows without a panel. A choice stands under its name.
3. **Windows are sheets**, the primary button on top.
4. **Pull**: per story the name with its tick box, then small labels `Char.`, `World`, `Reach`, `Craft`, `Score` and two lines `App` and `Sheet`. The two buttons stand above the bottom bar.
5. **A backup's check** stands under its date.

At **320 px**: the names 27, the shelf in two planks of four and three, `Volumes out in English` wraps. Nothing scrolls sideways, also with 130% text.

## States (the preview switch)
The list (phone) · Display · an explanation open · the sample at 130% · 130% after leaving · saved · couldn't save · changed elsewhere · Reading · Rubric · a date after today · Covers and spines · Show all covers, asked · a volume without a picture · a spine added, too small, removed · all 30 · Google Sheet, pushing, failed, not linked · Pull, two left out, nothing new, after accepting · Backups, 4 days ago, running, failed, checking, Excel or JSON · How the app is doing · the log, a failed line open, one error ID, nothing found · About and credits · something new · before the sheet and the backups.
- **Changed elsewhere**, a danger outline under the row: `This was changed on another device. It says 31 there.` `Use 31`, `Keep 30`.
- **Offline**: `You're offline. You can still change the settings of this device. The rest waits until you're back.` The others at 50% with the reason.
- **Loading**: the title, skeletons for the line, the list and the room. **Couldn't load**: `Couldn't load your settings`, `Check your connection and try again.`, `Try again`, `Error ID: E-7K2MQD`; role alert. The device's settings still work then.

## The address
`/settings` (the laptop shows Display there, the phone the list), `/settings/display`, `/reading`, `/rubric`, `/covers` with `?volume=7`, `/sheet`, `/pull`, `/backups`, `/app`, `/log` with `?q=`, `?show=problems`, `?open=E-7K2M4P`, `/about`, all under `/settings/`. Every room adds a step, so Back works. Tab titles `Display · Settings · Re:Zero DB`, `Log · Re:Zero DB`.

## Colours
Tokens only. Measured on four scenes, worst case:

| Pair | Dark | Light |
| --- | --- | --- |
| text; text-2; muted, on raised | 11.04; 8.19; 4.99 | 11.96; 7.24; 4.90 |
| danger ink on raised; on ground | 4.76; 5.70 | 5.45; 6.29 |
| action ink on raised | 9.02 | 5.29 |
| the chosen choice's text on its fill | 11.48 | 7.05 |

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Opening | the title rises (450 ms), the line, the list's rows (22 ms apart), then the room; its rows fade in (50 ms apart). About 0.9 s | everything fades in, 300 ms | none |
| A room, a page of its own | rises 12 px, 300 ms | fade | none |
| `Saved` | fades in, 220 ms | fade | there at once |
| A spine added or put back | drops onto the shelf, 480 ms | fade | none |
| A bubble; a window; a sheet; an opened log line | 180 ms; 260 ms; 420 ms; 280 ms, as elsewhere | fade | none |
| The text size | no movement: the sample changes at once | the same | the same |

Only transform and opacity animate. The device's reduce-motion setting means Off.

## Access
- **One h1**: `Settings` on the laptop, the room's name on the phone. The list is a `nav` named `Settings` with h2 groups; aria-current on the open room. Opening a room puts the focus on its heading.
- **Choices are radio groups**, switches have role switch, tick boxes role checkbox with the half state. `Saved` is announced politely, `Couldn't save` at once.
- **The info icon**: `What Text size does`, aria-expanded; Escape closes, focus returns.
- **A spine**: `Volume 7, no picture yet`; left and right move along the shelf. After adding or removing one the focus stays on its place.
- **Pull is a real table** with column headings for both sides; a changed number is read as `World 1.75, was 1.25`.
- **Never colour alone**: icon and words for a problem, an underline and weight for a change.
- Focus ember, 2 px, 3 px out.
- **Checked in the prototype**: 43 states at 1280, 820, 412 and 320 px, dark and light: no sideways scroll, targets at least 44 px, no errors while pressing through the paths.

## What the server sends and accepts (no maths in the page)
- **The settings of the account**, each with its version: density, volumes out in English and its lowest value, the Current version's name and date, show all covers, push after each save. Each saves alone; a newer version answers "changed elsewhere" with the current value.
- **The settings of this device** stay in the browser and never reach the server: text size, start page, motion.
- **Spines**: per volume whether one is stored; a picture only for a volume that is reached, also with `Show all covers` on.
- **Later**: the line's two sentences, its state and where it leads; the sheet's and the backups' sentences; the lists as words; Pull's offers as in `06`, every number and score as words with a mark for "changed".
- **The log**: rows by day with words made from the event's kind, the error ID and its details; search by words and by ID on the server; behind sign-in; never a name, a title or an address.

## Where the prototype differs
- **The server is imitated**; adding a picture doesn't open a file window; the backup and the push take two seconds.
- **At 130% the prototype enlarges only the page**, not the bars. In the app every word grows, the bars' too.
- **The log's sample lines** hold a story title; the app's don't.
- **Links lead nowhere**; a snackbar says where they would lead. The browser's Back isn't wired; the address line shows what it would be.
- **Fonts are embedded** as base64. If the spoiler guard trips on random letters in them, delete the four `@font-face` lines.

## Not settled here
- **The themes' choice** in Display: drawn with phases 101 and 102.
- A long list of what couldn't be pulled, more than about 30 changes in one pull, a sheet the app may no longer open: not drawn.
- The phone in a browser tab, High contrast, Black and white, 200% zoom, the 12 painted scenes: not drawn or measured.

## Files in `settings-prototype/`
- `settings-prototype.html`: the prototype as one HTML file, for reference only.
- `settings-display-laptop.png`, `settings-list-phone.png`: Display, and the list on the phone.
- `settings-pull-laptop.png`, `settings-pull-phone.png`: Pull.
