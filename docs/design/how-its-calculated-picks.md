# How it's calculated: Bobi's picks (29 Dec 2026)

Settled in the Claude app from the brief "Rubric, Rubric versions, How it's calculated, Settings" (28 Dec 2026, phase 64). Five questions were drawn in the chat, three options each, on the laptop and the phone. After that came one quick round and one prototype with a Device switch (laptop, tablet, phone, 320 px), 14 states, a Scene switch (4 scenes), a Theme switch (dark, light) and a Motion switch. It is in Bobi's Claude account and is private: https://claude.ai/artifact/A25x7WKxpBPM6SmyJey9U8. All sample data is made up.

## How it was settled
- **Five questions in two rounds**, then thirteen small ones in one go, then the prototype. Bobi said "Everything is all good" to it, without changes. The brief's sixth question (what the phone does) was answered by 1 and 3.
- Where this file and the prototype differ, **this file wins**. The differences are listed near the end.
- Phase 65 builds the page, phase 66 the info icons on the other pages.

## Bobi's answers
1. **One long page to read, like a chapter in a maths book** (1C). All topics are open; a list at the side shows where you are and jumps. On the phone that list is a button on top.
2. **A worked example is a small drawing with the line of maths under it** (2C).
3. **A search field stands above the list** (3C). It also finds words inside the topics. Without a search the full list of 14 stands there.
4. **Coming from an info icon, the topic lies on a plate of its own with `Back to Stats` in it** (4B). The topics around it are faint at first.
5. **The info icon answers in a small bubble first** (5B): the sum, one sentence and `Read more`.

## The quick round (all yes)
1. The 14 drawings, as listed under "The topics".
2. A topic runs: the drawing, the line of maths, two to five sentences.
3. The last three topics have nothing to add up: a drawing and sentences, no line of maths.
4. The list stays in view while scrolling and marks the current topic. On the phone the button on top does the same.
5. While searching, only the list changes. Pressing a result goes to the topic and underlines the found word there.
6. Nothing found: `Nothing about “xyz” here.`
7. Coming from an icon, the other topics stop being faint with the first scroll or press. The plate stays until he leaves the page.
8. `Back to Stats` returns to exactly the same place on Stats.
9. The bubble has the line of maths and one sentence, no drawing. It closes on a press anywhere else.
10. Info icons stand only beside the main numbers of a page, never beside every number.
11. The example story for Scores is one whose rounding is interesting (an exact value that ends in a half).
12. With nothing logged the sentences stay; in place of the example stands `Your example appears here once you've logged some pages.`
13. A drawing builds itself from left to right the first time it scrolls into view, in under a second, once per visit.

## Claude's choices (Bobi saw the list and said it's all good)
1. **A dashed outline means side stories, a filled piece means volumes**, in every drawing. In Covers and files it is a volume whose cover is still hidden.
2. **A missing example says what it waits for**, per topic (see "The topics").
3. **A search result shows the sentence where the word was found.**
4. **Stats has two icons**: beside the pages a day (Pace) and beside the reading days (Streaks and rest days).
5. **The text stays in a narrow column**, so the right side of the laptop is empty.

## The page on the laptop (above 1000 px; designed at 1280 × 800)
Content column max 1264 px, 40 px side padding. `Explore` is current in the top bar.

1. **Scene band**, 320 px. **The tabs of Explore**, `How it's calculated` current.
2. **The title** `How it's calculated` (h1, Alegreya 500, 46) on the shade.
3. 34 px under it **two columns**, 56 px apart: the side (266 px) and the topics (max 720 px, sentences max 640).
4. **The side** sticks 72 px from the top and scrolls in itself when the window is low. The search field (46 px, search icon, `Search the topics`, X to clear). Under it the list: 14 rows of 44 px with a 2 px line at the left, text-2; the current one in text colour, 500, with a cyan line.
5. **Search results** in place of the list: the topic's name (500), under it its sentence (15, muted), cut to about 60 characters around the word; the word in text colour with a 2 px cyan underline. 1 px line between them.
6. **A topic**, 54 px apart: the name (h2, Alegreya 500, 30); when the example is about one thing, its name (16, muted), for example `Volume 3`; the drawing; the line or lines of maths (Alegreya 500, 30, lining figures); the sentences (18, text-2, line 1.5).
7. **No example yet**: a dashed box (1 px, edge, 12 px corners) with its sentence in place of the drawing and the maths.
8. At the end enough space that the last topic can reach the top.

