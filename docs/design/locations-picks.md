# Locations: Bobi's picks (28 Dec 2026)

Settled in the Claude app from the brief "Characters, Locations, Camps and the two section pages" (28 Dec 2026, phase 55), right after Characters. Five questions were drawn in the chat, three options each, on the laptop and the phone; after that one quick round and one prototype with the same switches as Characters (4 devices, 23 states, 4 scenes, dark and light, motion). It is in Bobi's Claude account and is private: https://claude.ai/artifact/JfB6eFfKopxG4NqUvY2nK7. All sample data is made up. No volume above 6 appears.

**This file says only what differs from `characters-picks.md`.** Everything else (the top, the tools, search, sorting, the panel and its switch, the sheets, the three dots, the windows, the merge, hiding, the slim bar, offline, loading, errors, motion, access, what is remembered) is the same and uses the same components, with `place` for `character`. Where this file and the prototype differ, **this file wins**.

Phase 56 builds it.

## Bobi's answers
1. **One wide plate, then all the same** (B). The place with the most stories gets the whole width; all others are medium plates.
2. **Two pages that know each other** (C): two entries under Explore, each one press from the other. *The quiet links he picked here were replaced the same day by the tabs of the section (`section-pages-picks.md`, quick round 5).*
3. **A pin before the name** (B), on every plate, large or small.
4. **An opened place says where a story belongs** (C): `After Volume 6` under its name.
5. **The wide plate also shows the best story still to read there** (B).

Not asked, because Characters answers it: first seen (only in the panel, and as a way to sort), and everything named above.

## The quick round (all yes)
1. `19 places` `seen so far`; in the panel `First seen in Volume 1`.
2. (The quiet link under the number: gone, see answer 2.)
3. The wide plate is the place with the most stories, and it needs at least 2. The same number: the one seen first.
4. Sorted another way, the wide plate stays on top; the others become one group, `Everywhere else`.
5. With the panel open on the laptop: three medium plates in a row, and the wide plate puts its parts under each other.
6. Places in no side story are small plates at the end, under `In no side story`.
7. While searching, every place is a small plate.
8. The same opening, about 1.5 seconds.

## Claude's choices (Bobi saw the list and said ok)
1. **Sorted by first seen**, each medium plate adds its volume: `6 stories, Volume 1` (`1 story, Side stories`).
2. **Sorted by name, "The" is skipped**: `The Archive` stands under A.
3. **`nothing left`** instead of `all read` when some of the stories were bypassed or dropped. Also on Characters.
4. **On the tablet three plates in a row**, because the names are long.

## The page on the laptop
As Characters, with these parts of its own:

1. **The top**: `19` with `places` / `seen so far` (one: `place`), under the tabs of Explore.
2. **The pin**: Lucide `map-pin`, in `#BFDDF7` (spirit 2; Light: action), 0.78 of the name's size, 0.3 em before it; on small plates 16 px. Also before the name in the panel. Not in the windows. aria-hidden.
3. **The wide plate**: one row, padding 16 / 26, three parts of about 1 : 1.1 : 1.1, 40 px apart:
   - the name (Alegreya 500, 38) and `41 stories`,
   - the ribbon, `20 still to read`, `average` with its chip,
   - after a 1 px line: `Best still to read` (14, muted), then the score chip and the story's name (500, wraps). The best by score, then uncapped, of the upcoming and the ones being read; without a score last. Nothing left to read: this part isn't there.
   - The whole plate is one button; the story in it isn't a link of its own.
   - **With the panel open**: the three parts under each other, the last one over a 1 px line.
4. **All other places with a story**: medium plates as on Characters (name 25), four in a row, three with the panel open, 14 px apart. The ribbon and its line sit at the foot, so names on two lines don't push them out of line.
5. **`In no side story`** `2 places`: small plates (6 in a row, 4 with the panel open), without a number.
6. **Sorted another way**: the wide plate, then `Everywhere else` with `A to Z`, `in the order you saw them` or `best average first`, still as medium plates; places without a score last. Then `In no side story`, in the same order.

### The opened place
The panel of Characters, without anything about roles: no `Main in …`, no star, no dot. Under a story's name (14, 6 px below): a bookmark icon and **`After Volume 6`**, then `Reading now` or, in `All`, the status. A story without a placement shows only the rest.

## The page on a tablet
The wide plate has two parts in a row, and the best story under them over a line. Three medium plates in a row.

## The page on the phone
The wide plate has its three parts under each other (name 34 to 36); the medium plates stand in two columns (name 20). At 320 px the chip on a medium plate goes under the words.

## Words that differ
`Search places`, `First seen` (sort), `No places match`, `2 places` `for "old"`, `Add place`, `Add a place`, `First seen in`, `Merge with another place`, `Merge Harbor Town with another place`, `Which place is it really?`, `No place is hidden. You can hide one from the three dots in its panel.`, `Couldn't load your places` (`Error ID: E-8C3VKN`), h1 while loading `Locations`, tab title `Locations · Re:Zero DB`. The navigation and the address say Locations (`/locations`), the page itself says places.

## States that differ
| State | What shows |
| --- | --- |
| Normal, 19 places | the real size: one place in 41 stories, sixteen in 1 to 9, two in none |
| 41 stories, all shown | Harbour Town, `All` |
| In no side story | The Salt Flats |
| Found by another name | `old` finds The Archive (`also the Old Archive`) and The Old Lighthouse |
| Renaming, A merge offered, Changed elsewhere | Harbor Town, typed by mistake, into Harbour Town |
| Added / Hidden, with Undo | The Reed Bank / Tidewater Mill |
| 8 places | the brief's sample |
| Day 1, two places | no wide plate |

## Motion
As Characters, only faster: each next volume starts 150 ms after the one before, about 1.5 s in all.

## What the server sends that Characters doesn't
- Per place, instead of the roles: per story its placement in words.
- For the wide plate: the best story still to read (name by the title rules, score chip).
- For `Name`: the order without "The".
- "First seen" follows the same rule as "first met": a volume only when it is finished. The old ladder of volumes is gone.

## Where the prototype differs
As Characters. In `8 places` the numbers are the brief's, the lists aren't. The tabs lead nowhere.

## Not settled here
As Characters.

## Files in `locations-prototype/`
- `locations-prototype.html`: the prototype as one HTML file, for reference only.
- `locations-normal-laptop.png`, `locations-normal-phone.png`: 19 places, summer evening.
- `locations-open-laptop.png`: Harbour Town open beside the plates.
