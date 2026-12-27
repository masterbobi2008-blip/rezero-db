# Where the side stories and their list come from (for phases 38.1 and 38.2)

Researched in the planning chat on 26 Dec 2026. Counts only: **the pages named here show later stories' titles, so Bobi shouldn't open them, and Claude never prints anything from them.** Scripts read them and write to `data/sealed/library/`.

## The full list: witchcult.cc
- `https://www.witchcult.cc/side-stories` lists **366 side stories** (an older copy of the page said 367). It says that it is rebuilt from Re:Zero DB's side story index and the wiki, so it is the closest thing to the list Bobi lost.
- Each entry has a title, often the Japanese title, a release date, a placement and characters. The placement reads like "read after Arc 2 (LN vol. 5)". Some give only the arc, and 15 give no placement at all.
- 257 of the 366 can be read there (the older copy said 202). For about 109 the site has no text.
- About 48 entries load at first, the rest behind "Show more".
- `GEN2-DECISIONS.md` ("Each entry is its own work") expected about 363 entries, so the size fits.

**Suggested: this is the list for phase 38.2.** Before using it, check the site's terms (`/terms`, not read yet) and whether the list can be read politely by a script (one slow run, kept in `data/sealed/library/`, never repeated without need).

## The texts
| Source | What is known |
| --- | --- |
| **Bobi's omnibus** (EPUB, about 300 MB) | the main source, opened and compared on 26 Dec 2026: see "What is in the omnibus" below. Eminent Translations' compilation, last updated 14 Nov 2026. It is **not** the Scribd PDF |
| **witchcult.cc side content collection** (EPUB, 25 MB) | side content only, no main story; about 970 sections, translated by Eminent Translations, grouped by arc, volume and collection. Good for cross-checking and for filling gaps. Much smaller than the omnibus, so perhaps few or no pictures. Dozens of entries are marked as machine or AI translations |
| **Bobi's side story folder** | the stories he has now |
| **Scribd "Side Content Compilation"** (PDF, 5,886 pages) | where the old PDFs were cut from; their blue titles linked back to its contents. Older than the omnibus. A cross-check only |
| **Scribd checklist** (PDF, 16 pages) | a list of side stories by volume, someone's own order. A cross-check only |

Eminent Translations' own page is not a good list: it links short stories under each volume, with no count and no order of its own.

## What is in the omnibus
Read in the planning chat, titles matched to the list by hand. Counts only.

- EPUB 3, 2,516 documents in reading order, 1,474 contents entries, each with its own file. 606 picture files, 180 of them in the side content (some are used twice there).
- Main web novel: Arcs 1 to 10, Volumes 1 to 47, about 4.33 million words. Side content: about 2.8 million words.
- **The split is clean.** Side stories of a volume sit under "Bonus Short Stories" after its chapters. The rest sit in groups of their own, outside the arcs. A few entries outside those groups are side stories too, such as one "Extra Chapter" among the Volume 9 chapters.
- 514 side entries at the lowest level, but only about 320 different works: long works are split into chapters, and the compendiums mostly repeat the bonus stories.
- **58 entries are labelled "Translation Pending" and hold no text.** Most have the same story with text elsewhere in the file, so never call a story missing from the label alone.
- About 70 works have only a machine or AI translation, marked in the title ("Edited Machine Translation", "LQ AI Translation", "LQ MTL Translation", "AI Translation").
- **The main text of EX 1 to 5 is not inside**, only their bonus stories. EX 6 is there in its magazine version.

| Read after | In the list | Text in the omnibus | Missing | Not sure |
| --- | --- | --- | --- | --- |
| Arc 1 | 6 | 6 | 0 | 0 |
| Arc 2 | 57 | 57 | 0 | 0 |
| Arc 3 | 69 | 54 | 15 | 0 |
| Arc 4 | 79 | 79 | 0 | 0 |
| Arc 5 | 30 | 27 | 3 | 0 |
| Arc 6 | 19 | 16 | 0 | 3 |
| Arc 7 | 51 | 47 | 4 | 0 |
| Arc 8 | 31 | 31 | 0 | 0 |
| Arc 9 | 9 | 9 | 0 | 0 |
| No placement | 15 | 10 | 2 | 3 |
| **Total** | **366** | **336** | **24** | **6** |

The list counts parts and episodes separately, so one text can cover several rows. 21 of the 24 missing rows look like magazine versions of what is in EX 1 to 5 (not confirmed against the books). Of Bobi's 102 rated stories, 99 are inside; the other three are EX 1, 2 and 3.

## What this means for the phases
- **38.1:** cut the omnibus by the rules in "How to cut it" below. Tried in the planning chat on 27 Dec 2026: every entry finds a pile and nothing stays unclear.
- **38.2** (done in the planning chat, see "The list and its matches"): match every piece to the 366. Expect the same story under different names, one story in several parts, and bonus parts inside a story. The Japanese title, the release date and the collection help when the English titles differ.
- **38.2:** each listed story ends in one of these groups, reported as counts: found once; found in several places; only in the smaller collection; no text anywhere. A piece that matches nothing in the list is "unclear".
- **A machine or AI translation is marked as such**, and a human one wins when both exist.

