# 10. Golden checks

Numbers any rebuild must reproduce. The first set comes from the Google Sheet as it was before cutover (frozen in `golden/*.tsv`); gen 1 passes all of them. Write gen 2's rules-engine tests against these files **before** building pages, as gen 1 did in phases 3 and 5.

## The golden files (`golden/`)

| File | Rows | Columns | Use |
| --- | --- | --- | --- |
| `sidecontent-v3.tsv` | 102 | Name, Character, World, Reach, Craft, SheetScore, SheetV2Score, SheetShift, SheetWorthIt | Every v3 score (2 decimals), Worth it and Shift must match the sheet |
| `v2-archive.tsv` | 102 | Name, Psychology, Lore, Delivery, SheetScore | Every v2 score (1 decimal) |
| `daily-log.tsv` | 128 | Date (dd.MM.yyyy), OverallDay, Item, Type, PagesFrom, PagesTo | The session log up to day 141 (18 Nov 2026) |
| `journey-timeline.tsv` | 12 | Arc, Block, ReadOwnArc, ReadOverall, NotReadOwnArc, NotReadOverall, Active, Inactive, From, To | The sheet's timeline blocks, compared on **day 150** (the "days so far" the sheet had typed) |

Item names in `daily-log.tsv` are volumes ("Volume 2") or side-story names; types are Mainline, Side content, Re-read, Other.

## Scoring
- **The Awkward Duo:** 2.5 / 1.1 / 2.6 / 0.3 → Yield 4.775 → 5.075 → shows **5.08** (the float test: a binary float holds 5.075 as 5.07499… and shows 5.07; add a half-to-even test too: 0.125 must show 0.13, not 0.12).
- **Bonds of Ice:** score **10.00**, uncapped **10.59**.
- Six entries tied at 10.00; uncapped they range from 10.05 to 10.59, and Rankings orders them by uncapped.
- **Shift with exact decimals beats the sheet** on two rows: "Lone Wolf of the Slums, Felt's Noisy Days" 5.775 − 5.5 = 0.275 → **+0.28** (sheet 0.27); "The Oni Sisters of the Hidden Village: Before and After Pleiades" 5.825 − 6.1 = −0.275 → **−0.28** (sheet −0.27). Every other Shift equals the sheet's.
- **v2 clamp:** a total of −1.5 shows **0.0**.
- Rows without a v2 score have no Shift.
- Worth it: 102 Yes, 0 No.

## Journey (from `daily-log.tsv`)
- Journey day: 1 Jul 2026 = 1; 9 Jul 2026 = 9; 28 Nov 2026 = 151; 30 Nov = 153; 5 Dec = 158.
- **Daily stats on day 153 (30 Nov 2026):** 153 days counted, **110 reading days**, 43 rest days, current streak 0 (last session day 141), **longest streak 21**, **2,032 pages** logged, **18.5** pages per reading day, **best day 65 pages on 10 Aug 2026**, last-7-days pace 0.0.
- **Arcs on day 150:** Arc 1 days 1–6, Arc 2 days 7–51, Arc 3 days 52–150 (lengths 6, 45, 99).
- Arc 3's not-read days on day 150: "64, 67, 74, 79–80, 82, 86, 91, 95–96, 109, 116, 119–121, 125, 130–131, 135–136, 142–150".
- Every timeline block equals `journey-timeline.tsv`.
- **Text pages read of each finished volume:** Vol 1 213, Vol 2 **272** (284 pages, text from p. 13), Vol 3 **270** (283, text from p. 14), Vol 4 231, Vol 5 222, Vol 6 229. Mainline from the log: 1,437 (the sheet's Dashboard said 1,462 because it summed page counts).
- **The Successor of Blue:** Read Day 129, Days Taken 6, 54 pages, 9.0 pages / day.
- Volume 2's pages / day = 272 ÷ 12 (not 284 ÷ 12).

## App data (gen 1 database, 5–6 Dec 2026)
Use these after moving the data into gen 2; they will drift as Bobi keeps reading in gen 1, so re-take them from gen 1 on migration day.
- Side content: All **106**; Arc 1 **9**, Arc 2 **60**, Arc 3 **37**.
- Rubric: 106 entries, **102** rated, **4** unscored, **6** held at 10.00.
- Characters index: Subaru in 45 entries.
- Queue: 46 history items, Volume 1 to EX Volume 1.
- Volume 6's "side stories read after it": 8 stories, the same as queue items 39–46 in the same order.
- Reading position Volume 6; covers shown for Volumes 1–7, placeholders from Volume 8; 19 stories show a book's cover.
- Chapter maps: 30 volume maps, 8 story maps (EX Volume 1's switched on), 5 parked, 294 parts.
- Backup of 5 Dec 2026: 22 tables (+ the migrations table), 2,378 rows.
- Overall pace 12.9 pages a day over all days (5 Dec), against 18.5 per reading day.

## A migration check list for gen 2
1. Row counts per table equal the gen-1 backup's `backup.json`.
2. Every golden test above passes against the migrated data (scores, Shift, timeline, stats).
3. The Home page shows the same day number, current item, chapter line and shelf as gen 1 on the same day.
4. No name from after Volume 6 appears in any list, suggestion, search or API response (spot-check the API's JSON, not only the screen).
