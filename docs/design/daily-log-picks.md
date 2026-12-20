# Daily Log: Bobi's picks (19–20 Dec 2026)

Settled in the Claude desktop app from the brief "Daily Log: design brief" (Claude Code, 19 Dec 2026). All 20 questions were drawn in the chat with their three options, on the laptop and the phone. After that came one full design canvas with a State switch (10 states), a Scene switch (4 scenes) and a Motion switch. The canvas is in Bobi's Claude account and is private: https://claude.ai/artifact/QqsZXkrnEEM7YY2ijhyrhZ. Its two prototype sources and four screenshots are in `daily-log-prototype/` next to this file. All sample data is made up, and nothing comes from a volume above 6.

## How it was settled
- **Questions first, group by group (A to E), then one direction.** Bobi accepted the full design in round 1 with no changes, on both devices.
- **Claude Code builds this one pick** in the app: laptop and phone, every state below, with the made-up data. Then it wires the page to real data and the server.
- Where this file and the prototype differ, **this file wins**. The prototype draws some things in short form, and those are named below.

## Bobi's answers
**A. The top of the page**
1. **Scene: the short band from Log reading** (option 1).
2. **Open deck**: everything sits straight on the deck under section headings (option 2). Raised surfaces appear only for session rows, popovers, sheets and the Trash.
3. **No big number** (option 1): `Daily Log` with `118 reading days out of 172` under it. Bodoni Moda is not used on this page.
4. **A `Log reading` button in the header, on both the laptop and the phone** (option 1).

**B. The strip of four**
5. **Laptop: four equal tiles in one row** (option 1).
6. **Phone: a stacked list** (option 3).
7. **Streak: spirit lights for the last 14 days, lit on reading days** (option 2).

**C. The calendar heatmap**
8. **Laptop: one small month calendar per month, side by side** (option 2).
9. **Phone: the months stacked as small calendars, two per row, newest first** (option 2).
10. **Cells: spirit lights**, round and brighter with more pages (option 2).
11. **Tapping a day: a popover with that day's sessions** on the laptop and a bottom sheet on the phone, with `Show this day in the diary` (option 2).

**D. The diary**
12. **Day header: a timeline rail down the left**, with one light per day sized by pages (option 2).
13. **Session row: two lines**, adding the chapters line and a mini ribbon for the stretch read (option 2).
14. **Edit and delete: tap the row to open it**, with `Edit session` and `Delete session` inside. That's a popover on the laptop and a sheet on the phone (option 3).
15. **Rest days: a quiet `2 rest days` line** between days (option 2). **Older days: folded month sections** (option 3). The current month is open, and an earlier month opens on tap.

**E. Delete, the outbox, offline, the other states**
16. **Delete at once with `Session deleted` and Undo on the snackbar (10 s), plus a 30-day Trash with Restore** (option 1). The Trash sits behind **a `Recently deleted (2)` link at the end of the diary** (a).
17. **Waiting and couldn't-send sessions: their own `On this device` group at the top of the diary, not in the numbers yet** (option 1).
18. **Offline "As of …": under the title** (option 1). Edit and Delete stay visible but are unavailable, with a line saying why.
19. **Day 1: the strip and an empty calendar, already drawn, waiting to fill** (option 2).
20. **Motion at Full: the calendar's cells appear in a soft wave** (option 1).

## Claude's choices, accepted by trying the prototype
- **Today's mark is a dotted ring, not ember**, because ember is the focus ring. Today gets a 1.5 px dotted ring in text colour while it's unlogged and a faint outer ring always. Once it has pages, the cell fills like any other day and keeps the outer ring.
- **Two Log buttons on the phone**: the header button and the raised Log in the bottom bar both stay.
- **Today counts as a rest day until it has a session**, as the sample numbers do (118 + 54 = 172). On day 1 the strip reads `1 rest day`.
- **"Couldn't load the Daily Log" hides the header's Log reading button.**
- **Day 1 hides the header button** too. The empty state's own `Log reading` takes its place.
- **The Undo snackbar stays 10 s**, longer than the app's usual 6 s, because the action can be undone.
- **The diary column is 820 px wide on the laptop**, so rows stay readable. The calendar uses the full content column.
- **The kind of a session is a small outline pill** (`Volume`, `Side story`, `Something else`). It sits beside the title on the laptop and starts the second line on the phone.

