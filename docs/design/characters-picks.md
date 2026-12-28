# Characters: Bobi's picks (28 Dec 2026)

Settled in the Claude app from the brief "Characters, Locations, Camps and the two section pages" (28 Dec 2026, phase 53). All 15 questions were drawn in the chat, three options each, on the laptop and the phone; two of them (1 and 8) took a second round. After that came one quick round and one prototype with a Device switch (laptop, tablet, phone, 320 px), 23 states, a Scene switch (4 scenes), a Theme switch (dark, light) and a Motion switch. It is in Bobi's Claude account and is private: https://claude.ai/artifact/QtmBhgXChLzJYMYWNb9a5K. All sample data is made up. No volume above 6 appears.

## How it was settled
- **Fifteen questions in five rounds**, then sixteen small ones in one go, then the prototype. Bobi said ok to it without changes.
- **Changed later the same day by the section pages** (`section-pages-picks.md`): every page under Explore has the tabs of its section at the top. A quiet link `19 places`, which had come from Locations, is gone again.
- **No monograms.** The brief expected two-letter monograms. Bobi found 82 of them "cursed", so a character is a plate with the whole name. The own look of a character (block P) later fills the plate.
- Where this file and the prototype differ, **this file wins**. The differences are listed near the end.
- Phase 54 builds it. Locations (55, 56) takes its parts from here, so build the plates, the panel, the windows and the merge as shared components.

## Bobi's answers
**A. The page**
1. **Name plates** (C, second round). Everyone has a plate with the whole name; the leads get large ones that say how far you are, the many get small ones.
2. **One big number at the top** (B): `82` `characters met so far`.
3. **Three sizes** (A), **with groups** under them (from C): the first three large, the next four medium, everyone else small under headings.
4. **A large plate says the number of stories, the ribbon and what's left** (A), **and the average score** (from B).
5. **No mark on the plates** (A).

**B. The opened character**
6. **Beside the plates** (B): a panel on the right, and the plates move together. On the phone a sheet.
7. **One list with a switch** (C): `To read`, `Read`, `All`.
8. **An icon and a word** (B, second round), in his own colours: **a glowing yellow star for main, a light green dot for supporting**.

**C. Finding**
9. **Search and a sort button** (A); both stay in a slim bar when scrolling.
10. **First met shows only in the opened character** (A), and you can sort by it.
11. **Sorted another way, the leads stay on top** (A). Only the small plates change their order.

**D. The rest**
12. **Tidying up is behind the three dots** (A): in the panel for one person, at the top of the page for the rest.
13. **The merge is a picture** (A): the two plates, and the one that comes out.
14. **The one you looked at last is open on arrival** (C), on the laptop, on this device.
15. **The opening: in the order you met them** (B), volume by volume.

## The quick round (all yes)
1. A large or medium plate needs at least 2 stories. In the first days everyone is small.
2. The same number of stories: the one met first comes first.
3. Small plates show the number of stories. Sorted by average or first met, they show that instead.
4. The sorts: `Most stories`, `Name`, `First met`, `Average`. When sorted, the rest is one group, `Everyone else`.
5. On the phone the number has its own line; under it search, sort and the three dots.
6. Pressing the same plate again, the X or Escape closes the panel. Pressing someone else swaps it.
7. 6 stories, then `Show all 27`. The longer list scrolls inside the panel.
8. Nothing left to read: it opens on `Read`.
9. Bypassed and dropped stories only under `All`, at the end, with their status in words.
10. At the end the link `See them on Side content`, filtered to this character.
11. In no side story: only `First met in Volume 6` and `In no side story so far`.
12. Search also finds other names. While searching, everyone is a small plate, with `also Alder Wren` under the name if that is what matched.
13. A merge can't be undone, and the window says so.
14. Hiding happens at once, with `Undo`. Hidden characters don't count. They are under `Hidden by you`, in the three dots at the top.
15. `Add character` asks for the name, other names and where you first met them.
16. The full opening once per visit, later a fade. The last one's panel comes in at the end.

