# Re:Zero DB: catalogue of professional web-app features not yet built or planned (proposals for phases 31 and up)

The most urgent gap is the platform itself: Re:Zero DB runs on .NET 9, which reached end of support on 10 Nov 2026, so moving to .NET 10 LTS comes before any new feature.\[1\]\[2\] After that, the biggest gaps compared with professional apps are a data-safety net (undo, trash, restore drills, change history), invisible engineering (logs, security headers, deploy script, tests) and fast navigation (command palette, global search, links that keep filters).

**TL;DR**
- This catalogue has 132 proposals in 20 categories. Every one is "Proposed, needs Bobi's approval". About 35 are must-haves; the rest are nice-to-have or optional.
- Do these first: upgrade to .NET 10 LTS (.NET 9 has had no security fixes since 10 Nov 2026); undo plus trash plus a tested restore; a safe deploy script; security headers with the app bound to localhost behind Tailscale Serve; structured logs; an unsaved-changes guard; a Ctrl+K command palette with global search.
- Reading-tracker ideas worth taking from comparable apps: a reading timer (Bookmory, Basmo), quotes and a per-story journal (Hardcover, Readwise), streak freezes (Duolingo), a forgiving habit-strength score (Loop), multiple goals (Hardcover) and year/all-time stats switches (Letterboxd). Phone reminders work best through ntfy, which needs no JavaScript.

## How to read this catalogue

Each item gives what it is, where professional apps do it, how it would look in Re:Zero DB, its type (NEW, or IMPROVEMENT of a planned phase), size (S = up to one session, M = about one session, L = several), priority (Must-have / Nice-to-have / Optional) and any clash with the constraints. Nothing here is assigned to a phase.

## Top 15 most valuable proposals

1. SEC-1 Upgrade to .NET 10 LTS (.NET 9 has been out of support since 10 Nov 2026).\[2\]
2. DATA-2 Soft delete and Trash, which makes FBK-1 Undo possible.
3. DATA-1 Restore drill and backup verification screen.
4. REL-3 Safe one-command deploy with automatic backup and rollback.
5. SEC-3 and SEC-4 Security headers, plus Kestrel listening only on localhost behind Tailscale Serve.
6. FRM-1 Unsaved-changes guard on forms.
7. FRM-5 Protection against edit conflicts between phone and PC.
8. NAV-1 and SRC-1 Command palette (Ctrl+K) and global search.
9. NAV-4 Filters, tabs and sort kept in the URL.
10. LOG-1 and LOG-3 Structured logging and friendly crash handling.
11. FBK-3 Branded reconnect screen ("PC unreachable").
12. A11Y-1 Non-drag reorder for the Reading Queue (WCAG 2.2).
13. A11Y-3 Score colour bands that do not rely on colour alone.
14. PHONE-1 A complete web app manifest for the home-screen icon.
15. NOTIF-1 Phone reminders and alerts through ntfy.

## Full catalogue

### 1. Navigation and menus

**NAV-1 Command palette (Ctrl+K).** Proposed, needs Bobi's approval | NEW | M | Must-have. *What:* an overlay search box that jumps to any page, story, character or location, or runs an action ("Log reading", "Push now", "Back up now"). *Seen in:* Ctrl+K is now the expected shortcut. Good palettes show recents or favourites before you type, group results by type and show each command's shortcut (SaaSFrame review of 8 SaaS palettes).\[3\] UI/UX Atlas advises fuzzy matching with recency weighting and the W3C ARIA combobox pattern.\[4\]\[5\] *In Re:Zero DB:* a MudDialog with MudAutocomplete, opened by a top-bar search icon or Ctrl+K, with groups for Pages, Side stories, Characters and Actions; it respects spoiler protection. *Constraints:* the shortcut needs a key listener. Toolbelt.Blazor.HotKeys2 (NuGet, supports .NET 8, 9 and 10, MPL-2.0) ships its own JS file, so Bobi writes no JS.\[6\] The icon button works without the shortcut.

**NAV-2 Recent items.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* the last 8 opened stories, characters or pages. *Seen in:* Notion shows recent pages in the palette's empty state.\[7\] *In Re:Zero DB:* shown in the palette before typing and as a small "Jump back in" row on Home.

**NAV-3 Pins / favourites.** Proposed, needs Bobi's approval | NEW | S | Optional. *What:* star any item or page to pin it. *Seen in:* the Tines palette opens on Recents and Favorites.\[3\] *In Re:Zero DB:* a "Pinned" section at the top of the menu and the palette.

**NAV-4 View state in the URL (deep links).** Proposed, needs Bobi's approval | IMPROVEMENT of Side Content list (Phase 6) and Rankings | M | Must-have. *What:* filters, tab, sort and search text live in the address, so Refresh, Back and phone bookmarks reopen exactly the same view. *In Re:Zero DB:* `[SupplyParameterFromQuery]` and `NavigationManager.GetUriWithQueryParameters`, in pure C#.

**NAV-5 Return to where you were.** Proposed, needs Bobi's approval | IMPROVEMENT | S | Nice-to-have. *What:* after opening a story and going Back, the list keeps its filters and scrolls to that story. *In Re:Zero DB:* builds on NAV-4, adds a "Back to list" link with a `#story-id` fragment that Blazor scrolls to.

**NAV-6 Breadcrumbs.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* "Side content > Arc group > Story" trail on detail and edit pages. *Seen in:* standard component in GOV.UK, IBM Carbon and MudBlazor (MudBreadcrumbs).

**NAV-7 Previous / next on detail pages.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* arrows that step to the next story in the current sort order. They are useful when rating several stories in one sitting.

**NAV-8 Descriptive page titles.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 22 text sweep | S | Must-have. *What:* every tab title names the page or item ("Rankings - Re:Zero DB"). When a form has errors, the title starts with "Error: ", as the GOV.UK validation pattern does.\[8\] *In Re:Zero DB:* `<PageTitle>` on every page.

**NAV-9 Real 404 and error pages.** Proposed, needs Bobi's approval | NEW | S | Must-have. *What:* a friendly "Page not found" with a search box and main links. *Seen in:* .NET 10 adds a `NotFoundPage` parameter on the Router (peug.net migration notes).\[9\] The Router's NotFound content works on .NET 9 too.

**NAV-10 Skip link and landmarks.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 22 accessibility | S | Must-have. *What:* "Skip to main content" as the first focusable element, plus header, nav and main landmarks (WCAG 2.4.1 Bypass Blocks).

### 2. Search and lists

**SRC-1 Global search results page.** Proposed, needs Bobi's approval | NEW | M | Must-have. *What:* pressing Enter in the palette opens one results page covering stories, characters, camps, locations, tags, notes and quotes, grouped with counts. Results are spoiler-filtered by reading position.

**SRC-2 Typo-tolerant, alias-aware matching.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 6 search | S | Nice-to-have. *What:* ignores case, accents and punctuation, matches stored aliases and tolerates one typo. *Seen in:* UI/UX Atlas warns that strict prefix matching frustrates the users who rely on search most.\[4\] *In Re:Zero DB:* FuzzySharp NuGet or a small Levenshtein helper in C#.

**SRC-3 Match highlighting.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* the matched text is shown in bold in results. MudBlazor's MudHighlighter does this.

