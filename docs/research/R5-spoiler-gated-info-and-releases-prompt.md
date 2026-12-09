# Research prompt R5: spoiler-gated companion info and a release tracker

Paste everything below the line into a new chat with the Research feature turned on. Keep the finished report in the repo under `docs/research/`.

---

I'm building a personal reading-companion web app for a long light-novel series that I'm reading slowly. The app already hides anything past my reading position: names of characters and places I haven't met, covers of books I haven't reached, chapter titles of unread books. I want to extend this into a fuller system, and to track upcoming releases. Please research both and write a report (late 2026).

**Critical rules for this research:**
- **Don't research the series' story, characters or plot, and don't name any character, place, event, volume subtitle or story title from it.** Anything like that would spoil it for me. Part A is about systems and patterns, using other products as examples.
- In Part B, **report only on sources, data formats and methods**: which sites or APIs publish release information, how reliable they are, how to fetch it. **Don't list actual titles, subtitles, contents or story names of any upcoming or unread book,** not even as an example. Plain release dates and volume numbers in a source's description are fine.
- Free tools and sources only; flag anything paid or needing a payment card, and anything whose terms forbid automated access.

## Part A: spoiler-gated companion information
1. How do existing products reveal information progressively: Kindle X-Ray, spoiler-aware fan wikis (pages "as of" a given volume or episode, spoiler tags), companion and reading apps, game codices and journals that unlock entries?
2. Data models for this: facts tagged with the position where they become safe ("revealed at volume N, chapter M"), versioned descriptions, per-fact versus per-entity gating. What works for a single user who isn't the author of the data?
3. Leaks that are easy to miss: aliases that reveal an identity, counts that reveal that something exists ("+3 more"), images, search suggestions, sorting order, URLs, page titles, cached data, related-item lists. How do products guard against them, and how do you test for them automatically?
4. Authoring: how information gets written and tagged without the reader seeing it first (the reader is also the app's owner). Workflows where someone else (or an AI research step) prepares the data into files the owner never opens.

## Part B: a release tracker
5. Free, reliable sources of release information for Japanese light novels and their official English editions: publisher pages, retailer listings, bibliographic databases and their APIs, community databases with open data. Their terms, update frequency, and accuracy.
6. Covering main volumes, extra or side volumes, short-story collections and bonus or special editions.
7. How to fetch, store and refresh such data in a small app (a scheduled Python job), handle date changes and delays, and match releases to entries already in my database.
8. Legal and courtesy points: robots.txt, terms of service, rate limits, attribution.

## What I want back
- Part A: patterns, a recommended data model, a leak checklist with automated test ideas, and an authoring workflow.
- Part B: a table of sources (coverage, access method, terms, reliability, cost) and a recommended approach.
- Sources with dates; say where sources disagree or are uncertain.