## Claude's choices (Bobi saw the list and said ok)
1. **On the tablet a character opens as a sheet**, as on the phone.
2. **With the panel open, the plates lose the word `average`** and keep the score chip.
3. **The panel also says** the pages read of all, and `Main in 33, supporting in 15`.
4. **The slim bar** holds `82 characters`, search and sort.
5. **A name that is taken**, under `Add character`: `You already have Alder.`, and nothing is added.

## The page on the laptop (above 1000 px; designed at 1280 × 800)
Content column max 1264 px with 40 px side padding. `Explore` is the current item in the top bar. **The tabs of Explore** (`Characters`, `Locations`, `Camps`) come first, on the painting, as in `section-pages-picks.md`.

1. **Scene band**, 380 px, fading into ground from 42% of its height; aria-hidden; no particle behind the number.
2. **The top**, on the shade (as on Stats): `82` (Bodoni Moda 500, 120, lining figures), 18 px beside it, bottoms aligned, on two lines `characters` / `met so far` (Alegreya 500, 28). With one: `character`.
3. **The tools**, at the right on the same bottom line, 10 px apart, all 46 px tall, 12 px corners, 1 px edge outline, the band backing: the search field (310 px, icon, `Search characters`, a clear button when filled), the sort button (icon and the current sort), the three dots (46 × 46).
4. **The plates**, 30 px under it (below).
5. 110 px of space at the end. No round Log button.

### The plates
All: raised, 1 px line, 12 px corners; hover moves the fill 4% towards text; the open one has a 2 px cyan outline. The whole plate is one button.

| Size | Who | Columns, panel closed / open | Inside |
| --- | --- | --- | --- |
| Large | the first three | 3 / 3, 14 px apart | name (Alegreya 500, 38), `48 stories` (17, text-2), the ribbon (6 px), then `27 still to read` (14, muted) at the left and `average` with the chip (14) at the right. Padding 16 / 22 |
| Medium | the next four | 4 / 4, 14 px apart | the same, name 25 |
| Small | everyone else | 6 / 4, 8 px apart | name (17) at the left, the number (14, muted) at the right; at least 44 px tall, long names wrap |

- **The ribbon**: read stories as a share of all; the track is ground with a line inside; the spirit gradient.
- **Nothing left**: `all read`; if some were bypassed or dropped, `nothing left`. **No scored story**: no average.
- **The groups** under the seven, sorted by most stories: `In several stories` `45 characters`, `In one story` `21 characters`, `In no side story` `9 characters` (Alegreya 500, 20; the count 14, muted; 18 px above, 10 px below). The ribbon and its line sit at the foot of the plate, so a name on two lines doesn't push them out of line. An empty group isn't there. In `In no side story` the plates have no number.
- **Sorted another way**: one group, `Everyone else` with `A to Z`, `in the order you met them` or `best average first`. The small plates show the number of stories, `Vol. 2` (`Side` for side stories) or the average chip (`–` without one, at the end).
- **With the panel open** the page is two columns, 24 px apart: the plates, and 400 px for the panel. The word `average` leaves the plates.

### The panel (6B, 7C, 8)
Raised, 1 px line, 16 px corners. Sticky under the top bar and the slim bar (128 px); always as tall as fits on the screen with 20 px below, so its foot is in view. Head, facts, switch and foot stay; **the list scrolls**.
- **Head**: the name (h2, Alegreya 500, 30), `also Alder Wren` (text-2), at the right the three dots and Close (44 px each).
- **Facts**: the ribbon; `18 read, 27 still to read, 3 bypassed` (parts with 0 are left out; `1 dropped`); `634 of 1,962 pages read`; `Main in 33, supporting in 15`; the chips `5.5` `average,` `10.0` `best`, and at the right of that line `First met in Volume 1` (14, muted) or `First met in the side stories`. Where it isn't known: nothing.
- **The switch**: `To read 27`, `Read 18`, `All 48`, three equal parts, 44 px, the chosen one with the primary button's fill.
- **A story**, at least 62 px, a 1 px line above, one link to its page: the score chip (60 px wide, `10.00`; or `No score`), the name (500, wraps), under it (14, 6 px below): the role, then in `To read` only `Reading now` with the ember dot, in `All` the status icon and word.
  - **Main**: the star (17 px, `#FFDC5E`, glowing) and `Main character` (500, text). **Supporting**: a 9 px dot (`#A6EAA4`) and `Supporting` (text-2).
