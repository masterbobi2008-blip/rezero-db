# Rubric: Bobi's picks (29 Dec 2026)

Settled in the Claude app from the brief "Rubric, Rubric versions, How it's calculated, Settings" (28 Dec 2026, phase 59). All 16 questions were drawn in the chat, three options each, on the laptop and the phone. After that came one quick round and one prototype with a Device switch (laptop, tablet, phone, 320 px), 29 states, a Scene switch (4 scenes), a Theme switch (dark, light) and a Motion switch. It is in Bobi's Claude account and is private: https://claude.ai/artifact/2w4erxHxJBib4KPpH6Ex9G. All sample data is made up.

## How it was settled
- **Sixteen questions in six rounds**, then fifteen small ones in one go, then the prototype. Bobi said "everything is good" to it, without changes.
- Where this file and the prototype differ, **this file wins**. The differences are listed near the end.
- Phases 60 and 61 build it. The page of a single version (62, 63) has its own file, `rubric-version-picks.md`, and takes its parts from here.

## Bobi's answers
**A. The page**
1. **One stage with three buttons, like Stats** (C): `The rules`, `Your scoring`, `Versions`. They fill the space below, one at a time.
2. **The name of the system is the title** (A), with the version and its date under it. No big number.

**B. The rules**
3. **One large typeset formula** (B), over the whole width, with a brace that names Yield. The four parts stand under it as plates.
4. **A switch `In words` / `With a story`** (B). With a story the same formula shows its numbers and each plate its value. The story's name is the button that changes it.
5. **A part is explained as a picture** (C): one bar made of its items, each as wide as it is worth.
6. **It opens under the plates** (B). The formula stays large and still.
10. **The Worth it rule is one quiet sentence** (A) under the parts.

**C. Your scoring**
7. **A bar from the lowest to the highest value, with a mark at the average** (A), on the scale of the Story page.
8. **The seven score rows from Stats again, a little smaller** (C), with a link to Stats.
9. **Two figures, the rest behind `More figures`** (C).
11. **Stories without a score are grouped by their reason, as chips** (B). A missing reason can be added there.

**D. Versions**
12. **The Current version as a large plate, the others small** (B).
13. **Adding a Draft is a page of its own, where the formula grows while you type** (C).
14. **Before another version becomes Current: a small table, now and after** (B).
15. **Texts are edited in place, one part at a time** (B).

**E. The opening**
16. **The parts come first, then rise into the formula** (B).

## The quick round (all yes)
1. The page always opens on `The rules`, `In words`, with no part open.
2. Pressing an open part again, the X or Escape closes it. Pressing another part swaps it.
3. `With a story` starts with the story rated last. After that it remembers the choice on this device.
4. The story list has a search on top, then all rated stories, best first, each with its score chip.
5. A story at 10.00 shows its real sum too: `= 10.43, kept at` and the chip.
6. `Your scoring` runs in this order: the two figures, the four bars, `More figures`, the scores by group, the stories without a score.
7. Pressing `lowest` or `highest` beside a bar opens that story.
8. Pressing a score group opens Stats with that group already open.
9. When every story has a score, that part of the page isn't there at all.
10. `Add reason` opens a small text field in place, with `Save reason`.
11. After `Add Draft` you land on the new Draft's own page.
12. A taken code says `You already have a v4.` right under the field.
13. Leaving with unsaved changes asks first: `Keep editing` or `Discard changes`.
14. After `Make v4 Current` the plates change places, and a snackbar says `v4 is Current` with `Undo`.
15. `Delete Draft` asks in a small window, `Delete v4 and its 3 ratings?`, and it can't be undone.

## Claude's choices (Bobi saw the list and said everything is good)
1. **On the laptop and the tablet the items' names stand right under their pieces of the bar.** The list under the bar is only on the phone.
2. **An opened part has a last line with what was given**: `You gave 0.28 to 5.00, 3.21 on average.` With a story chosen, that story's value comes first.
3. **`Rename` is in a version's three dots.**
4. **Once stories are rated with a version, a part's texts, items and range can change, its name can't.**
5. **After v4 becomes Current, the unrated stories are one group, `Not rated with v4 yet`**: six at first, then `Show all 23`.

