# Concept 3 Home: Bobi's picks (13 Dec 2026)

Settled in the Claude desktop app after trying phase 16's concept 3, and built as phase 16.1. They replace the deck of phase 16 (the brief, `concept-3-brief.md`, still describes the scenes and the idea).

## Fonts (SIL OFL, bundle the files)
- Alegreya: greeting 400; "Day 165" 500; headings and titles 500.
- Alegreya Sans: everything else, 400 for text and 500 for labels.
- Sizes, laptop / phone: greeting 32/24, Day number 144/96 (line-height 0.95),
  scene line 22/17, date 17/15, titles 34/26, section headings 24/20, body 17/16, labels 14/13.

## Colours
- Deck, unchanged: ground #13241F, moss #2E4A3D (dividers), track #24392F,
  text #E4F3EA, secondary #C3DDD1, muted #8FB3A3.
  Ember #F0C86A now only outlines the current volume's spine.
- Spirit palette (the bar, from start to end, and the week, Mon to Sun):
  sapphire #4F7CFF, soft icy blue #BFDDF7, periwinkle #9AA8FF, mystical lavender #B9A0F0,
  luminous sky blue #7CC8FF, bright aqua blue #4FE0E8, electric cyan #2EF2FF.
  Fine-tune them for contrast; keep them cool and spirit-like.

## Hero (the scene fills the first screen; the deck's top peeks in)
- Lines: "Good evening, Bobi"; big "Day 165"; the scene line "A winter evening on your journey"
  (season + morning/afternoon/evening from the scene in use); the date "Saturday, 12 Dec 2026".