- **Order**: best score first, stories without a score last. In `All`, bypassed and dropped ones after all others.
- **Foot**, over a line, 44 px: `Show all 27` (only when there are more than 6) and `See them on Side content`.
- An empty part: `Nothing left to read.`, `Nothing read yet.`
- **In no side story**: the head, `First met in Volume 6`, `In no side story so far`. No switch, no foot.

### Three dots (12A)
Menus of 236 px, raised mixed 8% towards text, rows of 44 px with an icon.
- In the panel: `Rename`, `Other names`, `Merge with someone`, `Hide`.
- At the top of the page: `Add character`, `Hidden by you` with its number.
- The sort button's menu: the four sorts, a tick at the chosen one.

### The windows
560 px in the middle over a scrim, raised, 16 px corners, padding 24 / 26; h2 28; fields 48 px; the buttons at the right, `Cancel` first.
- **`Rename Alder Wrenn`**: `Name`, `Save name`. Afterwards `Name saved`. A taken name (case ignored, other names count) leads to the merge.
- **`Merge the two?`** (13A): two plates side by side with a plus between them (`Alder Wrenn` `1 story`, `Alder` `48 stories`), an arrow down, and one plate with a cyan outline: `Alder` `49 stories` `also Alder Wren, Alder Wrenn`. Then `This can't be undone.`, `Cancel`, **`Merge into Alder`**. Afterwards `Merged into Alder`, and Alder is open.
- **`Merge Alder Wrenn with someone`**: a suggest field `Who are they really?`, `You see what happens before anything changes.`, `Show the merge`.
- **`Other names for Alder`**: one field, `Separate them with commas. Search finds them too.`, `Save names`. Afterwards `Other names saved`.
- **`Add a character`**: `Name`, `Other names` (`Separate them with commas. You can leave this empty.`), `First met in` (the volumes reached, then `Side stories`; the latest volume chosen), **`Add character`**. Afterwards `Orla added`, and she is open.
- **`Hidden by you`**: a row each, name, `3 stories`, `Show again`. Afterwards `Barnaby is back`. Empty: `Nobody is hidden. You can hide someone from the three dots in their panel.`
- **Hide**: at once; the panel closes; `Elowen hidden` with `Undo`.
- **Errors**: `Type a name first.`, `You already have Alder.`, `There is no Bo on this page. Check the name.`

### Search
Filters while typing, in names and other names, case ignored. A heading `3 characters` `for "ell"`, all small plates; the panel stays as it is. No match: `No characters match`, `Nothing matches "zzz".`, `Clear the search`.

### Slim bar
Once the tools have scrolled under the top bar: 60 px, ground, a line below; `82 characters` (`Search results` while searching), a search button (scrolls up and puts the cursor in the field), the sort button.

## The page on a tablet (700 to 1000 px; designed at 820)
28 px side padding. The tools stand under the number, the search field fills the row. Three large, four medium (without the word `average`), four small per row. A character opens as a **bottom sheet**, at most 600 px wide and 88% tall, with the panel's contents.

## The page on the phone (700 px and below; designed at 412 × 860)
20 px side padding, body 16, band 320 px.
1. **The top**: the tabs, then `82` at 80, the words at 22; then the search field, the sort button (icon only) and the three dots.
2. **One large plate** (name 36), **six medium** in two columns (name 22, without `average`), the small ones in two columns, 8 px apart.
3. **A character is a bottom sheet**: 22 px top corners, handle, at most 88% of the screen, the list scrolls inside. Nobody is open on arrival.
4. **The windows are bottom sheets**, buttons under each other, the main one on top.
5. **Slim bar** 104 px with the safe area. **Bottom bar**: `Explore` current, the usual `Log`. The snackbar sits 126 px from the bottom. 160 px of space at the end.