## The page on the laptop (above 1000 px; designed at 1280 × 800)
Content column max 1264 px with 40 px side padding. `Explore` is the current item in the top bar.

1. **Scene band**, 350 px, fading into ground from 42% of its height; aria-hidden.
2. **The tabs of Explore**, as in `section-pages-picks.md`; `Rubric` is the current one.
3. **The title**, on the shade: `Sidecontent Rating Index` (h1, Alegreya 500, 46). The name without its code at the end; a name that doesn't end in the code is shown whole. Under it `v3, Current since 28 Nov 2026` (18, 500, text-2).
4. **The three buttons**, 28 px under it, three equal columns, 16 px apart: raised, 1 px line, 12 px corners, padding 12 / 16. Name (17, 500) at the left, at the right (15, muted) `4 parts`, `26 rated`, `v3 Current`; under them a 42 px drawing without words: a small fraction; the four range bars; the versions' codes as outlined pills (Current 2 px text outline, Draft dashed). The chosen one has a 2 px cyan outline. No number at the right on the phone.
5. **The stage**, 28 px under them.
6. 110 px of space at the end. No round Log button.

### The rules
- **The row on top**, 46 px: the switch `In words` / `With a story` at the left. With a story: at the right a button with the story's name (max 420 px, ellipsis) and a chevron.
- **The formula**, 26 px under it, centred: Alegreya 500, 54 (with numbers 46), lining figures. `Score =`, the fraction `5 × Top + 2 × Mid + Low` over `4` (a 2 px line), `+ Craft`. Under the fraction a brace in edge colour and `Yield` (22, text-2). With a story `5 × 2.70 + 2 × 2.40 + 1.20`, `Yield 4.875`, `+ 0.20`; a negative Craft as `− 1.50`.
- **The result**, only with a story, 16 px under it, centred: `= 5.075` (26), `, shown as`, the score chip (24, 500), `Worth it: Yes`. When nothing was rounded: `=` and the chip. Capped: `= 10.43, kept at` and the chip.
- **The plates**, 26 px under it, four columns, 12 px apart: raised, 1 px line, 12 px corners, at least 72 px: the name (Alegreya 500, 24), its range (15, muted), a chevron. With a story also the value (19, 500) and `Top`, `Mid` or `Low` under it (15, muted); Craft has only the value. Open: a 2 px cyan outline, the chevron up.
- **The opened part**, 16 px under the plates, full width: raised, 16 px corners, a small tip pointing at its plate. Head: the name (h3, 26), its range (15, muted), `Edit part` (pen icon), the X. Then **the bar**, 44 px: one piece per item, 3 px apart, 6 px corners, as wide as it is worth, its worth inside (15, 500), its name under it (16). Craft: the pieces below zero at the left, a 2 px line in edge colour, the ones above zero at the right. Then the note (text-2), a 1 px line, and `You gave …` (muted).
- **Two sentences** (text-2), 16 px under it: `Top, Mid and Low are Character, World and Reach, sorted from high to low. The score is kept between 0 and 10.` and `Worth it is No only when Craft is −2 or lower and Yield is under 3. Otherwise it is Yes.`

### The bars of the four parts
| Part | Pieces | Note |
| --- | --- | --- |
| Character | Focus 0.50, Interiority 0.75, New (canon) 1.00, Pressure 1.25, Origin 1.50 | `Substance adds −0.25 to +0.25, by page share.` |
| World | Detail 0.50, Explained 0.75, New (canon) 1.00, History 1.25, Rules 1.50 | the same |
| Reach | Anchored 0.50, Linked 0.75, Bridges 1.00, Reframes 1.25, Required 1.50 | `All but Anchored need canon.` and the same |
| Craft | Fanservice premise −1.0, Out of character −1.0, Tropes, up to −1.0, Amplified +0.5, Elevated +0.5 | `Elevated needs Amplified. Translation quality never counts.` |