### Coming from an info icon
The page is scrolled to the topic (86 px from the top). It lies on a raised plate with a 1 px cyan outline and 18 px corners, 26 px wider than the text on each side, so the text doesn't move. At its end `Back to Stats` (secondary, chevron left): always `Back to` and the page's name. The others are at 42% until the first wheel, touch, press or key.

### The info icon on the other pages
- **The icon**: a circled i, 20 px, in a 44 px target, muted; hover and open: cyan. It stands right after the number's words.
- **The bubble**, 350 px (phone: at most the content width), 8 px under the icon with a small tip: raised, 1 px edge, 16 px corners, a soft shadow. The topic (500), the line (Alegreya 500, 24), one sentence (16, text-2), `Read more` (cyan). One at a time.
- `Read more` leads to `/guide?from=stats#pace`.

## The page on a tablet (700 to 1000 px; designed at 820)
As the laptop: side 232 px, 32 px apart, topics 500 px wide, maths 27. The drawings are drawn for that width.

## The page on the phone (700 px and below; designed at 412 × 860)
1. The tabs, `Maths` current. The title 31.
2. **The button**, 50 px, full width: the current topic's name and a chevron. It sticks 10 px from the top while scrolling, on a ground strip that fades out below it.
3. **Its sheet** `Topics`, 82% high: the search field and the list or the results. Choosing closes it and jumps.
4. A topic: the name 25, the maths 23, the sentences 17. Drawings over the full width, words in them 15.
5. The plate is 12 px wider than the text on each side.

At **320 px**: the title 26, the maths 20 and may wrap; the sheet drawing says `each change` / `what you tick` / `Sheet`. Nothing scrolls sideways.

## The topics
Order as below. Pieces are `#7CC8FF` at 25% with a 1.5 px outline; lines in edge colour; only score chips are filled brightly.

| Topic | Drawing | Maths | Until there is one, `Your example appears here …` |
| --- | --- | --- | --- |
| Journey day | a line with ticks from `1 Jul, day 1` to `17 Dec, day 170`; on day 1 one dot | `17 Dec 2026 − 1 Jul 2026 + 1 = 170` | always there |
| Pages read | a bar in two pieces, `Volumes`, `Side stories` | `1,370 + 844 = 2,214` | once you've logged some pages. |
| Pace | one bar `2,214 pages`, under it equal boxes `13.0`, from `day 1` to `day 170` | `2,214 ÷ 170 = 13.0 a day`, `2,214 ÷ 115 reading days = 19.3` | the same |
| Home and Stats | the last seven days as bars, pages above, weekday under | `96 ÷ 7 = 13.7 a day` | the same |
| Started, finished, days (`Volume 3`) | a dot per day, a small ring for a rest day | `14 days − 4 rest days = 10 reading days` | once you've finished a volume. |
| Arcs and the timeline (`Arc 2`) | the arc's blocks by length, side content dashed, `Dashed: side content` | `Day 50 − day 15 + 1 = 36 days` | once you've finished an arc. |
| Streaks and rest days | the last 14 days as dots, the current streak in one outline, `5 in a row` | `13 to 17 Dec = 5 days in a row`, `170 days − 115 reading days = 55 rest days` | once you've logged some pages. |
| Scores (`The Lamplighter's Errand`) | a bar of the parts as they count, the two largest named | `3.375 + 1.20 + 0.30 + 0.20 = 5.075` and the chip `5.08` | once you've rated a story. |
| Older versions, Shift and Drafts (same story) | 0 to 10, the old score outlined above, today's chip below, the gap thick, `▲ 0.48` | `5.075 − 4.6 = 0.475, shown as ▲ 0.48` | once a story is rated with two versions. |
| When the queue will be finished | 15 bars getting lower, `today, 575 pages left`, `30 Jan` | `575 ÷ 13.02 a day = 44.2, so 45 days`, `The last day is 30 Jan 2027` | once there's something in your queue. |
| Volumes and side stories | the finished volumes as spines, the stories read after each dashed | `1 + 1 + 2 + 1 + 2 + 7 = 14 finished` | once you've finished a side story. |
| Characters, locations, camps | an empty box, an arrow, a box with a monogram and a name; `before you meet her`, `after` | none | always there |
| Covers and files | two plain covers `finished`, `next` and a dashed one with its number, `later` | none | always there |
| The Google Sheet | `The app`, `Your sheet`, one arrow each way: `after every change`, `only what you tick` | none | always there |