**SRC-4 Saved views.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* named presets of filter, sort and columns ("Unrated in current arc", "Top 10 overall"), shown as chips above the list. *Seen in:* Notion and Airtable database views.

**SRC-5 Filter chips, result count, "Clear all".** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 6 | S | Must-have. *What:* active filters appear as removable chips with "Showing 23 of 106" and one reset button.

**SRC-6 Multi-level sort.** Proposed, needs Bobi's approval | IMPROVEMENT | S | Nice-to-have. *What:* sort by score, then the uncapped tie-break, then title; shift-click adds a second sort. MudDataGrid supports multiple sort columns.

**SRC-7 Group by.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* group a list by arc group, status, score band or tag, with collapsible headers that show count and average score.

**SRC-8 Bulk select and bulk edit.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* checkboxes, then "Add tag", "Set status", "Add to queue" or "Export selected", with Undo (FBK-1).

**SRC-9 Column chooser.** Proposed, needs Bobi's approval | NEW | M | Optional. *What:* show or hide desktop columns (rubric components, finish date, length), remembered per view.

**SRC-10 Inline quick edit.** Proposed, needs Bobi's approval | NEW | M | Optional. *What:* change status or tags straight from a row without opening the form.

**SRC-11 Export this view.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 23 "Download everything as Excel" | S | Nice-to-have. *What:* export exactly the filtered and sorted list to Excel, CSV or Markdown.

**SRC-12 Virtualised long histories.** Proposed, needs Bobi's approval | NEW | S | Optional. *What:* Blazor `<Virtualize>` for the long, growing lists (session history, sync history, audit log, logs). It is not needed for 106 stories.

### 3. Forms and data entry

**FRM-1 Unsaved-changes guard.** Proposed, needs Bobi's approval | NEW | S | Must-have. *What:* a warning before leaving a form with unsaved edits. *In Re:Zero DB:* Blazor's built-in `NavigationLock` component, with `ConfirmExternalNavigation` for closing the tab. The framework supplies the script, so Bobi writes no JS.

**FRM-2 Draft autosave.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* the add/edit form saves a draft every few seconds and offers "Restore draft?" when reopened. Drafts are never pushed to the sheet.

**FRM-3 Error summary plus inline messages.** Proposed, needs Bobi's approval | IMPROVEMENT of story form (Phase 7) and Log dialog | S | Must-have. *What:* GOV.UK pattern. A summary at the top receives focus and links each error to its field. The same wording appears beside the field. Validation runs on submit, and server-side validation always runs.\[10\]

**FRM-4 Smart defaults.** Proposed, needs Bobi's approval | IMPROVEMENT | S | Must-have. *What:* Log dialog prefills today, the current book and start page = last end page. Bobi is never asked twice for something the app already knows (WCAG 2.2 SC 3.3.7 Redundant Entry).\[11\]

**FRM-5 Edit-conflict protection.** Proposed, needs Bobi's approval | NEW | S | Must-have. *What:* if the same record is open on the phone and the PC, the second save says "Changed elsewhere: reload or overwrite" instead of silently overwriting. *In Re:Zero DB:* EF Core concurrency token (row version or UpdatedAt).

**FRM-6 Duplicate detection.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* warns about a similar side-story title or an identical session already logged that day.

**FRM-7 Phone-friendly number entry.** Proposed, needs Bobi's approval | IMPROVEMENT | S | Nice-to-have. *What:* +/- steppers and "+10 pages" chips on page fields (MudNumericField).

### 4. Feedback and states

**FBK-1 Undo instead of "Are you sure?".** Proposed, needs Bobi's approval | NEW | M | Must-have. *What:* reversible actions (delete session, remove from queue, untag) happen at once, followed by a "Session deleted - Undo" snackbar for about 10 seconds. Confirmation is kept only for irreversible actions, and the dialog names the object and the consequence.\[12\] *Seen in:* Nielsen Norman Group says not to use confirmation dialogs for routine actions; Google Drive does not confirm moving to trash but does confirm emptying it.\[12\]\[13\] *Constraints:* needs DATA-2. The automatic sheet push should wait until the undo window closes.

**FBK-2 Snackbar rules.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 16 states | S | Must-have. *What:* one MudSnackbar style. Success messages are short and disappear on their own; errors stay until dismissed and say what to do. One snackbar at a time, placed above the floating Log button on phone.

**FBK-3 Branded reconnect screen.** Proposed, needs Bobi's approval | NEW | S | Must-have. *What:* replaces the default white box with an app-styled overlay: "Reconnecting..." and then "PC unreachable - check that it is on and Tailscale is connected". *Seen in:* Microsoft Learn: give the host page an element with id `components-reconnect-modal` and Blazor toggles CSS state classes on it. .NET 9 reconnects immediately when the tab becomes visible again.\[14\] *Constraints:* styling with CSS only needs no JS. The .NET 10 template's ReconnectModal ships a framework-written .js file, which Bobi may accept or skip.\[9\]\[15\]

**FBK-4 Keep work across disconnects.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* .NET 10 can persist circuit state, so a half-filled Log dialog survives a lost connection (startdebugging.net: ".NET 10 added the option to give up on that and keep the state instead").\[14\] Needs SEC-1.

**FBK-5 Skeleton loaders.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 16 loading state | S | Nice-to-have. *What:* grey placeholder cards shaped like the real layout instead of spinners (MudSkeleton).

**FBK-6 Progress for long jobs.** Proposed, needs Bobi's approval | IMPROVEMENT | S | Nice-to-have. *What:* backup, export, pull and push show a progress bar, step text and Cancel, and keep running if Bobi leaves the page.

**FBK-7 Sync status panel.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 13 badge and Phase 15 sync history | S | Nice-to-have. *What:* clicking the Sheet badge shows last successful push, pending changes, the last error in plain English, and Retry.

### 5. Look, design and personalisation

**LOOK-1 Light and high-contrast themes.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* Dark (default), Light, High contrast or Follow device. MudThemeProvider supports dark and light palettes. Background photos would need a lighter tint per group.

**LOOK-2 Text size setting.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* 90, 100, 115 or 130 percent through a root font-size variable, similar to Apple's Dynamic Type idea.

**LOOK-3 Start page choice.** Proposed, needs Bobi's approval | NEW | S | Optional. *What:* open the app on Home, Daily Log or Side content.

**LOOK-4 In-app motion and photo switches.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 18 | S | Nice-to-have. *What:* a "Reduce motion" switch in addition to the OS setting, and "Hide background photos" to save mobile data.

**LOOK-5 Complete icon set.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 30 | S | Must-have. *What:* SVG and 32 px favicon, 180 px apple-touch-icon, 192 and 512 px manifest icons plus a maskable one, and a theme-color matching the group accent.\[16\]

**LOOK-6 Print stylesheet.** Proposed, needs Bobi's approval | NEW | S | Optional. *What:* `@media print` hides navigation and photos and prints black on white, so Rankings or a volume page can be printed or saved as PDF. CSS only.

**LOOK-7 Share cards.** Proposed, needs Bobi's approval | NEW | M | Optional. *What:* a downloadable PNG of "Your year", a top-10 ranking or a finished volume, in the style of Spotify Wrapped, Letterboxd's year in review or Basmo's quote editor. *In Re:Zero DB:* drawn server-side with SkiaSharp or ImageSharp.Drawing.