## How to cut it (phase 38.1)
The contents list (`toc.xhtml`) is good enough to cut by: 1,474 entries on up to four levels, in reading order, each opening a document of its own. An entry owns every document from its own up to the next entry's, so picture pages and "continued" documents stay with the story before them.

Only these words from the contents list are needed. The first rule that fits wins:

1. **Parts of the book:** the top entries Cover, Foreword, Credits, Table of Contents and Notes.
2. **Headings:** an entry with others under it. It holds a title and nothing else.
3. **Side story:** everything outside the arcs; everything in an arc that isn't in a "Volume N"; everything under a volume's "Bonus Short Stories"; and in a volume, an entry starting with "Extra Chapter" or "Fragment".
4. **Main web novel:** in a volume, an entry starting with Chapter, Prologue, Interlude, Intermission, Epilogue, Appendix or Curtains Close.
5. **Unclear:** anything else.

**One work, one piece.** These hold one work cut into chapters, so their entries become one piece with parts: every heading directly under "IF Stories (Web Novel)", "Blu-ray Specials" and "Movie Specials"; the one heading whose title ends in II; and the Ex 6 heading that ends in "(Comic Alive)". Every other side entry is a piece of its own.

**No text:** an entry marked "Translation Pending". **Machine translation:** "Edited Machine Translation", "LQ AI Translation", "LQ MTL Translation" or "AI Translation" in the entry's title or in its work's title.

**Notes:** a story links to its translator's notes in the book's Notes document (`notes.xhtml#note-N`). They go with the piece, because 38.3 and 39.2 need them. So does the Credits document, which names the translators per story.

| What to expect | Entries | Documents | Words | Pictures used |
| --- | --- | --- | --- | --- |
| Main web novel | 785 | 1,493 | about 4.32 million | 425 |
| Side stories | 516 | 850 | about 2.81 million | 223 |
| Headings | 168 | 168 | | 0 |
| Parts of the book | 5 | 5 | | 1 |
| Unclear | 0 | 0 | | 0 |
| **Total** | **1,474** | **2,516** | | |

The 516 side entries make **428 pieces: 370 with text and 58 without**, 16 of them with more than one part. They hold 68 links to notes. Their pictures take about 65 MB. Many of the 370 are the same story twice (the compendiums), which 38.2 sorts out.

## The list and its matches (phase 38.2)
Made in the planning chat, not by a script: `data/sealed/library/list.json`, format 4. `library match` checks it against the pieces and prints counts.
- **`rows`** are the lines of the full list; **`stories`** are the stories of the library, each with its pieces in reading order, its arc, whether it is short or has chapters, and one unlock arc per chapter. A row's arc can differ from its story's; the story's is the one to use.
- **A chapter** is one piece when a story has several, and one part when it has a single piece with parts.
- **Counts on 27 Dec 2026:** 379 rows (339 matched, 24 missing, 3 unsure, 13 extra) and 271 stories from 301 pieces: 245 short, 26 with 150 chapters together, 5 that unlock in steps. 99 of them are already in the app.
- **It will grow.** A newer list adds stories and chapters; a story keeps its number, and nothing already there changes.

## Books that aren't in the omnibus
`data/sealed/library/extra/` holds them, already cut in the planning chat, in the same layout as `omnibus/`: `index.json` (`made_by` is `planning-chat`), `pieces/`, `book/style-01.css`, and `source/` with the original files. Each piece says its own source, its checksum and its credit.
- **Its numbers go on after the omnibus's 428,** so the first is 429. The two indexes are read as one set of pieces, and no number may be in both.
- **`split` never touches it,** and a missing `extra/` is fine while the list needs none of it.

## Placement and hiding (D18 L2)
*Changed 27 Dec 2026 (Bobi): was "LN vol. N becomes after Volume N". That number says where a story was published, not when it may be shown, so it is never used for this.*
- **For the stories already in the app, what Bobi set there or in his sheet always wins** for the story itself. Its library chapters still follow their own unlock arcs.
- **A library story of Arc 1, 2 or 3 is always visible.**
- **A library story of a later arc is visible once he has finished the last volume of that arc** (from the arcs and volumes in the database). While that arc's last volume isn't known, it stays hidden. The last volume of an arc is known once the database has a volume of a later arc.
- **The same rule goes for each chapter,** by its own unlock arc. Chapters still locked leave no trace: no count, no gap, no "more to come".
- **No arc means hidden.**

## Not checked
- The site's terms, and how often the list changes.
- Whether the list in `data/` from gen 1 (the research files) covers more than the stories in the app. A script can compare the counts.
- The six "not sure" rows, and whether the 21 EX rows really match the books.