At **320 px**: the number is 64 px, the words 19, the field says `Search`, and the score chip on a medium plate goes under the words. Nothing scrolls sideways.

## States (the preview switch)
| State | What shows |
| --- | --- |
| Normal, 82 characters | the real size, nobody open |
| Back again, last one open | Alder in the panel (laptop); on the phone and tablet the preview shows his sheet, but in the app nobody is open there |
| 48 stories, all shown | `All`, every story, the list scrolls |
| In no side story | Maren |
| Found by another name | `wren` finds Alder, `also Alder Wren` |
| No match | `zzz` |
| Sorted by name, first met, average | the leads stay, one group |
| Scrolled down | the slim bar |
| Three dots open | the panel's menu |
| Renaming, A merge offered | Alder Wrenn |
| Changed elsewhere | in the rename window: `Alder Wrenn was changed on another device.`, `Load the new version`; saving is unavailable until then |
| Adding, Added | the window; Orla, open |
| Hidden, with Undo; Hidden by you | Elowen; the window with two |
| 12 characters | the brief's sample |
| Day 1, three characters | no large plates |
| Offline | above the top: `You're offline. This is the copy saved on this device. You can tidy up when you're back.`; `As of 17 Dec 2026, 21:40` under the number. Search, sort and opening work; adding, renaming, merging, hiding and `Show again` are unavailable |
| Loading | skeletons for the number, the tools and the plates; hidden h1 `Characters` and `Loading…` |
| Couldn't load | `Characters`, `Couldn't load your characters`, `Check your connection and try again.`, `Try again`, `Error ID: E-5M8QTB`; role alert |

## The address
`/characters?q=wren&sort=met&open=alder&stories=read`. In the app `open` is the character's id. Opening adds a step, so Back closes; swapping, sorting and typing replace it. On the laptop a plain `/characters` opens the last one looked at, without writing it into the address; if that one is hidden, merged or gone, nobody is open. Tab title `Characters · Re:Zero DB`, never with a name.

## Colours
Tokens only, plus one small new set for the two roles. They are marks beside a word, never a filled shape with text.

| Value | Used for | Check (worst of the four scenes) |
| --- | --- | --- |
| **new, `role.main`** `#FFDC5E`, glow `#FFD84D` (3 px, and 7 px at 60%) | the star | 9.25 on raised |
| **new, `role.supporting`** `#A6EAA4` | the dot | 8.82 on raised |
| Light: star `#FFCF33` with a `#7A5A00` outline and a faint glow; dot `#2E8B3A` | the same | outline 4.64, dot 3.13 on raised |
| the seven bands, `bandOutline` in Light | score chips only | as elsewhere |
| action | the open plate, the result of a merge, the chosen part, links | 9.02 on raised |
| `reading` / `readingEdge` | `Reading now` | as elsewhere |

The star is close to ember, but ember is always a round dot with `Reading now`, or a focus ring.

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Opening, first time in a visit | the number first; then the plates come in the order of `First met`: Volume 1 from 250 ms, each next volume 240 ms later, side stories last (from 88%, fading in, 500 ms spring, up to 150 ms apart inside a volume); each ribbon fills from the left 250 ms after its plate (700 ms). About 2.2 s with six volumes, **never longer than 2.5 s: with more volumes the steps get shorter**. The last one's panel at the end | everything fades in, 300 ms | none |
| Later in the visit | the page fades in and rises 12 px, 650 ms | fade | none |
| Opening, closing, sorting, searching, hiding | the plates slide to their new places (420 ms glide, position only, never stretched); new ones fade in (300 ms) | at once | at once |
| The panel | comes 24 px from the right, fading in (420 ms glide); swapping: at once | fade | none |
| Sheets, windows, menus, snackbar, buttons | as on the other pages | as there | as there |
| The star's glow | still | still | still |

Only transform and opacity animate. Nothing waits for the opening. The device's reduce-motion setting means Off.