- "Day 165" links to the Journey page, with a visible focus ring (2 px #CDEEDD, 3 px offset).
- A soft shade behind the text block only, so the text passes contrast on bright scenes.
  Measure the hero text on all 12 scenes.
- Laptop: text block top left, max width about 640 px. Phone: top, 20 px padding.
- "Queue finishes" is no longer on Home.

## Now reading
- "Now reading" label, the title, "Side story, after Volume 4".
- Progress: a 14 px bar, fully rounded, on track #24392F.
  - Its fill is a gradient through the 7 spirit colours along the full track, so later colours only show as you get further.
  - The start of the gradient is muted; it brightens along the bar.
  - Liveliness grows with p = pages read ÷ total pages, CSS only from those two numbers:
    - the fill's saturation and brightness rise with p;
    - a glow at the fill's tip has opacity p;
    - sparkles at the tip appear only near the end (opacity clamp(0, (p − 0.9) × 10, 1)).
  - Total 0: an empty bar.
- Under the bar: "40 of 180 pages" and "Chapter 3 of 6, 12 pages to its end". Side by side on the laptop, two lines on the phone.
- Log reading: a spirit pill, 48 px tall, gradient sapphire → cyan, dark text (#08142A, at least 4.5:1).
  It glows softly on hover and press. Laptop: right of the title. Phone: full width under the bar.

## This week (one spirit per weekday)
- Seven orbs (40 px laptop, 32 px phone), Mon to Sun, each in its fixed palette colour.
- A day with pages: a lit orb with a soft halo, gently bobbing, and its count under it.
- A past day without pages: a thin muted outline and "–". A day to come: a dotted outline. Today: an extra halo ring.
- Day names under each (Alegreya Sans 500, 13 px). Never colour alone: the count and name are always shown.

## Shelf and Up next
- Shelf: the last 5 finished volumes plus the current one (ember outline).
  - Each spine has its own invented colour and ornament, and its number.
  - Unreached volumes leave no trace.
  - Spines are 34 × 120 px (28 × 100 phone), with a hit area of at least 44 px.
  - Tapping a spine opens that volume's page; the spine grows into its header (View Transition).
- Up next, beside the shelf:
  - the next item's cover (72 × 104 laptop, 60 × 86 phone) through the API's cover rule, with the placeholder when hidden;
  - the "Up next" label, the title (Alegreya 500, 22), what it is, its length.

## Layout
- Laptop (content max 1264 px):
  - row 1: Now reading (2fr) | This week (1fr);
  - row 2: Shelf (2fr) | Up next (1fr);
  - no cards, a thin moss divider between the rows.
- Phone (412 px), in this order: Now reading, Log reading, This week, Shelf, Up next.

## Motion
- The scene's own ambient motion is unchanged.
- One entrance on opening, then calm: the day number fades and rises (about 600 ms), the bar reveals left to right,
  then the week's spirits light up Monday to Sunday (about 80 ms apart).
- The ongoing motion is the spirits' bob (4–6 s, staggered) and the bar's tip sparkles near the end.
- Only transform and opacity animate. Reveal the bar by sliding a track-coloured cover with transform.
- Reduce motion turns everything off and shows the end state.

## Contrast and access
- Deck text: #E4F3EA, #C3DDD1 and #8FB3A3 all pass 4.5:1 on #13241F.
- Bar fill, orbs and outlines are at least 3:1 against the ground.
- Touch targets at least 44 px. Every scene is aria-hidden; the week is read out as words
  (for example "Monday, 18 pages").

## Bobi's answers at the start of phase 16.1 (13 Dec 2026)
These change the picks above where they differ.
1. **Motion:** Motion module stays in concept 3, and every page gets more motion to feel lively (this replaces "one entrance, then calm"). Chosen from three options: **C, scene-led**: the scene's own particles (petals in spring, fireflies in summer, leaves in autumn, snow in winter) drift down into the deck on every page, together with sections that come in as they scroll into view.
2. **Winter night:** the scene line is "A winter night on your journey" and the greeting "Up late, Bobi?".
3. **The scene-caption chip is removed**; the scene line replaces it.
4. **The shelf shows only the invented spines.** Nothing stands in for a side story: its cover, and so its spine, is not decided; that is for a later phase.
5. **Spirit colours exactly as picked.** Measure them; where something is under 3:1 add a thin pale outline instead of changing a colour. Whether the colours or the cover system need edits is for later.
6. **"Day 165" opens a stand-in "Your journey" page** at `/concept/3/journey`, with a way back (the real Journey page comes with the journey phases).

---

# Round 2 (13 Dec 2026): Bobi's second list of changes, verbatim

# Concept 3 Home: round 2 changes (13 Dec 2026)

## Hero
- Remove the scene line ("A … evening on your journey").
- The day number is Bodoni Moda (SIL OFL), weight 500: "165" alone, 144 px laptop / 96 px phone.
  Beside it, two lines in Alegreya Sans 500 (20/16 px): "days into" / "your journey".
- The date is bigger: Alegreya Sans 500, 22 px laptop / 18 px phone, secondary colour.
- The greeting is unchanged (Alegreya 400). "165" still links to the Journey page.

## Deck palettes: one per scene (ground / raised / border)
| Scene | Ground | Raised | Border |
| --- | --- | --- | --- |
| spring-morning | #2A1E2B | #36283A | #5E4A63 |
| spring-day | #0F2C2A | #153A37 | #2F6A63 |
| spring-evening | #2B2340 | #362C50 | #5D4F86 |
| summer-morning | #1C2A36 | #243645 | #46627A |
| summer-day | #0F2F22 | #153D2C | #2E6E4F |
| summer-evening | #1C1B3A | #25244A | #4A477E |
| autumn-morning | #2B2018 | #382A20 | #6A4C34 |
| autumn-day | #142A38 | #1A3546 | #355F78 |
| autumn-evening | #2A1528 | #361C33 | #63385C |
| winter-morning | #1D2433 | #262F42 | #4C5B78 |
| winter-day | #17262F | #1F313D | #3F5E70 |
| winter-night | #0B1228 | #121B36 | #2E3F6E |
- Set them as CSS variables chosen by the current scene. The scene's bottom fade goes into that scene's ground.
- Text is neutral and shared by all 12: text #EEF2F7, secondary #C9D3DE, muted #97A6B5.
  Check 4.5:1 on every ground.
- The spirit palette (bar) and the spirits stay the same in all 12 scenes.
- Scene particles (leaves, petals, snow) stay inside the scene and never cross onto the deck.

## Labels
- Keep the current section labels.

## Progress bar
- 16 px tall, fully rounded, max width 560 px on the laptop (full width on the phone).
- A faint 1 px outline round the track in the scene's border colour (about 60% opacity).
- Everything else as in round 1 (the seven-colour fill, liveliness growing with progress, sparkles near the end).

## Log reading
- Electric cyan #2EF2FF fill with dark text #06202A, 48 px tall pill, a soft cyan glow on hover and press.

## This week
- All seven spirits in electric cyan #2EF2FF; smaller (28 px laptop / 24 px phone) with a stronger glow.
  Soft core, no glossy 3D look.
- A day to come is a dotted ring; a missed day is a thin ring with "–"; today has the halo.
- The week sits in a wider panel (raised colour) with a barely visible border (the border colour at about 40%).

## Shelf
- A real wooden-plank shelf, smaller: upright spines of slightly different heights (about 24–30 × 84–100 px laptop),
  standing on a plank with a bookend at the end.
- The plank's top edge is the scene's border colour and its front is the raised colour.
- Each spine keeps its invented colour, ornament and number; the current one has the ember outline;
  nothing for unreached volumes. Hit areas stay at least 44 px.

## Up next
- Only a slight border around it (1 px, the border colour), no fill and no other decoration.
  Cover, title, what it is, length.

## How round 2 was built (Claude Code, 13 Dec 2026)
- The round replaces the picks above where they differ: the deck's colours are no longer one green set, the week is cyan,
  the Log reading pill is cyan, the shelf is a plank, the scene line is gone and the particles stay in the scene.
- The border colours are only about 2:1 on their grounds, so they are used for decoration only (the bar's and Up next's outlines,
  the plank's edge, the week panel); the outlines of buttons and links use a lighter mix of the border colour and the text.

## Round 2 follow-up (13 Dec 2026), after trying the preview: Bobi's two edits (dictated)
1. **Now reading:** instead of the title and the rest on their own, it should be a section like Up next: "Now reading", a place for the cover of the volume being read, and along a little to the side the details.
2. **The shelf** should just be coloured brown, to feel like a wooden shelf.
Everything else is good.