The five weights add up to 5 and Craft's pieces to −3 and +1, so the bar is the whole range. **A part without items** (v2's three) shows only its text.

### Choosing a story
A popover under the button, 440 px: the search field `Search your rated stories`, then the list (at most 330 px, scrolls): name and score chip, 48 px each, best first, ties by the uncapped value. Nothing found: `No rated story has “xyz” in its name.` Choosing closes it.

### Editing a part (15B)
`Edit part` turns the opened part into fields: head `Edit Character`; the bar, which redraws while typing; `From` and `To` (110 px each); `Items, and what each is worth`: rows of name, worth (84 px) and a bin, in two columns, then `Add item`; `Note`; at the end `Cancel` at the left and `Save changes` (primary) at the right.
- **A range that is too small**, under the fields, danger ink with the alert icon: `You've already given 5.00, so this can't be lower.` / `You've already given 0.28, so this can't be higher.` Not a number: `Type a number, for example 5.`
- **Changed elsewhere**, a danger outline over the buttons: `Character was changed on another device.` `Your changes aren't saved yet.` with `Show the new text` and `Save mine instead`.
- **Saved**: back to the bar, snackbar `Character saved`.
- **Leaving with changes** (another part, another button, the switch, Escape): `You have unsaved changes` / `If you leave now, they're gone.` / `Discard changes` (danger), `Keep editing` (primary).

### Your scoring
- **Two figures**: value (Alegreya 500, 34), label (15, muted): `26` `rated with v3`, `5.85` `average score`.
- **The axis** `−3`, `0`, `+5` (14, muted; the zero in text), then **a row per part**, at least 68 px, 1 px line above: the name (h3, 17, 500) with its range (14, muted) in 120 px; the bar on the scale from −3 to +5 as on the Story page; at the right in 250 px `0.28` `lowest`, `3.21` `average`, `5.00` `highest`. Lowest and highest are buttons and open that story (more than one: the one rated last).
- **The bar**: range track 8 px, the field tint with a 1 px line; the fill 12 px from the lowest to the highest value, `#7CC8FF` above zero, `#B9A0F0` below; the average a 3 × 26 px mark in text colour with a 2 px ground edge; the zero line 2 px, edge.
- **`More figures`**, a fold line of 56 px. Open: two panels as on Stats: `3` `at 10.00` (to Rankings, from the top) and `25` `worth it, 1 not`. Rankings has no filter for Worth it: with one story that isn't, the panel opens that story; with more, the panel lists them under it. With none: `worth it, all of them`, and it leads to Rankings.
- **`Scores by group`** (h2, 18, 500): the seven rows of Stats, best on top, rows 44 px, bars 18 px. A row opens Stats with that group open (`/stats?chart=scores&group=6-7.99`). An empty group shows `0` and can't be pressed. Then the link `Open the scores on Stats`.
- **`4 stories without a score`** (h2): a row per reason, 1 px line above: the reason (h3, 500) and `3 stories` (muted) in 260 px, the stories as outlined chips (44 px, fully rounded) that open their page. More than eight: six, then `Show all 23`. `No reason noted` comes last and has a dashed chip `Add reason`: a field `Why has it no score?` with `Cancel` and `Save reason`, snackbar `Reason saved`. The reason is the story's note while it has no score, the same one as on its edit page.