## Access
- **One h1**, `82 characters met so far` (the drawn number is aria-hidden). h2: the groups, the panel's name, the windows.
- **Plates** are buttons in lists, with aria-expanded; their name is everything on them (`Alder, 48 stories, 27 still to read, average 5.5`).
- **The panel** is a named region after the plates. On the laptop focus stays on the plate, and the name is announced (polite). Closing puts focus back on the plate. **The sheet** and the windows are modal and take the focus.
- **The switch**: three toggle buttons (aria-pressed). **Menus**: arrows, Escape gives the focus back.
- **Never colour alone**: star and dot differ in shape and each has its word; a score is a number, its label adds the band.
- **Announced**: the number of matches, once typing pauses; the snackbars.
- Focus ember, 2 px, 3 px out; scroll-padding-top 128 px on the laptop, 112 on the phone.
- **Checked in the prototype**: 23 states at 1280, 820, 412 and 320 px: no sideways scroll, nothing cut off, targets at least 44 px; opening, searching, sorting, adding, renaming, merging, hiding, undo and Escape on the laptop and the phone.

## What the server sends ready-made (no maths in the page)
- **The top**: the number and its words. **The four sorts**: the order of the ids for each, and which seven lead.
- **Per listed character** (met and not hidden): id, name, other names, first met (words, short form `Vol. 2`, its step in the opening), number of stories with words, share read, `27 still to read`, average as a chip (value, band), group.
- **Per character, opened**: the facts as words, average and best, the three counts, the stories in order (id, name by the title rules, score chip or none, role, status, link), the filtered link. Sent with the page, so it works offline and swaps are instant.
- **The groups'** headings and counts for the plain view.
- **Hidden by you**: only names he has met and hid himself.
- **Searching** compares text the page already holds.
- **It accepts**: add (name, other names, first met), rename, other names, hide, show again, merge (from, into), each with the version it was based on. **A merge preview** answers the resulting name, number of stories and other names; a story linked to both keeps Main.
- **First met** is a volume only when that volume is finished, else `Side stories` or nothing (`docs/spec/03-rules-and-maths.md`, "Met names").
- **No trace of unmet names**: no count, no gap, nothing in the search. **A typed name that matches an unmet one is reused and becomes met, and the answer must be the same as for a new name.** The "not-met footer" of phase 54 and spec 04's "not-met count" are dropped.

## Where the prototype differs
- **The server is imitated**: counts, averages, orders and sentences are worked out in the page. The app does none of this in the page.
- **82 characters, their stories and roles** are made up; in `12 characters` the numbers are the brief's, but only Alder's and Gideon's lists are, so other lists don't add up to their numbers.
- **`Back again`** also shows the sheet on the phone and tablet. The last one isn't remembered between states.
- **The opening** plays with every state and on its button, not once per visit.
- **On the laptop the panel's name isn't announced.** Keeping focus inside a window and swiping a sheet closed aren't there.
- `Merge with someone` uses the browser's own suggestion list; the app uses its suggest field.
- Scenes are stand-ins. Links and the browser's Back button aren't wired; the line above the page shows the address.
- **Fonts are embedded** as base64. If the spoiler guard trips on random letters in them, delete the four `@font-face` lines.

## Not settled here
- **Adding or renaming to a name he hid himself**: suggested, `Harriet is hidden by you.` with `Show again`.
- **Renaming to a name that exists but isn't met yet**: it must not offer a merge, because that would give the name away. What happens inside is for phase 54; the answer is `Name saved`, as always.
- **Merging away a name of the master list** (it can't be deleted): hide it and keep the link, so it doesn't come back.
- **The phone in a browser tab**, High contrast, Black and white, 200% zoom, the 12 painted scenes: not drawn or measured.

## Files in `characters-prototype/`
- `characters-prototype.html`: the prototype as one HTML file. The switches at the top are for previewing only. Use it for reference; don't copy it as it is.
- `characters-normal-laptop.png`, `characters-normal-phone.png`: 82 characters, summer evening.
- `characters-open-laptop.png`: Alder open beside the plates.
