# Voice and tone

One page of rules for every word the app shows (catalogue LOOK-8, built in phase 19). The app talks to one reader, plainly and warmly, like a good bookmark: short, calm, never cute. A page follows these rules when it is built; the examples are made up and generic.

## The rules

1. **Buttons say what they do, with a verb.** "Log reading", "Save changes", "Sign out", "Go to Home". Never "Submit", "OK" or "Click here". A button that leaves without saving says "Cancel"; one that cannot be undone says exactly what goes: "Delete session".
2. **Sentence case everywhere.** "Side content", "Sign in", "What's new". Capitals only for the first word and for names. No full stops on buttons, labels or headings; full sentences get one.
3. **A heading names the place.** "Reading", "Account". An empty place says what it is and what to do: a headline, one line, one button ("Your queue is empty" / "Add a story to read next." / "Add to queue").
4. **An error says what happened and what to do.** "Couldn't sign out. Try again." Not "Error 500", not "Something went wrong" alone. When the program has logged it, add its ID ("E-7K2QXM"); never the technical message. Say "couldn't" and "can't", not "failed" or "invalid". Never blame the reader.
5. **A success is short and goes by itself.** "Saved", "Session logged". Past tense, no exclamation mark, no "successfully". An action that was taken needs no thanks.
6. **Ask only before what can't be undone.** "Sign out everywhere? This signs out every device, this one too." Name the effect; the confirming button repeats the action ("Yes, sign out everywhere"), the other says "Cancel".
7. **Numbers and dates are the app's own.** A decimal point (5.08), a thousands comma (2,032), dates as "28 Nov 2026", times in Sofia's time. They always go through the one formatting module; never typed into a sentence by hand.
8. **Say "you", not "the user".** "Your reading position", not "The current reading position of the user". The greeting is the one place a name appears.
9. **Plain words, English only.** "Pages" not "pagination", "Sign in" not "authenticate". The UI is English; a title from the story is shown as the story gives it.
10. **Nothing from later volumes.** A word on screen, in a tab title, a 404 or an empty state may never hint at something the reader hasn't met. Pages for a thing are titled by their kind ("Character", "Place"), not by its name, until it is revealed. When in doubt, leave it out.

## Where the words live

| Place | Form | Example |
| --- | --- | --- |
| Tab title (NAV-8) | `Page · Re:Zero DB` | `Reading · Re:Zero DB`; a form with errors starts "Error: " |
| Page heading | Name of the page | `Settings` |
| Menu and bar | One or two words, the section's name | `Home`, `Reading`, `Side content`, `Explore`; the round button says `Log` |
| Primary button | Verb + object | `Log reading` |
| Empty state | Headline, one line, one button | `Reading arrives in a later phase` / `Your volumes, chapters and queue will live here.` / `Go to Home` |
| 404 (NAV-9) | What, why, where next | `Page not found` / `There is nothing at this address. It may be old or mistyped. Go to Home, or pick a section.` |
| Error | What happened, what to do | `Couldn't reach the server. Check your connection and try again.` |
| Success (snackbar) | Past tense, short | `Saved` |
| Loading | One word, said once | `Loading…` |
| Hint under a field | A short help, no full stop needed | `Kept on this device. It applies at once.` |

## Check before you ship a page

- Every button has a verb; none says "Submit" or "OK".
- Every error says what to do next, and none shows a technical message.
- Every empty state has a headline, one line and one button (or says why there is no button).
- The tab title follows `Page · Re:Zero DB` and has no name the reader hasn't met.
- Numbers and dates come from `web/src/format/format.ts`.
