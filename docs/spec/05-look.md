# 5. Look

> Copied from gen 1's `docs/LOOK.md` on 7 Dec 2026, unchanged below this note. It describes the look, not the code, so it carries over to a React front end as it is. Phase numbers and names such as MudBlazor refer to gen 1. Gen 1's stylesheet that implements it is `reference/gen1-app.css` (its `--rz-*` tokens are the colours and sizes below). The photos and fonts are in `assets/`.

---


The single source for how the app looks, from 5 Dec 2026. It combines the visual overhaul (approved 5 Dec) with the parts of the 3 Dec visual pass that still hold. It replaces the look items of the frozen DECISIONS.md (V3, V4, V10, V12 and the look side of V2, V6, V13, V14, V17) and OVERHAUL-DRAFT.md. Features are not decided here: V1, V7, V8, V9, V16, V18 and the rest stay as DECISIONS.md and FEATURES.md say.

Reference: the nature slideshow (https://claude.ai/artifact/Cn6841ZCXJpqC9socP25rG; static copy in `docs/look/mockup/`). Its numbers are a 5 Dec snapshot; the app uses live data. Where the slideshow and this file differ, this file wins.

## 1. Idea
A reader's logbook kept on a bookshelf. Volumes are book spines; progress is a ribbon bookmark. Each page has its own landscape photo behind it: the photo fills the screen and stays put while the page scrolls, getting darker the further down you go, until it is almost solid dark ground at the very end. Panels and rows are solid, so contrast never depends on the photo.

## 2. Colours
- Ground (page) #10161d. Raised surfaces: #161e27 (panels, rows), #1d2631 (hover), #243040 (tracks, selected).
- Lines: paper colour at 8% (normal) and 17% (strong).
- Text: paper #ece6d8. Muted #a5aeb8. Dim #77818c. Since phase 28, dim is not used for text on panels or rows (only 4.25:1 there): such text is muted. Dim stays for dashed outlines, edges, the idle sheet dot and the + and = signs between numbers.
- Faint items (empty arc banners, timeline blocks not reached, finished queue items) are drawn at 78% opacity, the lowest that keeps muted text at 4.5:1 on a panel (phase 28).
- Group accents: Home #8CCFE0, Reading #A9CFA0, Side content #C9B2F0, Explore #6FD3C6, Ratings #F0D9B5. Used only for the active menu item, progress bars, ribbons, chart marks and the focus ring. Never on score chips. Settings and the Add forms use the Home accent.
- Primary buttons are the same everywhere: paper fill with dark text.
- Score bands, seven, fixed everywhere (v2 included): 0–1.99 #EF6B73, 2–3.99 #F4905A, 4–4.99 #F3B65A, 5–5.99 #E3DB6B, 6–7.99 #B3DE6A, 8–8.99 #6FD57A, 9–10 #2FC9A0. Chips are filled with the band colour and dark text, and always show the number. The tooltip and screen-reader label name the band (A11Y-3). Phase 28 ran the seven through a colour-blindness simulation (6 Dec 2026): with protanopia 5–5.99 and 6–7.99 look the same, with deuteranopia 4–4.99, 5–5.99 and 6–7.99 are close, with tritanopia 8–8.99 and 9–10 are close. Bobi kept the colours, because the number and band name never depend on colour.
- Status has no colour of its own: icons only (section 5).

## 3. Type
- Titles, section headings and big numbers: Literata 600.
- Everything else: IBM Plex Sans 400/500/600, tabular figures for numbers.
- Both self-hosted (no font CDN).
- Sizes: page title 44 px (phone 32), section title 22, body 15, small 13. Home's day number is the one oversized element (up to 112 px).
- Sentence case everywhere, no ALL CAPS in buttons, tabs or labels.
- Numbers use a decimal point (5.08); dates look like "28 Nov 2026".

## 4. Layout
- Top menu: sticky, 60 px, translucent. Logo "Re:Zero DB" in Literata (goes Home); Reading, Side content, Explore, Ratings menus (V1 groups); a "Sheet up to date" dot; Log reading; gear for Settings.
- Page photo (since 6 Dec 2026, Bobi's choice; first built in phase 23 as a 230 px band, then briefly a photo fading out at the top): the photo fills the screen behind the whole page and stays put while the page scrolls over it. A dark layer over it goes from clear at the top of the page to 90% at the very end, following the scroll position, so the page gets a little darker as you scroll. A page too short to scroll keeps the photo as it is; browsers without scroll timelines (Firefox for now) show it without the darkening. The page title and a one-line finding sit over it at the bottom of a 300 px title area (Home 440 px; phone 230 and 340 px), and a small caption names the scene in a corner. Text and controls that stand straight on the photo get a dark backing (outlined buttons, tags, the back link, tab bars outside a panel) or a dark halo (the line under the title).
- Content centred, up to 1264 px wide.
- Spacing scale: 4, 8, 12, 16, 24, 32, 48 px.
- Panels: #161e27, 16 px corners, thin line border, 24 px padding (18 on phone).
- Breakpoints by page width: phone 700 px or less, tablet up to 1080 px, desktop above. Tablet uses two columns where there are panels. Wide lists on tablets (Side content, the rubric version pages) drop the columns that don't fit and show their words on a line under the name (Bobi's choice, phase 28).
- Phone: menu button with expandable sections (no bottom tab bar); round floating Log button at the bottom right on every page but Log reading itself; list rows become two-line cards (name and chip on top, details under); panels stack in order of importance; dialogs become bottom sheets. Wide tables scroll sideways inside their panel with the first column fixed.
- Touch targets at least 44 px.

## 5. Parts
- **Buttons**: at least 44 px tall. Primary = paper fill, dark text. Secondary = outline. Quiet = plain text. Destructive = red outline.
- **List rows**: separate rounded rows, 12 px corners, 6 px gap, 56 px tall (Comfortable, default) or 44 px (Compact). Column headers in a quiet bar that stays in view while scrolling. Hover lightens the row and brightens its border. The density setting lives in Settings under Display and as a small icon at the top right of each list. One row style for every list (Side content, Rankings, Daily Log, Reading Queue, Characters, Locations, Volumes).
- **Arc headings**: a band with the group's accent edge, row count and average score on the right.
- **Status icons**: tick = Completed, half circle in the accent = Reading, hollow circle = Upcoming, dash = Bypassed, cross = Dropped. Tooltip on hover and a screen-reader label.
- **"To confirm"**: a soft dashed tag.
- **Ribbon**: the progress bar, 8 px, accent fill on #243040. With chapter maps (phase 29) a thin mark shows where each chapter starts, once the map's pages are complete. A volume's or story's chapter list gives each chapter its own thinner ribbon (6 px).
- **Icons**: one thin line style, 20 to 22 px, no emoji.
- **States**: hover slightly lighter; pressed shrinks about 3%; keyboard focus shows a paper outline with an accent ring; disabled dimmed; loading shows grey placeholder blocks shaped like the content; save buttons show a small spinner and keep their size; field errors get a red border and a short message next to the field.
- **Empty states**: a dashed box with a headline naming the place, one explaining line and one button (for example "Your queue is empty" / "Add a story to read next." / "Add to queue").
- **Error states**: say what happened, then what to do; no technical messages. For example: "Couldn't reach your Google Sheet. Your changes are saved and will sync when it's back." with Retry.
- **Charts**: reading charts use the group accent; score charts use the seven band colours. Labels sit on the chart instead of a legend; exact values on hover or tap.

## 6. Motion
The livelier 3 Dec set (V11), kept by Bobi on 5 Dec:
- Page change: content fades in and rises about 8 px over about 0.3 s, cards one after another about 60 ms apart (at most six).
- Dropdown menus: fade in with a small slide and slight overshoot, about 0.2 s.
- Hover lifts about 2 px; press shrinks about 3%.
- Progress bars fill from empty in about 0.7 s and the number counts up; the Home ribbon animates after you log pages.
- Score chips pop in with a tiny scale-up when a list first appears.
- Completing something (last page logged, or marked Completed): the ribbon fills to 100% with a short accent glow and the status icon pulses once.
- The page photo fades in after its dark placeholder (section 8). There is no cross-fade between pages. Its darkening follows the scroll position and moves nothing on its own, so it stays on under reduced motion.
- Reduced motion on the device: everything is an instant change, no movement, fading or counting.

## 7. Page by page
Numbers in brackets are the photo files in section 9.

1. **Home** [01]: greeting and "Day N" over the photo. Currently reading (cover tile, ribbon progress, next page, Log pages button). Up next with the queue's finish date. "Your shelf": a spine per finished volume (height by pages, days below), a stack for the side stories read, the current item bookmarked, the next volume dashed. This week strip (Mon to Sun, today outlined) with a line such as "No pages since 18 Nov, 17 days ago". A quiet row of four section links. With a chapter map, a line under the ribbon names the current chapter and the pages to its end (phase 29).
2. **Daily Log** [02]: one strip with four columns: Today (day, last 7 days), Streaks (current, longest), Days (reading, rest), Pages (total, per reading day, best day with its date). Full-width calendar from 1 Jul in four shades. Sessions grouped under large dates, like a diary. With chapter maps, each session names the chapters it covered and finished (phase 29).
3. **Journey** [03]: Volumes/Timeline switch and arc chips (finished arcs marked). A chart for the arc: each volume as a bar from first to last day, a tick per reading day, circles for side-story days. Table with dates on one line, unstarted volumes dashed, an arc total row. A small accent triangle on a volume's bar marks each chapter finish (phase 29).
4. **Reading Queue** [04]: the title line is the forecast (pages left, finish date, day number) from the queue's projections. Items fold into one group per volume; the open group shows the current story with a ribbon and "about N reading days". Side panel: finish date, pace field (measured pace shown), Add to the queue.
5. **Stats** [05]: the title states a finding. Four headline numbers in one strip. Pages per week bars (part weeks lighter), score distribution in the seven colours, total pages line labelled at each volume finish. "More stats" folded.
6. **Side content** [06]: search, status filter, More filters, Add entry. Arc switch with counts (All, Arc 1, Arc 2, Arc 3, ...). Arc bands with average, rows with filled chips, status icons, the soft "to confirm" tag, source under the title. Covers: hover preview on desktop rows, small cover on phone cards (V16).
7. **Rankings** [07]: large rank numbers (top three in the accent), story with arc, camp and placement underneath, the chip and "10.59 uncapped" on one line so rows stay short.
8. **Add entry** [08]: one calm column in three sections: Story, People and places, Rating v3. The rating fields show Yield, Craft, Score and Worth it live. Name suggestions only from names already met (V8).
9. **Characters** [09]: monogram, name and alias, first-seen tag, Main and Supporting counts, a bar of pages read out of pages listed with "N read · M to read" under it (in place of separate Completed and To read columns, phase 26), average and top chips. The first-seen tag names a volume only once that volume is finished; a name met earlier in a side story shows "Side stories" (Bobi's choice, phase 26), so nothing hints where it appears later.
10. **Camps** [10]: a strip showing how the stories split between camps; each camp row has a done-versus-to-read bar; other camps in their own group.
11. **Locations** [11]: the Characters row style plus a small volume ladder with one rung per finished volume, marking where each place was first seen (only a finished volume is marked; see Characters).
12. **Rubric** [12]: the formula typeset large. A figures row (entries, rated, unscored, held at 10.00, Worth it yes/no). A range chart per component (lowest to highest, average marked). Score distribution. Unscored list with the reason on its own line.
13. **v2 archive** [13]: a slim formula strip with the real ranges (Psychology 0 to 4.5, Lore 0 to 4.5, Delivery −3 to +1, one decimal). A dot chart: hollow dot v2, filled dot v3 in its band colour, the shift as a +/− number.
14. **How it's calculated** [14]: topic index on the left (desktop). Folding sections, each starting with a worked example using real numbers.
15. **Log reading** [15]: its own page (`/log/new`, `/log/{id}/edit`; Bobi's choice in phase 25, in place of a dialog and a bottom sheet). Opens on what you're reading (the item logged most recently) with the next page filled in. Quick buttons +5, +10, +20, To the end; pages read and "N / M after this" update live. Re-read, estimated and notes folded under "More options". Goes back to the page it was opened from. With chapter maps: shows the current chapter and pages to its end.
16. **Settings** [16]: explanation on the left, control on the right: Display (density), Covers ahead, rubric date ("v3 current since", default 28 Nov 2026), Files and covers folder, Google Sheet (status, shortened service-account address, Push now), Sync history, Backups, About, Credits (photos and fonts; its own section, Bobi's choice in phase 26). Index on the left on desktop, chips on tablets and phones.
17. **Story detail** (not in the slideshow; designed in phase 25 from these rules). Photo: 06 for now. Title with status, score, "to confirm" and only Log reading and Edit; cover and files on the left; the draft notice, Rating (a bar per component, other versions and Shift), Reading (ribbon, sessions, queue) and About the story on the right; Delete at the very end. A Chapters panel after Reading (phase 29); History later (phase 31).
18. **Volumes** (not in the slideshow; Claude Code designs it in phase 27, V18). Photo: 03 for now. Spines and ribbons; covers with the spoiler placeholder for unreached volumes (V16). A volume's view lists its chapters (phase 29): one row per part with its state icon, name and title, pages, its own ribbon, the days it was read as small date pills (the finish day ticked and edged in the accent) and its pages, days and pace, then a total row. Titles of a book not reached yet are left out, with a note saying so.
19. **Chapter map editor** (`/volumes/{n}/chapters`, `/side/{id}/chapters`; phase 29). The photo of the page it belongs to (03 for volumes, 06 for stories). One row per part: kind, number, title, "Starts on" and the worked-out end ("to p. 24 · 12 pages"), move up, move down, delete; a "Start pages in order" box fills every start at once. Problems are listed in a red-edged box and Save waits until they are fixed. Phones: each row stacks, its buttons on a line of their own.

## 8. Photos
- Nature photos only, one per page (16, section 9). The Re:Zero drawn version was a comparison and is not used. No official Re:Zero art.
- Each photo fills the screen behind its page, in two screen-shaped crops cut from the original (since 6 Dec 2026): a 16:9 landscape file (1920 × 1080) for screens wider than tall and a 3:5 upright file (1200 × 2000) for phones and upright tablets, each a compressed JPEG under about 400 KB. The centre of each crop is hand-picked; focal points live in one config so a crop can be adjusted later.
- While a photo loads, a dark colour matching it shows, then the photo fades in. The browser caches photos after the first visit.
- Volumes and story detail reuse 03 and 06 until they get their own photos.
- Photo 15 is the Log reading page's (decided in phase 25, 6 Dec 2026, when Log reading became a page).
- Later: extra photos per page and a "change photo" option in Settings.

## 9. Photo credits
All 16 are free under the Unsplash License (none are Unsplash+). Download each at **Original size** into `docs/look/photos/` with these file names. The license doesn't require credit, but Settings shows these names in its Credits section (since phase 26).

| # | Page | File name | Scene | Photographer | Place | Link |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Home | 01-home.jpg | Milky Way over an alpine lake, reflected in the water | Pascal Debrunner | Switzerland | https://unsplash.com/photos/milky-way-and-mountains-reflected-in-a-serene-lake-HUYPJupBvwE |
| 2 | Daily Log | 02-daily-log.jpg | Mist over a pine forest on a slope | Luca Bravo | Falcade, Italy | https://unsplash.com/photos/misty-clouds-over-a-dense-pine-forest-on-a-hillside-xvDpZ5x0S-o |
| 3 | Journey | 03-journey.jpg | Hiking path at sunset | Marek Piwnicki | Bieszczady, Poland | https://unsplash.com/photos/a-path-leading-to-the-top-of-a-mountain-hCrCjHUGw_o |
| 4 | Reading Queue | 04-reading-queue.jpg | Calm river through a dark forest | Sebastian Schuster | — | https://unsplash.com/photos/calm-river-flowing-through-a-dark-forest-kLxZwxpyi9w |
| 5 | Stats | 05-stats.jpg | Layered blue mountain ridges in haze | Dmytro Koplyk | — | https://unsplash.com/photos/layered-blue-mountain-ridges-fading-into-the-distance-y5PksWB71fQ |
| 6 | Side content | 06-side-content.jpg | Dent Blanche in pink evening light | Oleg Demakov | Cabane de Tracuit, Switzerland | https://unsplash.com/photos/a-snowy-mountain-range-with-a-pink-sky-in-the-background-jVsFoS586aI |
| 7 | Rankings | 07-rankings.jpg | Green and purple aurora over a lake and mountains | Jonatan Pie | Álftavatn, Iceland | https://unsplash.com/photos/aurora-borealis-over-dark-mountain-lake-e2MnKlEFcTg |
| 8 | Add entry | 08-add-entry.jpg | Wildflower meadow on a hillside at sunset | Daniel Pintilei | Bosanci, Suceava, Romania | https://unsplash.com/photos/wildflower-meadow-on-hillside-at-sunset-cPaGBl8R_1M |
| 9 | Characters | 09-characters.jpg | Green valley with a winding river | Kinocchio | Langisjór, Iceland | https://unsplash.com/photos/lush-green-valley-with-winding-river-and-distant-mountains-eXsfBO7Ie64 |
| 10 | Camps | 10-camps.jpg | Mountain lake reflecting trees and sky at sunset | Stan Jacobs | High Tatras, Slovakia | https://unsplash.com/photos/mountain-lake-reflecting-trees-and-sky-at-sunset-4gcZ9reN-SE |
| 11 | Locations | 11-locations.jpg | Waves against sea cliffs at sunset | Steve Gribble | Shore Acres State Park, Oregon, USA | https://unsplash.com/photos/waves-crash-against-rocky-cliffs-at-sunset-XANYe86dewg |
| 12 | Rubric | 12-rubric.jpg | Peaks rising out of clouds at sunset | Colin Watts | Bica da Cana, Madeira, Portugal | https://unsplash.com/photos/a-view-of-a-mountain-covered-in-clouds-O_vfjjh6t3k |
| 13 | v2 archive | 13-v2-archive.jpg | Golden dune against dark mountains at dusk | NIR HIMI | Deadvlei, Sossusvlei, Namibia | https://unsplash.com/photos/golden-sand-dune-against-dark-mountains-at-dusk-vEAFs5C4Lkk |
| 14 | How it's calculated | 14-how-its-calculated.jpg | Autumn forest from above | Kristaps Ungurs | — | https://unsplash.com/photos/aerial-view-of-a-forest-with-autumn-colors-kp04muStw1g |
| 15 | Log reading | 15-log-reading.jpg | Misty mountains over a calm lake at dawn | Valentin (@omikron) | — | https://unsplash.com/photos/misty-mountains-rise-above-a-calm-lake-at-dawn-C3XFOAc2Va8 |
| 16 | Settings | 16-settings.jpg | Lone tree in a snowy field under the stars | Evgeni Tcherkasski | Winterberg, Germany | https://unsplash.com/photos/a-lone-tree-in-a-snowy-field-under-a-night-sky-filled-with-stars-4TvG92Mhw0E |

## 10. What changed from the 3 Dec visual pass
For anyone comparing with the frozen DECISIONS.md:
- One photo per page instead of per menu group. Since 6 Dec 2026 the photo fills the screen behind the page again, but without tints or glass blur: solid panels, and the photo darkens as the page scrolls (first built as a 230 px top band). The group cross-fade is gone (V3, V4, V12).
- Literata + IBM Plex Sans instead of Space Grotesk + Inter; new ground and paper colours; primary buttons paper-coloured instead of the group accent; score chips filled (V10).
- Rows 12 px corners and Compact 44 px instead of 16 px and 46 px (V17).
- Tablet up to 1080 px and content up to 1264 px, instead of 1100 and 1200 (V13).
- Kept as they were: the five accents, seven score bands, status icons, 44 px targets, sentence case, spacing scale, motion (V11), empty and error state patterns, chart rules (V14), phone menu and floating Log button (V13).