**LOOK-8 Voice and tone sheet.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 22 text sweep | S | Nice-to-have. *What:* a one-page rule set: verbs on buttons ("Log reading", not "Submit"), errors say what happened and how to fix it, sentence case, "4 Dec 2026" dates, decimal point.

### 6. Dashboards and statistics

**STAT-1 Every chart viewable as a table.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 19 chart rules | S | Must-have. *What:* a "View as table" toggle and a one-line text summary under each chart, for accessibility and exact numbers.

**STAT-2 Period switch: year / all time.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 19 Stats | S | Nice-to-have. *What:* this month, this year, any year or all time. *Seen in:* Letterboxd's "All-time" journal post says "Annual and all-time stats pages are automatically generated for all Pro and Patron members", with annual pages for each year that has ten or more diary entries.

**STAT-3 Session distributions.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* histograms of pages per session and minutes per session, plus a pages-per-hour trend. *Seen in:* StoryGraph's pace and page-count charts.\[17\]

**STAT-4 When I read.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* a day-of-week by time-of-day heatmap. It needs session start times (READ-1 or a time field).

**STAT-5 Score analytics.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* how ratings spread across the seven bands, average score by arc group and tag, and which rubric component pulls scores down most.

**STAT-6 Habit strength score.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* a 0 to 100 percent consistency score shown beside the streak, which drops only a little on a missed day. *Seen in:* Loop Habit Tracker uses an exponential moving average with a 13-day half-life for daily habits, so "a few missed days after a long streak" do not wipe progress.\[18\]

**STAT-7 Personal records.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* longest session, most pages in a day or week, longest streak, fastest volume.

**STAT-8 On this day.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* a Home card such as "1 year ago today you logged 60 pages". It only shows Bobi's own past activity, so it cannot spoil anything.

**STAT-9 Chart annotations.** Proposed, needs Bobi's approval | NEW | S | Optional. *What:* markers on timeline charts for arc completions and milestones.

### 7. Reading-tracker features

**READ-1 Reading timer.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* Start, Pause and Stop on Home. Stop opens the Log dialog with the minutes filled in. *Seen in:* Bookmory (timer with pause and resume), Basmo (timer, then pages entered at the end).\[19\]\[20\] *In Re:Zero DB:* the start time is stored in the database, so the timer survives reconnects and the phone screen turning off. The display ticks with a C# timer; no JS.

**READ-2 Paused and Dropped statuses.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* extra statuses that forecasts leave out. *Seen in:* StoryGraph and Hardcover both track did-not-finish.\[17\]\[21\] Needs two new icons with screen-reader labels.

**READ-3 Stop-point note.** Proposed, needs Bobi's approval | IMPROVEMENT of the Log dialog | S | Nice-to-have. *What:* an optional "Stopped at: chapter 3, after the scene break" note, shown on Home as "Continue from".

**READ-4 Per-story activity journal.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* an automatic timeline per story or volume: added, started, each session, finished, rated, rating changed, file attached. *Seen in:* Hardcover's journal logs progress and status changes automatically, lets the reader add notes and quotes, and keeps one progress entry per book per day.\[22\]\[23\] Built from sessions and DATA-3.

**READ-5 "What should I read next?" picker.** Proposed, needs Bobi's approval | NEW | S | Optional. *What:* a random or weighted pick of an unread side story, filtered by length, tag or arc group. *Seen in:* StoryGraph's "What are you in the mood for?".\[24\]

**READ-6 Format / edition field.** Proposed, needs Bobi's approval | NEW | S | Optional. *What:* record format (official English, other translation, Japanese, audiobook) and where the page count comes from. *Seen in:* Hardcover records edition and reading format.\[21\]

**READ-7 Chapter-level progress.** Proposed, needs Bobi's approval | NEW | L | Optional. *What:* an optional chapter list per volume so a session can be logged by chapter. It means a lot of data entry.

### 8. Notes, quotes and journaling

**NOTE-1 Quotes and highlights.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* save a quote with its volume or story, page, note and tags, with a searchable quotes list. Spoiler-gated by reading position. *Seen in:* Basmo, Bookmory (including OCR), Readwise, Hardcover journal quotes.\[19\]\[25\]\[26\]

**NOTE-2 Session journal note.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* an optional short text and a feeling chip in the Log dialog. *Seen in:* Basmo records emotions after each session.\[27\]

**NOTE-3 Written review per side story.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* review text in Markdown with a preview, shown on the detail page and optionally pushed to the sheet. *In Re:Zero DB:* the Markdig NuGet package plus HtmlSanitizer.

**NOTE-4 Resurfacing.** Proposed, needs Bobi's approval | NEW | S | Optional. *What:* a "From your notes" random quote card on Home. *Seen in:* Bookmory's random note feature, Basmo widgets that bring back saved quotes, Readwise daily review.\[19\]\[26\]

**NOTE-5 Linked notes and backlinks.** Proposed, needs Bobi's approval | IMPROVEMENT of character and location pages (Phases 26 and 27) | L | Optional. *What:* `[[Name]]` in notes becomes a link, and each character or location page shows "Mentioned in". *Seen in:* Obsidian backlinks.

**NOTE-6 Personal glossary.** Proposed, needs Bobi's approval | NEW | M | Optional. *What:* terms with Bobi's own definitions, spoiler-gated and linked from notes.

### 9. Goals, streaks and achievements

**GOAL-1 Multiple goals.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 24 pages-per-day goal | M | Nice-to-have. *What:* yearly or monthly targets for pages, volumes, side stories rated or minutes. *Seen in:* Hardcover supports multiple date-based goals by pages or books.\[21\]

**GOAL-2 Streak freezes and repair.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 8 streaks | S | Nice-to-have. *What:* up to 2 stored rest days that cover a missed day automatically, plus a repair when the PC was off.\[28\] *Seen in:* Duolingo says a freeze "must be purchased in advance of the day of a missed lesson", applies it silently, and has repaired learners' streaks after its own outages.\[29\]\[30\]\[31\]

**GOAL-3 Milestones and achievements.** Proposed, needs Bobi's approval | NEW | M | Optional. *What:* quiet, dated badges such as the first 1,000 pages, 10, 50 and all 106 side stories rated, each arc completed, a 30-day streak. Named without story content.

**GOAL-4 Weekly review.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* a Monday card with the week's pages, sessions, ratings added, goal status and next week's projection.

**GOAL-5 Streak-at-risk indicator.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* after a chosen hour with nothing logged, Home shows "Streak at risk" and NOTIF-1 can send a push. *Seen in:* Duolingo's end-of-day streak reminder.\[30\]

### 10. Notifications and reminders

**NOTIF-1 Phone push through ntfy.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* the app sends a plain C# HttpClient POST for a daily reading reminder, streak at risk, backup failed or sheet push failing. *Seen in:* ntfy is an open-source pub-sub service that sends "push notifications to your phone or desktop via scripts... using simple HTTP PUT or POST requests", with Android and iOS apps, hosted or self-hosted.\[32\]\[33\] *Constraints:* no JS. Use a long random topic or an access token, because anyone who learns an open topic can read or post to it. Instant push on iOS relays through ntfy.sh even when self-hosting.\[34\] Reminders only arrive when the PC is on.

**NOTIF-2 Email summary.** Proposed, needs Bobi's approval | NEW | M | Optional. *What:* a weekly summary email via MailKit and an SMTP account. Needs an outside mail account.