**The sentences**, word for word:
- **Journey day**: The day you started is day 1, so one is added at the end. Rest days count too. The app works this out for today, by the date in Sofia.
- **Pages read**: Every page you log counts, from the volumes and from the side stories. A session from page 40 to page 52 is 13 pages, because both ends count. Pages you read again count in your daily figures, but they never move a book forward.
- **Pace**: Your pace shares all your pages out over every day of the journey, rest days too. Per reading day, only the days you read on count, so that figure is never lower. Only the answer you see is rounded. The app goes on with the exact number.
- **Home and Stats**: The last 7 days are today and the six days before it, always shared out over 7. Weeks run from Monday to Sunday. A week that isn't full yet, like the first and this one, is drawn lighter. The average score on Stats uses only stories with a score.
- **Started, finished, days**: A book starts on the day of its first session and is finished when you log its last page. The days in between that you didn't read it are left out. So pages per day for one book means per day you read it.
- **Arcs and the timeline**: An arc starts on the first day of its first volume. It ends the day before the next arc starts, so the side stories after its last volume still belong to it. A day with a volume and a side story counts once.
- **Streaks and rest days**: A day with at least one page is a reading day. A day without any is a rest day, and it ends the streak. Today never ends it before the day is over.
- **Scores**: Character, World and Reach are sorted from high to low. The highest counts five times, the middle one twice and the lowest once, and the sum is divided by 4. The two small pieces here are World and Craft, which is added at the end. 5.075 lies exactly between two values, so it's rounded up to 5.08.
- **Older versions, Shift and Drafts**: Shift says how far a score moved between two versions of your rubric. It's worked out from the exact scores and rounded only at the end. For a Draft it's the Draft's score minus today's, so ▲ means the Draft scores it higher. Only the Current version counts anywhere else in the app.
- **When the queue will be finished**: The pages left in your queue are divided by your pace, and today is the first of those days. A book you've started counts only what it has left. Changing the order moves the date of each book, but not the last one. If you set a planning pace, the app uses that instead.
- **Volumes and side stories**: A side story belongs to the last volume you had started when you first read it. The app takes that from your log. You can choose another volume for a story, and your choice always wins.
- **Characters, locations, camps**: A name appears once you've met it: in a volume you've finished, in a story you've started, or because you added it yourself. Until then it isn't shown or counted anywhere. The counts beside a name come from the stories it's linked to.
- **Covers and files**: A volume's cover appears once you've finished the volume before it. Until then you see only its number, and its chapter titles stay hidden too. A side story's cover appears once you've started a story from that book, or finished the volume it comes after. Files you add to a story keep their own name.
- **The Google Sheet**: The app is the original, and your sheet is its copy. A few seconds after every change the app writes your reading and your scores into it. Back into the app comes only what you pull and tick yourself. The app never writes into cells that are yours.

**The Google Sheet and `If you set a planning pace`** describe things that may come later than phase 65: show them only once they exist.

## States (the preview switch)
| State | What shows |
| --- | --- |
| Normal | the top of the page |
| Scores; Older versions, Shift and Drafts; Characters, locations, camps | scrolled to that topic |
| The topics open (phone) | the sheet; the laptop and the tablet have the list at the side |
| Searching, Nothing found | `rest day`: 3 results; `dragon fruit` |
| An info icon on Stats, Come from an info icon | the bubble; the plate |
| Day 1 | 17 pages logged today: `17 + 0 = 17`; no rated story, no finished volume |
| Nothing logged yet | only Journey day and the last three have their drawing |
| Offline | `You're offline. This is the copy saved on this device.`, `As of 17 Dec 2026, 21:40`. Everything works |
| Loading | the title is there; skeletons for the list and two topics |
| Couldn't load | `Couldn't load this page`, `Check your connection and try again.`, `Try again`, `Error ID: E-7K2MQD`; role alert |

## The address
`/guide#pace`, with `?from=stats` from an icon. Scrolling replaces the part after `#`, choosing a topic adds a step. A search isn't in the address, and neither is a bubble. An unknown `#` opens the top. Tab title `How it's calculated · Re:Zero DB`. The parts after `#`: `journey-day`, `pages-read`, `pace`, `home-and-stats`, `started-finished-days`, `arcs`, `streaks`, `scores`, `shift`, `queue`, `volumes-and-side-stories`, `characters`, `covers`, `sheet`.