## The page on the laptop (above 700 px)
Content column: max 1264 px, 32 px side margins, everything left-aligned. The State, Scene and Motion bar at the very top of the prototype is for previewing only. It is not part of the page.

Top to bottom:
1. **Sticky top bar**, 56 px, exactly as on Log reading. `Reading` is the current section.
2. **Scene band**, as on Log reading: the current scene, 300 px tall from the top of the window (under the bar), fading into ground over its lower half. It is aria-hidden and its particles stay inside it. The particles keep clear of the title and the header button.
3. **Header block** (64 px top padding; 40 with the offline banner above it). On the left: `Daily Log` (h1, Alegreya 500, 34, line 1.1) and `118 reading days out of 172` (Alegreya Sans 500, 20, secondary, 8 px below). Behind the text sits the same soft shade as Log reading (radial, #060512 at 42% fading to 0). On the right, aligned to the bottom of the text: **`Log reading`** (primary button, 48 tall, 20 px side padding, 17 px text, a plus icon). 44 px of space follows.
4. **The strip**: a grid of four equal columns, with a 1 px divider in line at 70% between tiles. The first tile has no left padding; the others have 24 px each side.
   - Each tile: label (14, 500, muted), then the value in Alegreya 500 at 40 (line 1.1) with its unit word after it (16, 500, secondary), then two lines (15, secondary, line 1.4, 8 px below).
   - **Today**: `Day 172` · `19 Dec 2026` · `Last 7 days: 10.7 pages a day`
   - **Streaks**: `4` `days now` · the 14 lights · `Longest: 21 days` · `Today counts once you log`
   - **Days**: `118` `reading` · `54 rest days` · `of 172 days counted`
   - **Pages**: `2,214` `in total` · `18.8 per reading day` · `Best day: 65 · 10 Aug 2026`
   - **The 14 lights**: 11 px circles, 6 px apart, 10 px under the value, oldest at the left and today at the right. A lit day is a radial #F4FEFF → #2EF2FF with a 6 px cyan glow at 75%. A rest day is a 1 px ring in edge. Today, while unlogged, is a 1.5 px dotted cyan ring with a 1 px cyan outer ring at 35%, 2 px out. The row is one `role="img"` labelled `Last 14 days: 10 reading days, today not logged yet`.
   - Between 700 and about 960 px the four tiles become two rows of two. This is not drawn in the prototype, so check it in the build.
5. **56 px of space**, then **Calendar**:
   - The header row: `Calendar` (h2, Alegreya 500, 24) and, at the right, `View as table` (quiet button, 44 tall, 15 px, 500, secondary, a table icon; aria-pressed). With the table on, it reads `View as calendar` with a grid icon. 14 px below.
   - **Months side by side**, oldest at the left (July … December), in a wrapping row with 25 px gaps.
   - Each month: its name (16, 500, secondary, 8 px below), the weekday initials `M T W T F S S` (13, muted, 6 px below), then a 7-column grid of 22 px cells with 4 px gaps. Weeks start on Monday, and blank cells lead up to the 1st.
   - Each cell is a button (see Access), drawn as a light (see "The cells"). On hover the light scales to 1.18.
   - **Legend**, 16 px below (15, muted): `Less`, the five cells at 18 px, `More`, then 16 px of space and the today key with `Today`.
   - **Day popover** (laptop): 380 px wide, raised, a 1 px line at 70%, 16 px corners, padding 16 / 20 / 8, shadow 0 18 40 #050512 at 55%. It opens 10 px under the month row that holds the day, left-aligned with that month and pushed left so it stays inside the column. Its contents, top to bottom:
     - the date `17 Dec` (Alegreya 500, 22) and `Thursday · day 170 · 22 pages` (14, muted), with Close (X, 44) at the top right;
     - one block per session, each with a 1 px line above it: title (16, 500) and `p. 95–106 · 12` at the right (15, secondary, with the page count in 500 text colour); under it `Volume · Chapter 2–3 · finishes Chapter 2` (14, muted);
     - `Show this day in the diary` (44 tall, 15, 500, cyan).
     - A rest day shows `No sessions on this day.` (15, secondary) and no link. Today, unlogged, shows `Nothing logged yet today.`
     - Escape, Close, a click outside or tapping the same day closes it.
6. **56 px of space**, then **Sessions** (max 820 px wide): `Sessions` (h2, 24), 14 px below.
   - **On this device** group (only when there is one; see below).
   - **The diary** (see below).
   - **Folded months** (see below).
   - **`Recently deleted (2)`** (quiet button, a bin icon, 16, 500, secondary, 16 px above; aria-expanded), and the Trash panel when it's open.
7. **120 px of space** at the end.

## The page on the phone (700 px and below; designed at 412 × 915)
Side padding 20 px and 30 px between sections. Sizes: title 26, section headings 20, day dates 22, body 16, session pages 15, meta lines 14, labels 13.

Top to bottom:
1. **Installed app**: no top bar. The scene band (150 px) runs behind the camera cut-out, and the header starts 56 px down. **Browser tab**: as on Log reading, a 56 px bar with `Re:Zero DB` and a menu button (44 × 44), a 180 px band, and the header 26 px under the bar. The prototype draws only the installed app.
2. **Header**: `Daily Log` (26) with `118 reading days out of 172` (16, 500, secondary, 6 px below) on the left. **`Log reading`** (primary, 44 tall, 16 px side padding, 16 px text) at the right, aligned to the top. The subtitle may wrap to two lines.
3. **Offline banner** (when offline), 18 px under the header.
4. 24 px of space, then **the strip as a stacked list**: four rows, 12 px top and bottom padding, a 1 px line at 70% between them.
   - Left column (142 px): label (13, muted), then the value (Alegreya 500, 26) with its unit (14, secondary). In the Streaks row, the 14 lights (7 px, 3 px apart) sit 8 px under the value.
   - Right column: the tile's two lines (14, secondary, line 1.4).
5. **Calendar**: `Calendar` (h2, 20) and `View as table` (14 px). The months are stacked **two per row, newest first** (December, November / October, September / August, July). Cells are 20 px with 4 px gaps, 24 px between the two months and 20 px between rows. Month names are 15 px, initials 12 px. The legend is 14 px with 16 px cells.
6. **A tapped day opens a bottom sheet**: 22 px top corners, a 40 × 4 grab handle, the date (h2, 22) with its meta line and Close (X, 44). Then the same session blocks and `Show this day in the diary` as the laptop popover. The scrim behind it is a button, `Close the day`, and in the build swiping down closes it too.
7. **Sessions** (h2, 20), full width, with the same parts as the laptop at phone sizes (see the diary below).
8. **Bottom bar** (installed app), 92 px including the gesture area: `Home`, `Reading` (current, cyan icon), the raised round **Log** (58 px, 26 px above the bar), `Side content`, `Explore`. Labels are 12 px, 500. The page keeps 130 px of bottom padding so nothing hides behind it.
9. **Snackbar**: centred low, 20 px from each side, 106 px from the bottom (above the bottom bar).

## The cells (heatmap)
Round, five shades. Shade 0 is the only one that isn't filled. Its outline is what tells it apart from shade 1, not colour alone.

| Shade | Pages | Look |
| --- | --- | --- |
| 0 | rest day | a 1 px inside ring in edge at 70%, no fill |
| 1 | 1–9 | fill #1D5566 |
| 2 | 10–19 | fill #1D8C9E |
| 3 | 20–34 | fill #22C3D3, a glow at 25% of the cell size in cyan at 35% |
| 4 | 35+ | radial #F4FEFF (centre) → #2EF2FF from 55%, a glow at 55% of the cell size in cyan at 60% |

- **Today**: as above (a dotted ring while unlogged, plus the faint outer ring).
- **The selected day** (its popover or sheet is open): a 2 px ring in text colour, 2 px out.
- **Day 1, the days still to come** (the rest of July): a 1 px dotted ring in edge at 45%, not a button. Its label is `2 Jul 2026: still to come`.
- The same shades are used for **the day light on the diary rail**: shade 1 is 10 px, shade 2 is 12, shade 3 is 14 (glow 4 px) and shade 4 is 16 (glow 9 px). A diary day always has pages, so it never shows shade 0.

## The diary
**The rail**: a 2 px line in line colour, in a column 36 px wide on the laptop (the line 17 px in) and 28 px wide on the phone (13 px in). It starts at the first day's light and runs through the rest lines.

**A day**:
- **Header** (h3): the date `18 Dec` (Alegreya 500; 26 laptop, 22 phone) with `Friday · day 171 · 14 pages` beside it (15 / 14, muted), 8 px above the rows. The day's light sits on the rail beside the date.
- **Rows**, 6 px apart; 22 px (laptop) or 18 px (phone) between days.

**A session row** (a button, aria-expanded):
- Raised, 12 px corners, padding 12 / 10 / 12 / 18 (phone: 14 on the left). A chevron at the right (20, muted).
- **Line 1**: the title (17 / 16, 500; wraps on the phone), the kind pill on the laptop, and at the right `p. 107–120 · 14` (16 / 15, secondary, with the page count in 500 text colour).
- **Line 2**, 4 px below, wrapping, with 12 px gaps:
  - on the phone, the kind pill first;
  - the chapters line `Chapter 2–3 · finishes Chapter 2` (15 / 14, muted), when the item has a chapter map;
  - `Re-read` (a repeat icon, 13, 500, secondary);
  - `Estimated` (a ruler icon, 13, 500, secondary);
  - the note with a note icon (14, secondary).
  - On the laptop the line is left out when it would be empty.
- **Kind pill**: 1 px edge border, fully rounded, 13 px (phone 12), 500, secondary, padding 1 / 9 (phone 0 / 8).
- **The mini ribbon**, 9 px under the lines: 4 px tall, fully rounded. The track is ground with a 1 px inside line at 70%. The item's earlier progress runs from 0 to the session's start, as a gradient #4F7CFF → #9AA8FF at 55%. This session's stretch is solid #2EF2FF from its start to its end, at 45% for a re-read. **Unknown last page**: no geometry, just the track as a line in line colour fading to nothing at the right. The ribbon is aria-hidden.
- **Hover**: the list row's hover fill. **Pressed**: scale 0.97. **Open** (its popover or sheet is showing): a 2 px ring in text colour.

**Opening a row** shows the session:
- **Laptop**: a popover 400 px wide, anchored to the row's right edge, 8 px below. It is raised, with a 1 px line at 70%, 16 px corners, padding 18 / 20 / 20 and a shadow like the day popover.
- **Phone**: a bottom sheet, as above, with the scrim button `Close the session`.
- **Contents**:
  - the title (Alegreya 500, 22) and `Volume · 17 Dec 2026 · day 170` (14, muted), with Close (X, 44);
  - `p. 95–106 · 12 pages` (17);
  - the chapters line (15, muted);
  - the note, when there is one, in a box (#040410 at 22% over raised, 10 px corners, padding 10 / 12, a note icon, 15, secondary);
  - side by side, each filling half, 48 tall: **`Edit session`** (secondary, a pencil icon), which opens `/log/{id}/edit`, and **`Delete session`** (destructive: 1.5 px danger edge, danger text, a bin icon).
- Escape or Close closes it and focus goes back to the row.

**Rest days**: between two diary days, one line: `2 rest days · 13–14 Dec` or `1 rest day · 8 Dec` (15 / 14, 500, muted). It has a hollow 8 px dot (1 px edge ring) on the rail, and the rail runs through it.

**Folded months**:
- Under the current month's days there is a 1 px line at 70%, then one row per earlier month, newest first.
- Each month row is a full-width button, at least 56 px tall, with a 1 px line at 70% under it and aria-expanded. It shows the month name `November 2026` (Alegreya 500; 21 laptop, 19 phone), `21 reading days · 386 pages` (15 / 14, muted) and a chevron at the right (down when folded, up when open).
- An opened month lists its days under its row, in the same diary form with its own rail, **20 reading days at a time**. If more are left, `Show the other N days` (secondary, 44 tall, at the rail's indent) follows. The prototype fills in only five of November's days, so its button says 16.
- The current month follows the same 20-at-a-time rule.

**On this device** (the outbox, at the top of the diary, before the first day):
- `On this device` (h3; 21 laptop, 19 phone) and `Not in your numbers yet.` (15 / 14, muted), then the sessions in the order they were saved. A 1 px line at 70% and the day gap follow the group.
- **Waiting**: a row with a 1 px dashed edge border, 12 px corners, no fill. It shows the title and `p. 121–128 · 8`, then `19 Dec` (muted) and a clock icon with `Waiting to send` (14, 500, secondary).
- **Couldn't send**: a 1.5 px danger edge border with danger at 6% over ground inside. It shows the title and range, then `18 Dec` and an alert icon with `Couldn't send` in danger. Under that comes the server's reason (14, secondary): `Pages to can't be past the last page (156).` Then `Fix it` (secondary, 44) and `Discard` (quiet, danger text).
- `Fix it` and `Discard` do exactly what they do on the `/waiting` page (phase 26), including Discard's confirmation there.

**The Trash** (`Recently deleted (N)`, after the folded months):
- The link toggles a panel just under it: raised, a 1 px line at 70%, 16 px corners, padding 18 / 20 / 10.
- Inside: `Recently deleted` (h3; 21 / 19), then `Deleted sessions stay here for 30 days, then they're gone for good.` (15 / 14, muted).
- One row per session, each with a 1 px line above it: the title (17 / 16, 500), `p. 1–5 · deleted 18 Dec` (14, muted) and `Restore` (secondary, 44) at the right.
- Restore brings the session back and shows the snackbar `Session restored`.
- When the Trash is empty, the link is hidden.

## Words
- **Header**: `Daily Log` and `118 reading days out of 172`; day 1: `No reading days yet`; offline: `As of 19 Dec 2026, 14:05` (with a history icon; 16 laptop, 14 phone, 500, secondary).
- **Strip labels**: `Today`, `Streaks`, `Days`, `Pages`. Streak line: `Today counts once you log` until today has a session, then `Today is counted`.
- **Calendar**: `Calendar`, `View as table` / `View as calendar`, `Less`, `More`, `Today`.
- **Day popover or sheet**: `Show this day in the diary`, `No sessions on this day.`, `Nothing logged yet today.`
- **Session**: `Edit session`, `Delete session`; offline: `You can edit and delete sessions when you're back online.` (wifi-off icon, 15, secondary).
- **Snackbars**: `Session deleted` with `Undo` (10 s); `Session restored` (6 s).
- **Empty (day 1)**: `No sessions yet` (h3), `Your first session lights the first day.`, `Log reading`.
- **Error**: `Couldn't load the Daily Log` (h2; 30 laptop, 24 phone), `Check your connection and try again.`, `Try again` (secondary, 48, a refresh icon), and the error ID under it (14, muted), e.g. `Error ID: E-7K2QXM`.
- **Table view**: caption `Pages read each day, December 2026`; columns `Date`, `Pages`, `Amount`; amounts `Rest day`, `1–9 pages`, `10–19 pages`, `20–34 pages`, `35 or more`; today unlogged: `19 Dec (today)` with `Not logged yet`.
- **Offline banner** (from the shell): `You're offline. Sessions you save wait on this device and are sent when you're back.`

## States (the preview switch)
| State | What shows |
| --- | --- |
| 1. Normal | as above: today unlogged, the dotted today cell and light, `Today counts once you log` |
| 2. Today logged | Volume 5, p. 121–128 · 8 saved for 19 Dec. Strip: `5 days now`, `Today is counted`, `119 reading`, `53 rest days`, `2,222 in total`, `18.7 per reading day`, `Last 7 days: 11.9 pages a day`; subtitle `119 reading days out of 172`. Today's cell becomes shade 1 and keeps its outer ring; the last streak light is lit. The diary opens with `19 Dec · Saturday · day 172 · 8 pages`. |
| 3. Waiting and couldn't send | the `On this device` group at the top of the diary (sample above). The numbers don't change. |
| 4. Offline | the banner above the header (laptop) or under it (phone); `As of 19 Dec 2026, 14:05` under the title; everything else from the kept copy. In the session popover or sheet, Edit and Delete are aria-disabled at 50% opacity with the offline line. The prototype doesn't draw two things: Restore in the Trash is unavailable the same way, with `You can restore sessions when you're back online.`, and Log reading stays available (it saves to the outbox). |
| 5. Just deleted | the row is gone and the numbers update from the server (in the sample, 17 Dec becomes 12 pages and the strip shows `2,204 in total`, `18.7 per reading day`, `Last 7 days: 9.3 pages a day`). The snackbar shows `Session deleted` with `Undo` for 10 s, and the link reads `Recently deleted (3)`. Undo restores it. |
| 6. Trash open | the panel open under the link, with Restore on each row |
| 7. Loading | real title and header button; skeleton blocks in raised: the subtitle bar (240 × 18), the strip's four tiles (150 tall laptop, 58 phone, at 70%), a heading bar (140 × 24), the calendar (240 laptop, 420 phone, at 55%) and four diary rows (76 tall, at 55%). A visually hidden `Loading…` status. |
| 8. Day 1, empty | the strip with day-1 words (`Day 1`, `1 Jul 2026`, `Last 7 days: no pages yet`; `0 days now`, `Longest: 0 days`, `Today counts once you log`, one dotted light; `0 reading`, `1 rest day`, `of 1 day counted`; `0 in total`, `No reading days yet`, `Best day: none yet`). July alone in the calendar, with today dotted and the later days as "still to come". The empty state under `Sessions`. No header button and no Trash link. |
| 9. Failed to load | the title and the error block under it, no strip, calendar or diary, and no header button |
| 10. An older month opened | `November 2026` open with its days, `Show the other N days`, the other months folded |

## Colours
Tokens only (`tokens.ts`): the scene's ground, raised and line, plus text, text2, muted, edge, action #2EF2FF, actionDeep, onActionDeep, actionGlow, focus (ember), danger and the spirits. Values added by this page:

| Value | Used for | Check (worst of summer evening, winter night, autumn morning, spring day) |
| --- | --- | --- |
| #1D5566 | heatmap shade 1 | 1.80 against ground: **below 3:1**, see the note under this table |
| #1D8C9E | heatmap shade 2 | 3.75 against ground |
| #22C3D3 | heatmap shade 3 | 6.94 against ground |
| #F4FEFF → #2EF2FF | shade 4, lit streak lights | 10.8 against ground |
| edge at 70% | rest-day cell ring | 3.24 against ground |
| edge at 45%, dotted | day 1's days still to come | 2.13: decoration, the label carries it |
| #4F7CFF → #9AA8FF at 55% | earlier progress on the mini ribbon | decoration, aria-hidden |
| danger at 6% over ground | inside a couldn't-send row | text 12.2, muted 5.50, danger 5.25 |
| #040410 at 22% over raised | the note box in the session popover | text2 9.53 |
| #050512 at 55–62% | popover shadow, scrim behind sheets | decoration |

**Shade 1 note**: the heatmap's meaning never rests on colour alone. Every cell has a label (`10 Dec 2026: 6 pages`), the table view lists every day, and rest days are hollow rings while reading days are filled. The shades are 1.55 to 2.08 apart, step by step, in lightness. If the build's QA wants 3:1 for shade 1 itself, give shade-1 cells the same 1 px ring as rest days (edge at 70%, 3.24). Their fill still tells them apart.

**Measured in all four scenes**:
- text at least 11.0 on raised and 13.2 on ground; text2 at least 8.19 on raised;
- muted at least 4.99 on raised and 5.97 on ground;
- danger at least 4.76 on raised and 5.70 on ground;
- edge at least 4.24 on raised (pill borders, secondary buttons);
- cyan link text at least 9.02 on raised; `#C8F7FF` on `#0F3440` 11.5;
- the header text over the band, with its shade, at least 10.5 (text2 7.80);
- muted strip labels where the band fades at least 4.93.

Use the app's existing snackbar component. The prototype's dark snackbar fill is only a stand-in.

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Calendar opening (when the page opens, and when loading, day 1 or an error gives way to the page) | a wave from today back to 1 Jul: each cell scales from 0.4 to 1 and fades in, 500 ms spring, each cell 6 ms after the next newer one (about 1.5 s in all) | each cell fades in, 300 ms, with the same stagger | none |
| Day popover, session popover | scale up from 20% and fade in, 500 ms spring, from the top | fade, 300 ms | none |
| Sheets (phone) | slide up, 420 ms glide | fade | none |
| Snackbar, Trash panel | rise 12 px and fade in, 400 ms glide | fade | appear |
| `Show this day in the diary` | smooth scroll to the day | jump | jump |
| Calendar cell hover | the light scales to 1.18, 200 ms | none | none |
| Rows and buttons | press scales to 0.97 (160 ms), hover fill (200 ms) | no transitions | none |
| Scene | as on Log reading: its one ambient motion inside the band | only the opacity parts | still |

Only transform and opacity animate. The device's reduce-motion setting means Off. The prototype stops the scene's twinkle at Reduced; the build follows Log reading (opacity parts keep going). Folded months, deleted rows and the table view change at once.

## Access
- **Headings**: one h1, `Daily Log`. `Calendar` and `Sessions` are h2, as are the sheet titles and the error title. Day headers, `On this device`, `No sessions yet` and `Recently deleted` are h3.
- **Calendar cells are buttons** labelled `17 Dec 2026: 22 pages`, `13 Dec 2026: rest day` or `19 Dec 2026, today: no pages yet`. Day 1's later days are not buttons. The prototype gives every cell its own tab stop. The build should make the calendar one tab stop with roving focus: Tab lands on today, the arrows move by a day or a week, Page Up and Page Down move by a month, and Enter opens the day.
- **The table view** is a real table with a caption, `Date` as row headers, and month chips in a toggle group above it (the chosen chip has a cyan outline and a tick).
- **The streak lights** are one `role="img"` with a label. The rail lights, the ribbons and the scene are aria-hidden.
- **Session rows** are buttons with aria-expanded. The popovers are `role="dialog"`, labelled by the date or title. The sheets are aria-modal. Escape closes either, and focus goes back to what opened it. `Show this day in the diary` moves focus to that day's heading.
- **Offline Edit, Delete and Restore** use aria-disabled (still focusable), 50% opacity, and the line that says why.
- **The snackbar** is role status. Its Undo is reachable, and it doesn't time out while it has focus or the pointer is on it.
- **Targets and focus**: every target is at least 44 px (the calendar cells are 22 / 20 px, which meets WCAG 2.2's 24 px spacing rule with their gaps; the table view is the alternative). The focus ring is ember, 2 px, 3 px out.
- **Nothing by colour alone**: today has a dotted ring and the word in its label; couldn't-send has an icon and words; rest days are hollow.
- **Not checked in the prototype yet**: 320 px wide, 200% zoom, the Light theme, High contrast, Black and white.

## What the server sends ready-made (no maths in the page)
- **The header**: `118 reading days out of 172`, or `No reading days yet`.
- **The strip**: every value, unit word and line, already worded. For the streak, the 14 lights as states (`reading`, `rest`, `today-unlogged`) and their label.
- **The calendar**: per month, its name, the number of blank cells before the 1st (weeks start on Monday) and its days. Per day: the date, shade 0–4, pages, the screen-reader label and flags for today and for still-to-come (day 1). Also the table's rows per month (date words, pages, amount words) and the caption.
- **A tapped day**: its header words (`Thursday · day 170 · 22 pages`) and its sessions (title, range, pages, the sub-line), or the rest-day or today line. Either send these with the page or fetch them on tap; sending them with the page keeps the popover working offline.
- **The diary**, 20 reading days at a time and per month: each day's date, header words and shade; the rest-day lines between days, already worded (`2 rest days · 13–14 Dec`); each session's id, version, title (after the app's spoiler rules), kind word, page range, pages, chapters line, re-read, estimated, note and edit link; and the mini ribbon's start and end as percentages of the item, or none for an unknown last page.
- **The folded months**: name, `21 reading days · 386 pages` and a cursor; `Show the other N days` words with a cursor; and a way to load the diary around a given date for `Show this day in the diary`.
- **The session popover**: `Volume · 17 Dec 2026 · day 170` and `p. 95–106 · 12 pages`.
- **Delete and Restore**: each returns, or is followed by, the refreshed strip, header, calendar and diary, plus the snackbar words and the Trash count.
- **The Trash**: the count for the link, and each item's line (`p. 1–5 · deleted 18 Dec`) with Restore. The 30-day clean-up happens on the server.
- **The kept copy's time** for `As of …` (the page formats it with the format module).
- **Not from the server**: the `On this device` sessions (from the device, with only what was typed, the item's title and the last refusal's reason).

## Not settled here
- **More than six months.** From January 2027 the laptop calendar no longer fits one row. Suggested: rows of six months, the newest row on top, each row oldest to newest left to right. The phone keeps stacking two per row, newest first.
- **The round floating Log button** on the laptop and in a phone browser tab. The prototype doesn't draw it, because the header has `Log reading`. Keep it if the shell shows it on every page.
- **The 700–960 px range** (the strip as two rows of two, months wrapping) and **the phone browser tab** are not drawn.
- **The scenes**: as on Log reading, the prototype draws quick stand-in bands. The build uses the 12 painted scenes cropped to a band.
- **Themes and zoom**: Light, High contrast, Black and white; 320 px and 200% zoom.
- **Fonts**: the prototype loads them from Google Fonts for viewing; the build uses the self-hosted files.

## Files in `daily-log-prototype/`
- `daily-log-laptop.dc.html` and `daily-log-phone.dc.html`: the prototype sources, in the design canvas's format (markup first, the logic in the script at the end). The two are the same file with a different device default. The State, Scene and Motion bar is for previewing only. Use them for reference; don't copy them as they are.
- `daily-log-normal-laptop-and-phone.png`: the normal state on both devices, summer evening.
- `daily-log-outbox-laptop-autumn.png`: waiting and couldn't-send sessions on the laptop, autumn morning.
- `daily-log-day-popover-laptop-spring.png`: a tapped day's popover on the laptop, spring day.
- `daily-log-offline-session-phone-winter.png`: offline, with a session's sheet open and Edit and Delete unavailable, on the phone, winter night.