**NOTIF-3 Browser Web Push.** Proposed, needs Bobi's approval | NEW | L | Optional. *What:* standard web notifications. *Constraints:* Microsoft Learn: receiving and displaying a push "is implemented in the service worker JavaScript (JS) file".\[35\] iOS supports it only for home-screen web apps from iOS 16.4, and WebKit's Declarative Web Push (iOS 18.4) drops the service worker on Apple devices only.\[36\]\[37\]\[38\] It clashes with the no-JS rule, so NOTIF-1 is the better choice.

**NOTIF-4 In-app notification centre.** Proposed, needs Bobi's approval | NEW | M | Optional. *What:* a bell listing system events (backup done, push failed, what's new).

### 11. Help, onboarding and documentation

**HELP-1 Keyboard shortcuts and cheat sheet.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* "?" opens the list: Ctrl+K palette, L log, N new entry, / search. Shortcuts never fire while typing in a field. Uses HotKeys2, as in NAV-1.

**HELP-2 "What's new" page.** Proposed, needs Bobi's approval | NEW | S | Must-have. *What:* release notes for each phase inside the app, with a "New" dot on the gear menu after an update. Fed by REL-2.

**HELP-3 About and system info.** Proposed, needs Bobi's approval | NEW | S | Must-have. *What:* version, build date, .NET version, database size and row counts, data and backup folders, last good backup, sheet link and photo credits.

**HELP-4 Contextual help.** Proposed, needs Bobi's approval | IMPROVEMENT | S | Nice-to-have. *What:* info icons beside rubric fields, forecast numbers and streak rules, always in the same place (WCAG 2.2 SC 3.2.6 Consistent Help), linking to "How it's calculated".

**HELP-5 Runbook and developer docs.** Proposed, needs Bobi's approval | NEW | S | Must-have. *What:* README, "How to restore", "How to move to a new PC", "How to replace the Google key", and architecture notes for future Claude Code sessions.

**HELP-6 First-run setup.** Proposed, needs Bobi's approval | NEW | S | Optional. *What:* a guided checklist for an empty database. It only matters for disaster recovery or a new PC.

### 12. Accessibility (beyond Phase 22)

**A11Y-1 Reorder without dragging.** Proposed, needs Bobi's approval | IMPROVEMENT of Reading Queue (Phase 11) | S | Must-have. *What:* "Move up", "Move down" and "Move to top" buttons. WCAG 2.2 SC 2.5.7 Dragging Movements (AA) requires a single-pointer alternative to every drag.\[39\]

**A11Y-2 Focus never hidden.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 22 | S | Must-have. *What:* the sticky header, sticky column headers, sticky first column and floating Log button must not cover the focused element (SC 2.4.11, AA).\[39\] Fixed with CSS `scroll-padding`.

**A11Y-3 Score bands not colour-only.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 17 | S | Must-have. *What:* MedlinePlus Genetics (NIH) says red-green colour vision deficiency is the most common form, affecting about 1 in 12 men and 1 in 200 women of Northern European ancestry, so a red-to-green scale is risky. Always show the number and band name as well, and check the seven colours in a colour-blindness simulator (WCAG 1.4.1 Use of Color).

**A11Y-4 Live announcements.** Proposed, needs Bobi's approval | IMPROVEMENT | S | Nice-to-have. *What:* screen readers announce snackbars, the live score preview and "Saved" (polite aria-live regions).

**A11Y-5 Reflow and zoom checks.** Approved (D14), built in phase 30 | IMPROVEMENT of Phase 22 walkthrough | S | Nice-to-have. *What:* test every page at 320 px width and 200 percent zoom (WCAG 1.4.10).

**A11Y-6 Accessible sign-in.** Proposed, needs Bobi's approval | NEW (only with SEC-2) | S | Must-have if SEC-2 is approved. *What:* allow password managers and paste, no puzzles. Passkeys qualify (SC 3.3.8).

### 13. Phone and PWA

**PHONE-1 Complete web app manifest.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 30 | S | Must-have. *What:* name, short_name, 192 and 512 px icons, start_url, `display: standalone`, theme and background colours.\[40\] *Seen in:* Chrome dropped the service-worker requirement for installing from the menu "since version 108 on mobile".\[41\] WebKit treats a manifest with display standalone as a Home Screen web app and has read manifest icons since iOS 15.4.\[42\] No JS needed.

**PHONE-2 Home-screen shortcuts.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* manifest `shortcuts`, so long-pressing the icon on Android offers "Log reading" (opening `/log`) and "Daily Log". Android only.

**PHONE-3 Safe areas and standalone polish.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* `env(safe-area-inset-*)` padding so the notch and home bar never cover the top bar or the floating Log button.

**PHONE-4 Offline "PC is asleep" page.** Proposed, needs Bobi's approval | NEW | M | Optional. *What:* a custom page shown when the PC is off. *Constraints:* this needs a JavaScript service worker. WebEssentials.AspNetCore.PWA generates one, but its last release was 31 Jan 2024 and it targets MVC tag helpers, so Blazor compatibility is unverified.\[43\]\[44\] The alternative is to accept Chrome's default offline page.\[45\]

**PHONE-5 Bottom navigation bar.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 19 phone menu | M | Optional. *What:* Home, Log, Side content, Stats and More as a bottom bar, following the Material navigation bar and Apple tab bar pattern.

### 14. Security and privacy

**SEC-1 Upgrade to .NET 10 LTS.** Proposed, needs Bobi's approval | IMPROVEMENT (platform) | M | Must-have. *What:* the Microsoft .NET Blog says .NET 9 reached end of support on 10 Nov 2026, with "no additional security updates", and .NET 10 is supported until 14 Nov 2028.\[1\]\[46\] The upgrade also unlocks NotFoundPage, ReconnectModal, circuit state persistence and passkeys. *Constraints:* the upgrade includes a database provider switch and a full test run. bitfoundation/bitplatform issue #13302 reports that "Pomelo has not shipped an EF Core 10 provider" and calls Oracle's MySql.EntityFrameworkCore 10.0.x "the only maintained MySQL provider for EF Core 10 today"; another option is the MIT-licensed fork Microting.EntityFrameworkCore.MySql 10.0.12. MudBlazor is not a blocker: its README lists the 9.x line with "Full Support" for .NET 10 (latest v9.14.0, 16 Nov 2026).

**SEC-2 Lightweight sign-in.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* a passkey or PIN, with a long-lived cookie per device and "Sign out all devices". Tailscale already limits who can reach the app; this protects against an unlocked device or a Serve setting mistake. *Seen in:* .NET 10 Identity has passkeys built into the Blazor Web App template (Microsoft Learn).\[47\] *Constraints:* the template's passkey UI uses a framework-supplied `PasskeySubmit.razor.js`.\[47\] A PIN with cookie authentication is pure C#.

**SEC-3 Security headers.** Proposed, needs Bobi's approval | NEW | S | Must-have. *What:* a Content-Security-Policy (frame-ancestors only works as a header, per Microsoft Learn), X-Content-Type-Options: nosniff, Referrer-Policy and Permissions-Policy, the Server header removed, and HSTS through `UseHsts`.\[48\]\[49\] ASP.NET Core does not add these by default (Offensive360).\[50\] Check that MudBlazor's inline styles still work under the policy.