### Versions
- **The head**: `Versions` (h2, 18, 500) and `Add Draft` (secondary, plus icon) at the right.
- **Two columns**, 1.6 to 1, 16 px apart. Left the Current version: raised, 16 px corners, its code (Alegreya 500, 60), the tag, the three dots; its name (h3, 17, 500), `26 ratings, since 28 Nov 2026` (16, muted), a 1 px line, `Score = Yield + Craft` (Alegreya, 22, text-2). Right the others, small (code 30): Drafts first, then Archived, the newest first.
- **The tags**: `Current` (2 px text outline), `Draft` (dashed), `Archived` (1 px edge). Always the word.
- **Pressing a plate** opens that version's page; the Current one opens `The rules`.
- **The three dots**: `Rename`; `Make Current` (not on the Current one); `Delete Draft` (danger, Drafts only).
- **Renaming**: a window `Rename v4`, the field `Name`, `Cancel`, `Save name`, snackbar `Name saved`.
- **Making another version Current**: a window, 620 px, `Make v4 Current?`; a table with `Now, v3` (muted) and `After, v4`: `Stories with a score` 26 → 3, `Stories without a score` 1 → 24, `Average score` 5.85 → 6.27, `At 10.00` 3 → 0; `Rankings, Stats and every list will use v4. No rating is lost, and you can make v3 Current again at any time.`; `Keep v3`, `Make v4 Current` (primary). Then the plates change places, the title says `v4, Current since 17 Dec 2026`, and the snackbar `v4 is Current` has `Undo` (`v3 is Current again`).
- **Deleting a Draft**: `Delete v4 and its 3 ratings?`, without ratings `Delete v5?`; `This can't be undone. Your other versions stay as they are.`; `Keep v4`, `Delete Draft` (danger). Snackbar `v4 deleted`, no Undo.

### Adding a Draft (`/rubric/new`)
A page without the tabs: the way back `Rubric`, the title `Add Draft` (h1). Two columns, the form and a 420 px panel.
- **The form**: `Code` (110 px) and `Name`; `Formula` with two radio plates: `Like v3` / `Starts with Character, World, Reach and Craft`, and `The sum of the parts` / `Any parts you like, each with a name and a range`; the parts as rows `Part`, `From`, `To`. Like v3: four rows, the names locked (dashed), the ranges free. The sum: two empty rows, `Add part`, a bin per row (not on the last one). `The code and the formula can't change later.` `Cancel`, `Add Draft` (primary).
- **The panel** `This is your formula`: the fraction and `It starts with v3's four parts and their texts. You can change those on the Draft.`, or `Score = Mood + Pace + Ending` and `From −1 to 10, kept between 0 and 10.`
- **Errors**: `You already have a v4.`, `Give it a short code, for example v5.`, `Give it a name.`, `Each part needs a name, and its To must be higher than its From.`
- **After it**: the new Draft's page, snackbar `v5 added`.

## The page on a tablet (700 to 1000 px; designed at 820)
As the laptop, 28 px side padding. The title 42, the formula 38 (with numbers 33). The plates have no chevron. The part rows 96 px and 210 px at the sides. Add Draft in one column, the formula panel first.

## The page on the phone (700 px and below; designed at 412 × 860)
20 px side padding, body 16. Installed app: no top bar, the bottom bar with the raised `Log`.

1. **The tabs** 40 px from the top, `Maths` for How it's calculated. **The title** 31, the line 16.
2. **The buttons** `Rules`, `Scoring`, `Versions` (15), 8 px apart, drawings 32 px.
3. **The switch**, and with a story its button under it over the full width. The list is a sheet, `Choose a story`.
4. **The formula in three lines** (27, with numbers 25): `Score =` at the left, the fraction with its brace, `+ Craft` at the right.
5. **The plates** in two columns. **An opened part unfolds under its own row**, so Character and World open above Reach and Craft. The range stands under the name. Under the bar the items as a list in two columns, read down.
6. **Editing** in one column.
7. **The part rows**: name and the three values in one line, the bar under them. No axis.
8. **Groups without a score** and **the plates of the versions** in one column.
9. **Windows are sheets** at the bottom, the primary button on top.
10. Opening something scrolls just far enough to show it above the bottom bar.

At **320 px**: the title 26, the formula 24 (with numbers 20), the items in one column, `Edit part` without its icon, the buttons' pills smaller. Nothing scrolls sideways.

