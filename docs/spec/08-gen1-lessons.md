# 8. What gen 1 learned

Lessons from 29 phases, sorted by whether they still matter after the stack changes.

## How the work went well
- **Engine first, pages later.** Phases 3 (scoring) and 5 (journey) proved the maths against the sheet's numbers before any page existed. Every page after that was built on numbers already known to be right. Do the same: rules engine plus golden tests as gen 2's first real phase.
- **Pure rules, tested without I/O.** The rules library had no database, UI or Google code, so 1,000+ tests ran in seconds with no MySQL. The sheet push builder was pure too, tested against a fake sheet.
- **One phase per session, one commit, a check list.** Each phase ended with things Bobi could open and check. A "Changed during phase N" note in the roadmap recorded every choice made mid-phase.
- **Decisions written down at once.** Every choice Bobi made during a session went into CLAUDE.md the same day, so a new session never lost it.
- **Store decisions, calculate the rest.** Nothing derived was stored, so no number ever went stale.
- **The log is the truth.** When the sheet and the log disagreed (2,032 logged vs 2,047 on the Dashboard), the log won and the difference was explained, not forced to match.
- **Imported data arrives as drafts** to confirm one by one, so nothing unchecked looks final.
- **Backups and a real restore drill before risky work** (phase 21 came before the platform upgrade and the visual overhaul).

## Data and maths traps
- **Rounding:** default rounding in most languages is half to even, and floats can't hold 5.075. See `03`, "Numbers".
- **The sheet's float errors:** two Shift values differ (±0.275). Decide once that exact maths wins and list the rows in the tests.
- **Pages:** a volume's text can start on page 13; progress and pages read count from the first text page, or totals don't match the log.
- **Days:** "today" must be the user's local date (Sofia). A server in another time zone gives the wrong journey day around midnight.
- **Current streak** must not drop to 0 just because today isn't logged yet.
- **Unique position columns** (queue order): renumbering in one pass collides with the unique index. Gen 1 moved everything above the current maximum first, then wrote 1…n.
- **Deletes must be visible to the sync:** bulk deletes that bypass change tracking didn't trigger the sheet push; gen 1 loaded and deleted rows instead.
- **MySQL refuses a CHECK on a column with a cascading foreign key**; gen 1 used Restrict and deleted the chapter map in code. Other databases differ; check before designing constraints.
- **Case-insensitive names:** MySQL on Windows reports table names in lower case; name matching (characters, locations, books) ignores case everywhere.

## Spoiler traps
- **Names from the sheet were not all safe:** Bobi's sheet notes named people from stories not read yet. Only side-story-only names (no first volume) load as met.
- **"First seen: Vol. 12"** on a name met early in a side story is itself a spoiler. Only finished volumes are named.
- **Aliases** can reveal identities: only keep spellings Bobi typed, and match aliases only against listed names.
- **Covers and chapter titles** are spoilers until the book is reached. Gen 1 checked pages with every cover picture hidden, by alt text and size.
- **Research files** (entries, books, chapter maps, covers) hold later-volume names: gitignored, never printed in chat, commits or tests (tests use made-up names).
- **Gen 2 specific:** a JSON API leaks whatever it returns. Filter server-side.

## Look and front-end lessons (they carry over to React)
- **Contrast must never depend on the photo:** solid panels and rows, dark backing or halo for anything that stands straight on the photo. Worst-case numbers were measured against a white photo pixel.
- **Dim grey (#77818C) is only 4.25:1 on a panel:** use muted (#A5AEB8) for text on panels. Faint rows at 78% opacity is the lowest that keeps muted text at 4.5:1.
- **The photo is `position: fixed` behind the page;** no ancestor may get a `transform`, or fixed breaks. The darkening is a CSS scroll timeline (`animation-timeline: scroll(root block)`, written after the `animation` shorthand, which resets it). Firefox has no scroll timelines: the photo just doesn't darken there.
- **Sticky table headers** stop sticking if the table's container scrolls; inside a sideways-scrolling box the sticky offset must be 0, not the menu height.
- **Phone tap targets** (44 px) for small links and chips were done with a transparent `::after` layer; a chip's × needs its own layer above the chip's.
- **Reduced motion:** a dialog library relied on its opening animation for positioning; with reduced motion the close button jumped. Test with reduced motion on.
- **Drag and drop is unreliable on phones:** always offer up/down buttons too.
- **Autocomplete inputs** misbehaved (lost the first letter, turned letters into chips); a plain text box with Enter / + and buttons for names used before worked better.
- **CSS safety:** after editing a big stylesheet, check that `{` and `}` counts match (one stray brace once hid a whole section).
- **Google Sheets in bg_BG:** formulas use `;`, month names come out in Bulgarian, so dates in the mirror are `d.m.yy` with an English text copy.

## Tooling lessons
- Bobi debugs on port 5080; checks and screenshots ran on another port (5090) so they never blocked him, and the app was stopped afterwards.
- Headless Chrome works for screenshots (`--force-prefers-reduced-motion` for a settled page); headless Edge often saved nothing. Headless Chrome can't go below 500 px; exact phone widths need DevTools device emulation.
- A live (client-rendered) page needs a DevTools-protocol script that waits before capturing; a plain `--screenshot` catches only loading placeholders. This matters even more for a React app.
- On Windows with `autocrlf`, docs check out as CRLF: normalise before editing with scripts.
- Pomelo (the MySQL EF provider) had no .NET 10 build; gen 1 switched to its maintained continuation. Check each library's support for the runtime version before starting.