**SEC-4 Listen only on localhost.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 30 | S | Must-have. *What:* bind Kestrel to 127.0.0.1 so Tailscale Serve is the only way in from the network. Add a Windows Firewall rule, a Tailscale access rule limited to Bobi's devices, and never use Funnel.

**SEC-5 Secrets out of the code.** Proposed, needs Bobi's approval | NEW | S | Must-have. *What:* keep the Google service-account JSON and the database password in user-secrets during development and in an access-restricted or Windows DPAPI-protected file in production. Never put them in Git or unencrypted backups. Document how to replace the key.

**SEC-6 Vulnerable package scan.** Proposed, needs Bobi's approval | NEW | S | Must-have. *What:* `dotnet list package --vulnerable --include-transitive` in CI, Dependabot alerts and a monthly update day.

**SEC-7 Upload hardening.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 20 attachments | S | Must-have. *What:* check the extension and file signature, give stored files random names outside wwwroot, serve them with Content-Disposition and nosniff, and apply the 100 MB limit to the upload endpoint only.

**SEC-8 No third-party requests.** Proposed, needs Bobi's approval | IMPROVEMENT | S | Nice-to-have. *What:* self-host the fonts and icons, use no CDN or analytics, and add a privacy note listing what leaves the PC (only Google Sheets).

**SEC-9 Rate limiting.** Proposed, needs Bobi's approval | NEW | S | Optional. *What:* ASP.NET Core's built-in rate limiter on sign-in and upload endpoints. Only useful together with SEC-2.

### 15. Reliability, backups and data safety

**DATA-1 Restore drill and backup screen.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 23 | M | Must-have. *What:* Settings > Backups lists each backup with date and size. "Verify" restores it into a scratch database and runs DATA-4 checks. The restore steps are written down and a monthly reminder prompts a drill. A real restore needs a typed confirmation.

**DATA-2 Soft delete and Trash.** Proposed, needs Bobi's approval | NEW | M | Must-have. *What:* deleted items stay in Trash for 30 days with a Restore button. *Seen in:* the EF Core pattern of a SaveChangesInterceptor that turns a delete into an update, combined with a global query filter, and `IgnoreQueryFilters` to restore. EF Core 10 adds named filters.\[51\]\[52\] The sheet mirror treats trashed items as deleted.

