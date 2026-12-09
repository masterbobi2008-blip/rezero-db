# Research prompt R4: habits, forecasts and recaps

Paste everything below the line into a new chat with the Research feature turned on. Keep the finished report in the repo under `docs/research/`.

---

I keep a personal reading journal web app for one long book series. I log **pages, not time**: each session is a date, a book, a first page and a last page. The app shows streaks (consecutive days with pages logged), rest days, pages per day, a calendar heatmap, a reading queue with projected finish dates, and per-chapter progress. My journey started on 1 Jul 2026, so day 365 is 30 Jun 2027. I want to improve three areas and need a well-sourced report (late 2026).

**Rules:** don't research or name any book series, characters or plot (I'm avoiding spoilers); free tools only; no time tracking (I've decided against it).

## Part 1: streaks and rest days without guilt
1. What does research say about streaks in habit apps: motivation versus anxiety, and what happens when a long streak breaks?
2. How do current apps handle it (Duolingo, StoryGraph, Bookly, Habitica, Apple Fitness, others): streak freezes and repairs, planned rest days, weekly goals instead of daily ones, "habit strength" scores, gentle messages?
3. Which of these fit a page-based reading log where some days are naturally rest days? Give formulas where they exist (for example a habit-strength score) so I can implement them exactly.

## Part 2: finish-date forecasts as a range
4. My app projects finish dates from a single pace (pages read ÷ days). How do apps and forecasting practice show uncertainty instead: ranges from rolling pace percentiles, Monte Carlo simulation over past daily pages, other methods?
5. Which method is honest and stable for one person's reading with irregular rest days, and how many days of history it needs.
6. How to present a range clearly in a UI (fan charts, "most likely / could be as late as" wording) and on a phone.

## Part 3: "Wrapped"-style recaps
7. How Spotify Wrapped, StoryGraph, Goodreads Year in Review and similar present a year or a milestone: structure, number of cards, which stats, tone, shareable images.
8. Which stats are meaningful for a pages-only reading log (no time data): personal records, longest streak, busiest month, finished books, favourites by my own ratings, chapters finished.
9. Ideas for a first-anniversary recap (day 365) and for smaller recaps (per finished book or arc).
10. Implementation notes for a React web app: generating share images in the browser for free, accessibility of story-card UIs.

## What I want back
- For each part: what works, what to avoid, and a recommended feature list for my app, ordered by value.
- Formulas and methods precise enough to implement with exact decimal maths.
- Sources with dates; say where evidence is weak or sources disagree.