## States (the preview switch)
| State | What shows |
| --- | --- |
| Normal | The rules, in words |
| Character open, Craft open | the bar, one with pieces on both sides of zero |
| With a story | The Lamplighter's Errand, 5.075, shown as 5.08 |
| A story at 10.00 | 10.43, kept at 10.00 |
| Choosing a story | popover, on the phone the sheet |
| Editing a part, Range too small, Changed elsewhere, Unsaved changes | as above |
| Your scoring, More figures open | as above |
| Four without a score, Adding a reason, Every story rated | two groups; the field; the part isn't there |
| Versions, Three dots open, Renaming | as above |
| Add Draft, like v3 / the sum, A taken code | as above |
| Make v4 Current, v4 is Current, v4, your scoring | the window; swapped plates with Undo; 3 rated, 24 without a score |
| Delete Draft | the window |
| No ratings yet | The rules without the switch, an opened part says `You haven't rated anything with it yet.` Your scoring: `No ratings yet` / `Rate a side story and your scoring shows up here.` / `Open Side content` (secondary) |
| Offline | `You're offline. This is the copy saved on this device. You can make changes when you're back.`, `As of 17 Dec 2026, 21:40`. Everything opens; `Edit part`, `Add reason`, `Add Draft` and the three dots' actions are at 50% with the reason |
| Loading | skeletons for the title, the buttons, the switch, the formula and the plates; hidden h1 `Rubric` and `Loading…` |
| Couldn't load | `Couldn't load your rubric`, `Check your connection and try again.`, `Try again`, `Error ID: E-7K2MQD`; role alert |

## The address
`/rubric`; `?show=scoring`, `?show=versions`; `&story=<id>`, `&part=character`, `&edit=yes`; `&more=open`. `/rubric/new`. Changing the button adds a step, and so do `/rubric/new` and editing; the rest replaces it. A window isn't in the address; Back closes it first. Tab titles `Rubric · Re:Zero DB`, `Add Draft · Re:Zero DB`.

## Colours
Tokens only. Measured in the prototype on four scenes, worst case.

| Value | Used for | Dark | Light |
| --- | --- | --- | --- |
| `#7CC8FF` (spirit 5) at 25% over raised, 1.5 px outline of the same | the pieces above zero; text on them | 6.43 | 11.10 |
| `#B9A0F0` (spirit 4) at 25% over raised, 1.5 px outline | the pieces below zero; text on them | 7.06 | 10.64 |
| `#7CC8FF`, `#B9A0F0` solid | the range bars, on ground | 8.18, 6.61 | 1.52, 1.88, so each has a 1 px `bandOutline`; the pieces too |
| the seven bands, `bandOutline` in Light | score chips and the seven rows only | – | – |
| danger ink on raised | errors | 4.76 | 5.45 |
| muted on raised | small labels | 4.99 | 4.90 |

The pieces are see-through with a thin outline on purpose: filled bright shapes are scores only.

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Opening, first time in a visit | the title rises 12 px (450 ms), the buttons after it (50 ms apart); from 350 ms the plates (70 ms apart); from 950 ms `Top`, `Mid`, `Low` and `Craft` fly from their plates into the formula (700 ms, 120 ms apart), Top from Reach, Mid from Character, Low from World, as in the story rated last; from 1,650 ms the signs, the line, the 4, the brace and `Yield`; at 1,900 ms the switch and the sentences. About 2.3 s | everything fades in, 300 ms | none |
| Later in the visit, or with something open | fades in and rises, as elsewhere | fade | none |
| Changing the button | the stage fades (260 ms); bars grow, rows grow from the left (45 ms apart), plates rise | fade | at once |
| Words to numbers and back | the numbers rise 10 px (360 ms, 40 ms apart) | fade | at once |
| A part, More figures | rises 12 px, 320 ms | fade | none |
| Windows and lists | laptop: grows from 94%, 260 ms; phone: the sheet rises, 420 ms | fade | none |
| v4 becomes Current | the plates come back from 92%, 90 ms apart, then the snackbar | fade | none |

Only transform and opacity animate. Nothing waits for the opening: every control works at once. The device's reduce-motion setting means Off.

