# Where the side stories and their list come from (for phases 38.1 and 38.2)

Researched in the planning chat on 26 Dec 2026. Counts only: **the pages named here show later stories' titles, so Bobi shouldn't open them, and Claude never prints anything from them.** Scripts read them and write to `data/sealed/library/`.

## The full list: witchcult.cc
- `https://www.witchcult.cc/side-stories` lists **366 side stories** (an older copy of the page said 367). It says that it is rebuilt from Re:Zero DB's side story index and the wiki, so it is the closest thing to the list Bobi lost.
- Each entry has a title, often the Japanese title, a release date, a placement and characters. The placement reads like "read after Arc 2 (LN vol. 5)". Every entry seen has one; some give only the arc.
- 257 of the 366 can be read there (the older copy said 202). For about 109 the site has no text.
- About 48 entries load at first, the rest behind "Show more".
- `GEN2-DECISIONS.md` ("Each entry is its own work") expected about 363 entries, so the size fits.

**Suggested: this is the list for phase 38.2.** Before using it, check the site's terms (`/terms`, not read yet) and whether the list can be read politely by a script (one slow run, kept in `data/sealed/library/`, never repeated without need).

## The texts
| Source | What is known |
| --- | --- |
| **Bobi's omnibus** (EPUB, about 300 MB) | the main source. Goes to about Volume 47. It holds the main web novel and side content. It is **not** the Scribd PDF. Probably Eminent Translations' compilation, but not confirmed |
| **witchcult.cc side content collection** (EPUB, 25 MB) | side content only, no main story; about 970 sections, translated by Eminent Translations, grouped by arc, volume and collection. Good for cross-checking and for filling gaps. Much smaller than the omnibus, so perhaps few or no pictures. Dozens of entries are marked as machine or AI translations |
| **Bobi's side story folder** | the stories he has now |
| **Scribd "Side Content Compilation"** (PDF, 5,886 pages) | where the old PDFs were cut from; their blue titles linked back to its contents. Older than the omnibus. A cross-check only |
| **Scribd checklist** (PDF, 16 pages) | a list of side stories by volume, someone's own order. A cross-check only |

Eminent Translations' own page is not a good list: it links short stories under each volume, with no count and no order of its own.

## What this means for the phases
- **38.1:** first find out how the omnibus is built (its own contents, how many levels). On witchcult.cc, Eminent's volumes keep their side stories in a part called "Bonus Short Stories" at the end of each volume, next to parts for pictures and notes. If the omnibus is built the same way, that part separates side stories from the main story. Report counts only.
- **38.1:** count the pictures in the omnibus. Eminent's page says that its compilation has none and that the single volumes do. At 300 MB, Bobi's file may well have them.
- **38.2:** match every piece to the 366. Expect the same story under different names, one story in several parts, and bonus parts inside a story. The Japanese title, the release date and the collection help when the English titles differ.
- **38.2:** each listed story ends in one of these groups, reported as counts: found once; found in several places; only in the smaller collection; no text anywhere. A piece that matches nothing in the list is "unclear".
- **A machine or AI translation is marked as such**, and a human one wins when both exist.

## Placement and hiding (D18 L2)
- "LN vol. N" becomes "after Volume N".
- Only an arc given: after the last volume of that arc, so it stays hidden longer, never shorter.
- **For the stories already in the app, Bobi's own placement always wins.**

## Not checked
- The site's terms, and how often the list changes.
- Whether the list in `data/` from gen 1 (the research files) covers more than the stories in the app. A script can compare the counts.
- Bobi's omnibus itself: nobody has opened it for this.