**DATA-3 Change history.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* an audit table recording every change with old value, new value, time and device. Each story gets a "History" tab (for example, how its score changed over time) and single fields can be reverted. Done with a SaveChangesInterceptor (Milan Jovanovic's EF Core audit pattern).\[53\]

**DATA-4 Integrity check page.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* runs on demand and nightly. It finds orphan rows, stored scores that differ from a recalculation, missing files and covers, overlapping sessions and sheet-versus-database differences, with "Fix" links.

**DATA-5 Backup health alerts.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 23 | S | Must-have. *What:* check each backup (size above zero, checksum, test load), show "Last good backup: 3 Dec 2026", and push an alert on failure.

**DATA-6 Automatic backup before migrations.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 23 | S | Must-have. *What:* every schema change or deploy takes a fresh backup first.

**DATA-7 Resilient sheet sync.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 13 | S | Nice-to-have. *What:* retries with exponential backoff and a stored outbox, so pushes that fail while the internet is down go out later. Uses Microsoft.Extensions.Http.Resilience (Polly).

### 16. Performance

**PERF-1 Thumbnails and WebP.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* generate 2 or 3 WebP sizes of covers and background photos on upload (SixLabors.ImageSharp), and use `loading="lazy"` plus width and height on images. Saves mobile data.

**PERF-2 Asset compression and caching.** Proposed, needs Bobi's approval | IMPROVEMENT | S | Nice-to-have. *What:* .NET 9 `MapStaticAssets` (fingerprinted, pre-compressed files) and long cache lifetimes for photos.

**PERF-3 Index and query review.** Proposed, needs Bobi's approval | IMPROVEMENT | S | Nice-to-have. *What:* indexes on session date, status and arc, AsNoTracking on read-only pages, and a log entry for any query slower than 200 ms.

**PERF-4 Cache computed stats.** Proposed, needs Bobi's approval | NEW | S | Optional. *What:* cache the journey and stats calculations (HybridCache) and clear the cache on save.

**PERF-5 Speed budget.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 22 speed testing | S | Optional. *What:* a written target (Home usable within 2 seconds on mobile data), checked with Lighthouse after each visual phase.

### 17. Logging and monitoring

**LOG-1 Structured logging.** Proposed, needs Bobi's approval | NEW | S | Must-have. *What:* Serilog writing daily rolling files kept for 30 days, with request logging and sheet-sync events.

**LOG-2 In-app log viewer.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* Settings > Diagnostics shows recent entries, filterable by level and text, with a copy button.

**LOG-3 Friendly crash handling.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 16 error state | S | Must-have. *What:* an `ErrorBoundary` around each page: "Something went wrong on this page - your data is safe", an error ID that matches the log entry, and Reload.

**LOG-4 Health checks and status page.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* `/health` (built-in AddHealthChecks) checks the database, free disk space, backup age, Google credentials and the files folder, and the results are shown on a Status page.

### 18. Testing and quality

**TEST-1 bUnit component tests.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* tests for the Log dialog, score preview, filters and status icons.

**TEST-2 Playwright end-to-end smoke tests.** Approved (D12 S2), built in phase 30 | NEW | M | Nice-to-have. *What:* C# Playwright scripts that log a session, add a story and check the dashboard, at both phone and desktop sizes. The sheet is faked in tests.

**TEST-3 Automated accessibility scans.** Approved (D12 S2), built in phase 30 | NEW | S | Nice-to-have. *What:* Deque.AxeCore.Playwright (NuGet 4.14.0, "automated accessibility testing via axe for tests written with Microsoft Playwright .NET") on every page, including the WCAG 2.2 AA rules.\[54\]\[55\]

**TEST-4 Visual regression.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 22 before/after screenshots | M | Optional. *What:* Playwright screenshot comparisons of key pages that flag any unintended visual change.

**TEST-5 Real MySQL integration tests.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* run tests against real MySQL to catch provider-specific behaviour. *Constraints:* Testcontainers needs Docker Desktop. The alternative is a dedicated test database on the local MySQL.

**TEST-6 Analyzers and formatting.** Proposed, needs Bobi's approval | NEW | S | Must-have. *What:* nullable checks, warnings treated as errors, the latest .NET analyzers, `.editorconfig` and a `dotnet format` check.

### 19. Build, release and versioning

**REL-1 Git and GitHub Actions CI.** Proposed, needs Bobi's approval | NEW | M | Nice-to-have. *What:* a private repository where every push builds and runs the tests on GitHub's runners. The cloud is used only for building, and no data is uploaded.

**REL-2 Versioning and changelog.** Proposed, needs Bobi's approval | NEW | S | Must-have. *What:* a version per phase (for example 1.31.0), shown in About, a CHANGELOG.md in "Keep a Changelog" format, and a git tag per phase.

**REL-3 Safe one-command deploy.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 30 | M | Must-have. *What:* one PowerShell script that backs up, publishes, stops the service, migrates, starts it, runs the health check, and rolls back to the previous build if the check fails.

**REL-4 Feature flags.** Proposed, needs Bobi's approval | NEW | S | Optional. *What:* switches that hide half-finished features.

### 20. Import, export and integrations

**IO-1 Full JSON export.** Proposed, needs Bobi's approval | IMPROVEMENT of Phase 23 | S | Nice-to-have. *What:* a versioned JSON file containing everything, readable without MySQL.

**IO-2 CSV and Markdown exports.** Proposed, needs Bobi's approval | NEW | S | Nice-to-have. *What:* one CSV per table, and notes, reviews and quotes as Markdown files that Obsidian can open. *Seen in:* Loop Habit Tracker exports CSV and SQLite.\[56\]

**IO-3 Import with preview.** Proposed, needs Bobi's approval | NEW | M | Optional. *What:* CSV import of stories or sessions with a dry-run comparison, reusing the existing Pull-preview pattern.

**IO-4 Read-only local API.** Proposed, needs Bobi's approval | NEW | M | Optional. *What:* token-protected endpoints such as `GET /api/current` and `/api/stats` for personal scripts.

**IO-5 Calendar feed.** Proposed, needs Bobi's approval | NEW | S | Optional. *What:* an .ics feed of projected finish dates that the phone calendar can subscribe to. It only refreshes while the PC is on.

## Previously considered (not picked yet)

Spoiler guard, rubric what-if lab, side-by-side comparison, reread tracking, library/wishlist, anime/manga mapping. Also on the later list: extra photos per group with "change photo", and a Covers grid toggle on Side content.

## Summary table

Size: S, M, L. Type: NEW or IMP (improvement).

| ID | Name | Category | Type | Size | Priority |
|---|---|---|---|---|---|
| NAV-1 | Command palette | Navigation | NEW | M | Must |
| NAV-2 | Recent items | Navigation | NEW | S | Nice |
| NAV-3 | Pins / favourites | Navigation | NEW | S | Optional |
| NAV-4 | View state in URL | Navigation | IMP | M | Must |
| NAV-5 | Return to where you were | Navigation | IMP | S | Nice |
| NAV-6 | Breadcrumbs | Navigation | NEW | S | Nice |
| NAV-7 | Previous / next | Navigation | NEW | S | Nice |
| NAV-8 | Page titles | Navigation | IMP | S | Must |
| NAV-9 | 404 and error pages | Navigation | NEW | S | Must |
| NAV-10 | Skip link, landmarks | Navigation | IMP | S | Must |
| SRC-1 | Global search page | Search | NEW | M | Must |
| SRC-2 | Fuzzy, alias matching | Search | IMP | S | Nice |
| SRC-3 | Match highlighting | Search | NEW | S | Nice |
| SRC-4 | Saved views | Lists | NEW | M | Nice |
| SRC-5 | Filter chips and count | Lists | IMP | S | Must |
| SRC-6 | Multi-level sort | Lists | IMP | S | Nice |
| SRC-7 | Group by | Lists | NEW | M | Nice |
| SRC-8 | Bulk edit | Lists | NEW | M | Nice |
| SRC-9 | Column chooser | Lists | NEW | M | Optional |
| SRC-10 | Inline quick edit | Lists | NEW | M | Optional |
| SRC-11 | Export this view | Lists | IMP | S | Nice |
| SRC-12 | Virtualised histories | Lists | NEW | S | Optional |
| FRM-1 | Unsaved-changes guard | Forms | NEW | S | Must |
| FRM-2 | Draft autosave | Forms | NEW | M | Nice |
| FRM-3 | Error summary | Forms | IMP | S | Must |
| FRM-4 | Smart defaults | Forms | IMP | S | Must |
| FRM-5 | Edit-conflict protection | Forms | NEW | S | Must |
| FRM-6 | Duplicate detection | Forms | NEW | S | Nice |
| FRM-7 | Number steppers | Forms | IMP | S | Nice |
| FBK-1 | Undo instead of confirm | Feedback | NEW | M | Must |
| FBK-2 | Snackbar rules | Feedback | IMP | S | Must |
| FBK-3 | Branded reconnect screen | Feedback | NEW | S | Must |
| FBK-4 | Keep work across disconnects | Feedback | NEW | M | Nice |
| FBK-5 | Skeleton loaders | Feedback | IMP | S | Nice |
| FBK-6 | Progress for long jobs | Feedback | IMP | S | Nice |
| FBK-7 | Sync status panel | Feedback | IMP | S | Nice |
| LOOK-1 | Light / high-contrast themes | Look | NEW | M | Nice |
| LOOK-2 | Text size | Look | NEW | S | Nice |
| LOOK-3 | Start page | Look | NEW | S | Optional |
| LOOK-4 | Motion and photo switches | Look | IMP | S | Nice |
| LOOK-5 | Complete icon set | Look | IMP | S | Must |
| LOOK-6 | Print stylesheet | Look | NEW | S | Optional |
| LOOK-7 | Share cards | Look | NEW | M | Optional |
| LOOK-8 | Voice and tone sheet | Look | IMP | S | Nice |
| STAT-1 | Charts as tables | Stats | IMP | S | Must |
| STAT-2 | Year / all-time switch | Stats | IMP | S | Nice |
| STAT-3 | Session distributions | Stats | NEW | S | Nice |
| STAT-4 | When I read | Stats | NEW | S | Nice |
| STAT-5 | Score analytics | Stats | NEW | M | Nice |
| STAT-6 | Habit strength | Stats | NEW | S | Nice |
| STAT-7 | Personal records | Stats | NEW | S | Nice |
| STAT-8 | On this day | Stats | NEW | S | Nice |
| STAT-9 | Chart annotations | Stats | NEW | S | Optional |
| READ-1 | Reading timer | Reading | NEW | M | Nice |
| READ-2 | Paused / Dropped | Reading | NEW | S | Nice |
| READ-3 | Stop-point note | Reading | IMP | S | Nice |
| READ-4 | Activity journal | Reading | NEW | M | Nice |
| READ-5 | What next picker | Reading | NEW | S | Optional |
| READ-6 | Format / edition | Reading | NEW | S | Optional |
| READ-7 | Chapter progress | Reading | NEW | L | Optional |
| NOTE-1 | Quotes and highlights | Notes | NEW | M | Nice |
| NOTE-2 | Session journal note | Notes | NEW | S | Nice |
| NOTE-3 | Written reviews | Notes | NEW | M | Nice |
| NOTE-4 | Resurfacing | Notes | NEW | S | Optional |
| NOTE-5 | Backlinks | Notes | IMP | L | Optional |
| NOTE-6 | Glossary | Notes | NEW | M | Optional |
| GOAL-1 | Multiple goals | Goals | IMP | M | Nice |
| GOAL-2 | Streak freezes, repair | Goals | IMP | S | Nice |
| GOAL-3 | Milestones | Goals | NEW | M | Optional |
| GOAL-4 | Weekly review | Goals | NEW | S | Nice |
| GOAL-5 | Streak at risk | Goals | NEW | S | Nice |
| NOTIF-1 | ntfy phone push | Notifications | NEW | M | Nice |
| NOTIF-2 | Email summary | Notifications | NEW | M | Optional |
| NOTIF-3 | Browser Web Push | Notifications | NEW | L | Optional |
| NOTIF-4 | Notification centre | Notifications | NEW | M | Optional |
| HELP-1 | Shortcuts and cheat sheet | Help | NEW | M | Nice |
| HELP-2 | What's new | Help | NEW | S | Must |
| HELP-3 | About / system info | Help | NEW | S | Must |
| HELP-4 | Contextual help | Help | IMP | S | Nice |
| HELP-5 | Runbook and docs | Help | NEW | S | Must |
| HELP-6 | First-run setup | Help | NEW | S | Optional |
| A11Y-1 | Reorder without drag | Accessibility | IMP | S | Must |
| A11Y-2 | Focus never hidden | Accessibility | IMP | S | Must |
| A11Y-3 | Bands not colour-only | Accessibility | IMP | S | Must |
| A11Y-4 | Live announcements | Accessibility | IMP | S | Nice |
| A11Y-5 | Reflow and zoom | Accessibility | IMP | S | Nice |
| A11Y-6 | Accessible sign-in | Accessibility | NEW | S | Must if SEC-2 |
| PHONE-1 | Web app manifest | Phone | IMP | S | Must |
| PHONE-2 | Home-screen shortcuts | Phone | NEW | S | Nice |
| PHONE-3 | Safe areas | Phone | NEW | S | Nice |
| PHONE-4 | Offline page | Phone | NEW | M | Optional |
| PHONE-5 | Bottom nav bar | Phone | IMP | M | Optional |
| SEC-1 | .NET 10 LTS upgrade | Security | IMP | M | Must |
| SEC-2 | Sign-in (passkey / PIN) | Security | NEW | M | Nice |
| SEC-3 | Security headers | Security | NEW | S | Must |
| SEC-4 | Localhost binding | Security | IMP | S | Must |
| SEC-5 | Secrets management | Security | NEW | S | Must |
| SEC-6 | Vulnerable package scan | Security | NEW | S | Must |
| SEC-7 | Upload hardening | Security | IMP | S | Must |
| SEC-8 | No third-party requests | Privacy | IMP | S | Nice |
| SEC-9 | Rate limiting | Security | NEW | S | Optional |
| DATA-1 | Restore drill | Data safety | IMP | M | Must |
| DATA-2 | Soft delete and Trash | Data safety | NEW | M | Must |
| DATA-3 | Change history | Data safety | NEW | M | Nice |
| DATA-4 | Integrity checks | Data safety | NEW | M | Nice |
| DATA-5 | Backup health alerts | Data safety | IMP | S | Must |
| DATA-6 | Backup before migrations | Data safety | IMP | S | Must |
| DATA-7 | Resilient sheet sync | Data safety | IMP | S | Nice |
| PERF-1 | Thumbnails, WebP | Performance | NEW | M | Nice |
| PERF-2 | Compression, caching | Performance | IMP | S | Nice |
| PERF-3 | Index review | Performance | IMP | S | Nice |
| PERF-4 | Cache stats | Performance | NEW | S | Optional |
| PERF-5 | Speed budget | Performance | IMP | S | Optional |
| LOG-1 | Serilog logging | Logging | NEW | S | Must |
| LOG-2 | Log viewer | Logging | NEW | M | Nice |
| LOG-3 | Crash handling | Logging | IMP | S | Must |
| LOG-4 | Health checks, status | Logging | NEW | S | Nice |
| TEST-1 | bUnit tests | Testing | NEW | M | Nice |
| TEST-2 | Playwright E2E | Testing | NEW | M | Nice |
| TEST-3 | axe scans | Testing | NEW | S | Nice |
| TEST-4 | Visual regression | Testing | IMP | M | Optional |
| TEST-5 | Real MySQL tests | Testing | NEW | M | Nice |
| TEST-6 | Analyzers, formatting | Testing | NEW | S | Must |
| REL-1 | Git + CI | Release | NEW | M | Nice |
| REL-2 | Versioning, changelog | Release | NEW | S | Must |
| REL-3 | Safe deploy script | Release | IMP | M | Must |
| REL-4 | Feature flags | Release | NEW | S | Optional |
| IO-1 | JSON export | Import/export | IMP | S | Nice |
| IO-2 | CSV / Markdown export | Import/export | NEW | S | Nice |
| IO-3 | Import with preview | Import/export | NEW | M | Optional |
| IO-4 | Local read-only API | Integrations | NEW | M | Optional |
| IO-5 | Calendar feed | Integrations | NEW | S | Optional |

## Candidate grouping into phases 31 and up (suggestion only, nothing decided)

- 31 Platform: SEC-1, REL-2, REL-3, DATA-6, TEST-6.
- 32 Safety net: DATA-2, FBK-1, FBK-2, DATA-1, DATA-5.
- 33 Hardening: SEC-3 to SEC-7, LOG-1, LOG-3, LOG-4.
- 34 Forms: FRM-1, FRM-3, FRM-4, FRM-5, FRM-6, FBK-3.
- 35 Navigation: NAV-1, SRC-1, SRC-2, SRC-3, NAV-2, NAV-8, NAV-9, NAV-10.
- 36 Lists: NAV-4, NAV-5, SRC-4 to SRC-8, SRC-11.
- 37 WCAG 2.2 pass: A11Y-1 to A11Y-5, STAT-1.
- 38 Tests and CI: TEST-1 to TEST-3, REL-1, SEC-6.
- 39 Phone: PHONE-1 to PHONE-3, LOOK-5, NOTIF-1, GOAL-5.
- 40 Reading tools: READ-1 to READ-4.
- 41 Notes: NOTE-1 to NOTE-4.
- 42 Goals: GOAL-1 to GOAL-4, STAT-6.
- 43 Stats: STAT-2 to STAT-5, STAT-7 to STAT-9.
- 44 Personalisation and help: LOOK-1 to LOOK-4, HELP-1 to HELP-5.
- 45 Data tools: DATA-3, DATA-4, DATA-7, IO-1, IO-2, LOG-2.
- Remaining optional items go to a backlog.

## Caveats

- Sources are named next to each item. Feature descriptions for StoryGraph, Bookmory and Basmo come partly from app-store listings and review sites rather than official documentation.
- How iOS handles manifest shortcuts was not checked; check it before approving PHONE-2. The EF Core 10 provider status (Pomelo has not shipped one, per bitfoundation/bitplatform issue #13302) comes from a GitHub issue, so check it again when starting SEC-1.
- Claims that Chrome's automatic install prompt now works without a service worker come from third-party sites only. Phase 30's plan (manual "Add to Home Screen") is unaffected.
- Several libraries named here (HotKeys2, the .NET 10 reconnect and passkey templates, WebEssentials.AspNetCore.PWA) contain JavaScript written by their authors, not by Bobi.\[57\] Whether that fits the "no hand-written JS" rule is Bobi's call for each item.

## Sources

1. [.NET 8 and .NET 9 will reach End of Support on November 10, 2026 - .NET Blog](https://devblogs.microsoft.com/dotnet/dotnet-8-9-end-of-support/)
2. [.NET 9 End of Support: 10 November 2026, Same Day as ...](https://www.osseva.io/eol/dotnet-9)
3. [Command Palette UX: 8 Real SaaS Examples - SaaSFrame Blog](https://www.saasframe.io/blog/saas-search-modal-ux-examples)
4. [Command & Control Patterns (Menus, Toolbars, Command Palette) · UI/UX Atlas](https://uiuxatlas.com/lessons/interaction-design/command-and-control-patterns/)
5. [How to Design a Command Palette Users Will Reach For](https://137foundry.com/articles/command-palette-interface-users-actually-reach-for)
6. [Toolbelt.Blazor.HotKeys2 6.0.1 on NuGet - Libraries.io - security & maintenance data for open source software](https://libraries.io/nuget/Toolbelt.Blazor.HotKeys2)
7. [notesage/docs/research/command-palette-patterns.md at main · PeterBlenessy/notesage · GitHub](https://github.com/PeterBlenessy/notesage/blob/main/docs/research/command-palette-patterns.md)
8. [Error summary](https://design-system.service.gov.uk/components/error-summary)
9. [Blazor Server Migration to .NET 10: Lessons Learned](https://www.peug.net/en/blazor-server-migration-net-10/)
10. [Form Errors That Name the Problem and the Fix](https://windware.dev/blog/form-errors-that-name-the-problem-and-the-fix/)
11. [WCAG 2.2: the 9 new success criteria explained with examples](https://a11y-resources.com/en/wcag-2-2/)
12. [Undo vs Confirmation Dialogs: When to Use Each in UX](https://www.exodeui.com/learn/undo-instead-of-confirmation-dialogs/)
13. [trust-and-recovery](https://skills.cat/skills/bfmcneill/agi-marketplace/trust-and-recovery)
14. [Fix: Attempting to reconnect to the server after a Blazor Server circuit disconnects - Start Debugging](https://startdebugging.net/2026/08/fix-attempting-to-reconnect-to-the-server-after-a-blazor-circuit-disconnects/)
15. [aspnetcore 10.0](https://learn.microsoft.com/en-us/aspnet/core/release-notes/aspnetcore-10.0?view=aspnetcore-9)
16. [Make Your Site Installable: The Web App Manifest](https://www.devtools.tools/blog/make-your-site-installable-pwa-manifest)
17. [The StoryGraph - Independent Mood-Based Book Tracking - Liuhuo Stack](https://stack.liuhuo.org/en/discover/thestorygraph)
18. [Loop Habit Tracker Review 2026: Free, Fast, Solo](https://stellarhabit.com/blog/loop-habit-tracker-review)
19. [Bookmory - Reading Tracker, Notes & Goal Manager](https://bookmory.net/)
20. [Basmo - Free Productivity App for iPhone - iPa4Fun](https://www.ipa4fun.com/apps/com.underline.booktracker/)
21. [Goodreads vs. Hardcover: Which is Right for You? - Hardcover Blog](https://hardcover.app/blog/goodreads-vs-hardcover)
22. [Changelog](https://roadmap.hardcover.app/changelog)
23. [Reader's Journey](https://roadmap.hardcover.app/feature-requests/posts/reader-s-journey)
24. [A Spotlight on The StoryGraph](https://authornews.penguinrandomhouse.com/a-spotlight-on-the-storygraph/)
25. [Hardcover Alternative with Spine Scanning](https://theshelflifeapp.com/alternatives/hardcover/)
26. [Basmo.Reading Tracker,Book Log App - App Store](https://apps.apple.com/us/app/basmo-reading-tracker-book-log/id1542456934)
27. [Goodreads vs StoryGraph vs Bookly vs Basmo: 2026 Comparison](https://bestbooktracker.com/goodreads-vs-storygraph-vs-bookly-vs-basmo)
28. [Duolingo Streak Guide: Freeze, Repair, Shield and Losing It](https://myspanishtravels.com/duolingo-streak/)
29. [Help Center - What is a streak?](https://www.duolingo.com/help/what-is-a-streak)
30. [Duolingo Streaks: How the Mechanic Drives 2x Daily Retention](https://duolingo.deconstructoroffun.com/mechanics/streaks)
31. [protecting streaks from site issues](https://blog.duolingo.com/protecting-streaks-from-site-issues)
32. [Ntfy — Self-hosted push notification server for all your services](https://akashrajpurohit.com/blog/selfhost-ntfy-for-push-notifications/)
33. [ntfy](https://docs.ntfy.sh/)
34. [ntfy Setup: Self-Hosted Push Notifications](https://budgethomelab.com/guides/ntfy-self-hosted-push-notifications/)
35. [Push notifications for ASP.NET Core Blazor Progressive Web Applications (PWAs)](https://learn.microsoft.com/en-us/aspnet/core/blazor/progressive-web-app/push-notifications?view=aspnetcore-10.0)
36. [PWA on iPhone in 2026: What Works and What Doesn't](https://znovastudio.com/insights/pwa-iphone-capabilities)
37. [Safari 18.4 release brings major web platform enhancements](https://ppc.land/safari-18-4-release-brings-major-web-platform-enhancements/)
38. [Web Push on iOS & Safari: Requirements, Limits, Debugging - Progressive Web Apps](https://progressivewebapps.com/background/ios-web-push/)
39. [What's New in WCAG 2.2: the 9 new success criteria](https://www.wcag22aa.org/new-criteria/)
40. [What does it take to be installable? | web.dev](https://web.dev/articles/install-criteria)
41. [Revisiting Chrome's installability criteria | Blog | Chrome for Developers](https://developer.chrome.com/blog/update-install-criteria)
42. [Web Push for Web Apps on iOS and iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
43. [NuGet Gallery](https://feed.nuget.org/packages/WebEssentials.AspNetCore.PWA/1.0.42)
44. [WebEssentials.AspNetCore.PWA 1.0.25](https://www.nuget.org/packages/WebEssentials.AspNetCore.PWA/1.0.25)
45. [Installability criteria](https://openpwa.net/reference/installation/installability-criteria/)
46. [.NET 8 and 9 Support Ends November 10: Upgrade to .NET 10](https://windowsforum.com/news/net-8-and-9-support-ends-november-10-upgrade-to-net-10.445668/)
47. [Enable Web Authentication API (WebAuthn) passkeys](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/passkeys/?view=aspnetcore-10.0)
48. [AspNetCore.Docs/aspnetcore/blazor/security/content-security-policy.md at main · dotnet/AspNetCore.Docs · GitHub](https://github.com/dotnet/AspNetCore.Docs/blob/main/aspnetcore/blazor/security/content-security-policy.md)
49. [Enforce HTTPS in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/enforcing-ssl?view=aspnetcore-10.0)
50. [ASP.NET Core Security Best Practices 2026](https://offensive360.com/blog/aspnet-core-security-best-practices/)
51. [Soft Deletes in EF Core 10 - Interceptors, Named Filters & Cascade…](https://codewithmukesh.com/blog/soft-deletes-efcore/)
52. [EF Core Interceptors - Code it Better](https://ahedfi.github.io/ef-core-interceptors)
53. [Audit Logging With EF Core Interceptors - Complete Guide](https://milanjovanovic.tech/blog/audit-logging-ef-core)
54. [NuGet Gallery](https://www.nuget.org/packages/Deque.AxeCore.Playwright)
55. [Deque.AxeCore.Playwright - NuGet Package Security Analysis -...](https://socket.dev/nuget/package/deque.axecore.playwright)
56. [Habit Tracker App: The Fields and Rules That Survive a Miss — Newly](https://newly.app/build/habit-tracker-app)
57. [Passkeys in ASP.NET Core Identity (.NET 10): Build a Passwordless-First Web App with WebAuthn](https://www.dotnet-guide.com/tutorials/aspnet-core/passkey-first-identity/)