## Access
- **One h1**, read as `Rubric: Sidecontent Rating Index`. h2: The rules (hidden), Your scoring (hidden), Scores by group, 4 stories without a score, Versions. h3: the opened part, the parts, the reasons, the versions.
- **The three buttons are tabs** (`tablist`): left and right change them.
- **The formula is a drawing** (aria-hidden) with one hidden sentence: `Score equals 5 times Top plus 2 times Mid plus Low, divided by 4, plus Craft. The fraction is called Yield.`, with a story its numbers.
- **The plates** are buttons with aria-expanded. Escape closes the part and focus returns to its plate. The bar is aria-hidden; the list of items is there for screen readers on every device.
- **Lowest and highest**: `Lowest 0.28, open The Clerk's Splendid Year`. **Rows**: `6–7.99: 6 stories. Open on Stats`.
- **Windows** hold the focus, Escape closes, focus returns to the three dots. The menu's arrows move. Errors belong to their field (aria-describedby) and are announced; so are the snackbars.
- **Never colour alone**: below zero has its minus sign and its side; versions have their word; errors an icon and words.
- Focus ember, 2 px, 3 px out.
- **Checked in the prototype**: 29 states at 1280, 820, 412 and 320 px, dark and light: no sideways scroll, targets at least 44 px, no errors while pressing through every path.

## What the server sends ready-made (no maths in the page)
- **The page**: title, version line, the three buttons' words, the four range bars as places.
- **The rules**: the formula by its key (v3, v2, sum) with its words and its hidden sentence; the two sentences; per part its id, name, range in words, items (name, worth in words, share of the bar, side), note, the words of `You gave …`, whether its name and range may change and how far.
- **Per rated story** (all of them, so the switch works offline): id, name by the title rules, Top, Mid, Low, Yield and uncapped as exact words, score, band, result sentence, Worth it, and per part value, `Top`/`Mid`/`Low` and its line.
- **Your scoring**: the two figures; per part lowest, average, highest as words, places on the −3 to +5 scale and the stories behind lowest and highest; the two panels with links; the seven groups with share, count and link; the groups without a score.
- **Versions**: code, name, status, ratings, since, formula line, what may be done with it. **Before Make Current**: the four rows, now and after.
- **It accepts**: a part's texts, items, note and range (with the version it was read at); a name; a reason; a new Draft; Make Current; Delete Draft. Every rule in `03`, "Version rules", is checked on the server; the page only shows the words that come back.
- **New in the data**: a part's explanation is one text today. The bar needs **items** (name, worth, order) and a **note** per part. The migration fills them for v3 and v4 from the table above; v2 keeps its texts. The stored numbers of ratings don't change.
- **The live formula while adding a Draft and the bar while editing** are drawn from what is typed. The range sentence (`From −1 to 10`) is the one sum that must follow the typing: ask the server for it, or leave the old one until it answers.
- Only the Current version counts anywhere. Nothing of the story library counts.

## Where the prototype differs
- **The server is imitated**: scores, averages, places and sentences are worked out in the page. The app does none of this in the page.
- **v2 can't become Current** in the preview. In the app every version can.
- **Links lead nowhere**; a snackbar says where they would lead. The page of a new Draft is a stand-in. The browser's Back isn't wired; the address line above the page shows what it would be.
- **`Worth it, 1 not`** opens the story; the list for more than one isn't drawn.
- **Later in a visit** the prototype always plays the full opening. The last story isn't remembered between states.
- In the prototype's top bar `Reading` and `Explore` have no arrows; `section-pages-picks.md` wins.
- **Fonts are embedded** as base64. If the spoiler guard trips on random letters in them, delete the four `@font-face` lines.

## Not settled here
- **The rules when a version with another formula is Current** (v2, or a sum): the formula in one line, the same plates; drawn with `rubric-version-picks.md`.
- **More than about six versions**, a sum with more than eight parts, the phone in a browser tab, High contrast, Black and white, 200% zoom, the 12 painted scenes: not drawn or measured.

## Files in `rubric-prototype/`
- `rubric-prototype.html`: the prototype as one HTML file, for reference only.
- `rubric-normal-laptop.png`, `rubric-normal-phone.png`: the rules, summer evening.
- `rubric-story-and-part-open-laptop.png`: a story in the formula, Reach open.