## Colours
Tokens only. Measured on four scenes, worst case:

| Pair | Dark | Light |
| --- | --- | --- |
| text on a piece, on ground; on the plate | 7.46; 6.43 | 12.41; 11.10 |
| text-2 (sentences) on ground; on the plate | 9.80; 8.19 | 8.37; 7.24 |
| muted on ground; on raised | 5.97; 4.99 | 5.66; 4.90 |

In Light the pieces have a `bandOutline` outline. The faint topics are below 4.5 on purpose and only until the first movement.

## Motion
| | Full | Reduced | Off |
| --- | --- | --- | --- |
| Opening | the title rises (450 ms), the side after it, the topics fade in (420 ms) | everything fades in, 300 ms | none |
| A drawing, the first time in view (35% of it) | its pieces grow from their left edge, words and dots fade in, from left to right; 380 ms each, about 0.9 s in all | the drawing fades in | there at once |
| Jumping to a topic | smooth scroll; from the phone's sheet and from an icon at once | at once | at once |
| Coming from an icon | the page fades in (260 ms); the others get bright in 300 ms | fade | at once |
| The bubble | grows from 96%, 180 ms | fade | none |
| The phone's sheet | rises, 420 ms | fade | none |

Only transform and opacity animate. The device's reduce-motion setting means Off.

## Access
- **One h1; every topic is an h2** in a labelled region. The side is a `nav` named `Topics`, the current one has aria-current. After a jump the focus is on the topic's heading.
- **The drawings are aria-hidden**; the line of maths and the sentences say it all.
- **Search**: a labelled field; the number of results and `Nothing about …` are announced; the arrows move from the field through the results and back; Escape clears it.
- **The icon** is a button with aria-expanded: `How your pace is calculated`. The bubble takes the focus on `Read more`; Escape closes it and the focus returns to the icon.
- The sheet holds the focus. Focus ember, 2 px, 3 px out.
- **Checked in the prototype**: 14 states at 1280, 820, 412 and 320 px, dark and light: no sideways scroll, targets at least 44 px, no errors while pressing through the paths.

## What the server sends ready-made (no maths in the page)
- **Per topic**: its id, name, sentences, whether it has an example or its waiting sentence, the example's name, its lines of maths as words, and the drawing's places as shares (0 to 1) with their words. The page only stretches them to the width it has.
- **Per info icon**: its topic, its line and its one sentence, sent with the page the icon is on, so the bubble opens at once and works offline.
- **Examples use only finished volumes and Completed stories.** Which story for Scores and Shift is chosen by the server: rounding that ends in a half first, else the one rated last.
- **The sentences follow the example**: `5.075 lies exactly between two values …` only when it does; `The two small pieces …` only when they are too narrow for their names; a story kept at 10.00 or with a negative Craft needs its own sentence.
- Covers and Characters use no real name or picture: plain shapes and the word `you meet`.

## Where the prototype differs
- **The server is imitated**: some sums and all places are worked out in the page. The app does none of this in the page.
- **The Stats page is a stand-in** so that the bubble has a place; `stats-picks.md` wins. The phone shows `13.0 pages a day` only.
- **The name in Characters** is made up. The app needs a neutral one that can never be a real character: take `Name` and `N`, or one Bobi chooses.
- **A negative Craft and a kept score** aren't drawn.
- Links lead nowhere; a snackbar says where they would lead. The browser's Back isn't wired; the address line shows what it would be.
- **Fonts are embedded** as base64. If the spoiler guard trips on random letters in them, delete the four `@font-face` lines.

## Not settled here
- **Which numbers on Home, Daily Log, Journey, Volumes, Queue, Rankings and the Story page get an icon.** The rule is 10 above; the list is made when phase 66 starts.
- A topic for the backups, more than about 18 topics, the phone in a browser tab, High contrast, Black and white, 200% zoom, the 12 painted scenes: not drawn or measured.

## Files in `how-its-calculated-prototype/`
- `how-its-calculated-prototype.html`: the prototype as one HTML file, for reference only.
- `how-its-calculated-laptop.png`, `how-its-calculated-phone.png`: the top of the page, and Scores on the phone.
- `how-its-calculated-from-stats-laptop.png`: come from an info icon, Pace on its plate.
