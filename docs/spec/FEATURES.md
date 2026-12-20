# Re:Zero DB — Features

The status of all 132 features from the catalogue ("Catalogue of Proposed Professional Web-App Features", 5 Dec 2026, frozen in `docs/archive/CATALOGUE.md` with the full description of each). This file records what Bobi decided. Phase numbers point to ROADMAP.md.

Statuses: **Approved** (with its phase), **Rejected**, **To discuss**.
Sizes: S = up to one session, M = about one session, L = several. Priority is the catalogue's own rating.

**Count (5 Dec 2026): 20 approved, 4 rejected, 108 to discuss.**

## Approved

| ID | Feature | Size | Phase | As decided |
| --- | --- | --- | --- | --- |
| DATA-1 | Restore drill and backup screen | M | 21 | With the backups |
| SEC-1 | Upgrade to .NET 10 LTS | M | 22 | MySQL provider moves to Microting.EntityFrameworkCore.MySql 10.0.x unless Pomelo has shipped an EF Core 10 build |
| LOG-1 | Structured logging (Serilog) | S | 22 | |
| LOG-3 | Friendly crash handling | S | 22 | |
| A11Y-3 | Score bands not colour-only | S | 23, 28 | Band name in tooltip and screen-reader label (23); colour-blindness check of the seven colours (28). *Done: checked in 28, colours kept (Bobi's choice, 6 Dec 2026)* |
| READ-7 | Chapter-level progress | L | 29 | **Bobi's version**, see below. *Done in 29 (6 Dec 2026)* |
| DATA-2 | Soft delete and Trash | M | 30 | |
| FBK-1 | Undo instead of "Are you sure?" | M | 30 | Sheet push waits until the undo window closes |
| DATA-3 | Change history | M | 31 | |
| NAV-1 | Command palette (Ctrl+K) | M | 32 | Shortcut through Toolbelt.Blazor.HotKeys2 (library JavaScript is allowed) |
| SRC-1 | Global search results page | M | 32 | Spoiler-filtered by reading position |
| NAV-4 | View state in the URL | M | 33 | |
| FRM-1 | Unsaved-changes guard | S | 33 | |
| A11Y-1 | Reorder without dragging | S | 33 | |
| SEC-3 | Security headers | S | 40 | |
| SEC-4 | Listen only on localhost | S | 40 | Tailscale stays; no cloud hosting |
| REL-3 | Safe one-command deploy | M | 41 | Includes a small health check |
| PHONE-1 | Complete web app manifest | S | 42 | |
| FBK-3 | Branded reconnect screen | S | 42 | |
| FRM-5 | Edit-conflict protection | S | 42 | |

### READ-7, Bobi's version (decided 5 Dec 2026)
Between the catalogue's READ-3 (stop-point note) and READ-7 (log by chapter):
- Logging stays by pages. Chapters are worked out from pages.
- Each volume has a chapter map: every entry has a kind (Prologue, Chapter, Interlude, Epilogue, Other), a number for chapters, a **title**, and its start and end page. Prologues, interludes and epilogues count exactly like chapters and sit inside the tracked page count.
- Pages use the log's numbering (page 1 = first page of text; the first-text-page offsets are already handled).
- Maps for: mainline volumes, EX volumes, and the longer side stories (IF stories, longer prequels).
- Bobi fills in each map when he starts a volume. Volumes 1 to 6 (and EX Volume 1) get theirs in phase 29, so past reading gets chapter stats too.
- Titles are typed by Bobi and shown as typed; he accepts the small spoiler risk.
- Gives: current chapter and pages to its end, chapters covered per session, per-chapter stats, chapter segments on the ribbon, chapter finishes on the Journey chart.
- *Changed in phase 29 (Bobi's choices, 6 Dec 2026): titles are not typed but come from research (imported once, afterwords left out), and show only once the book is reached, when its cover shows; until then only kind, number and pages. A map stores only start pages (each end is the next start minus one), so Bobi types the start pages, not titles. A day across two chapters is split between them by pages. Side stories show their map once "Track chapters" is on.*

## Rejected

| ID | Feature | Why |
| --- | --- | --- |
| NOTIF-1 | Phone push through ntfy | Not wanted |
| NOTIF-3 | Browser Web Push | Same idea as NOTIF-1, harder to build |
| NOTE-5 | Linked notes and backlinks | Bobi won't write enough notes for it to pay off |
| READ-1 | Reading timer | Bobi tracks pages, not time |

## To discuss
Notes flag overlaps with what's built or decided, and possible clashes with the rules (free, JavaScript, spoilers, look).

### Navigation
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| NAV-2 | Recent items | S | Nice | Could join 32 |
| NAV-3 | Pins / favourites | S | Optional | |
| NAV-5 | Return to where you were | S | Nice | Builds on NAV-4 (33) |
| NAV-6 | Breadcrumbs | S | Nice | |
| NAV-7 | Previous / next on detail pages | S | Nice | |
| NAV-8 | Descriptive page titles | S | Must | Small; could join 28 |
| NAV-9 | Real 404 and error pages | S | Must | |
| NAV-10 | Skip link and landmarks | S | Must | Small; could join 28 |

### Search and lists
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| SRC-2 | Typo-tolerant, alias-aware matching | S | Nice | Could join 32 |
| SRC-3 | Match highlighting | S | Nice | Could join 32 |
| SRC-4 | Saved views | M | Nice | |
| SRC-5 | Filter chips, result count, "Clear all" | S | Must | Could join 33 |
| SRC-6 | Multi-level sort | S | Nice | |
| SRC-7 | Group by | M | Nice | |
| SRC-8 | Bulk select and bulk edit | M | Nice | Undo needs FBK-1 (30) |
| SRC-9 | Column chooser | M | Optional | |
| SRC-10 | Inline quick edit | M | Optional | |
| SRC-11 | Export this view | S | Nice | Extends the Excel export (21) |
| SRC-12 | Virtualised long histories | S | Optional | Not needed for 106 stories |

### Forms and data entry
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| FRM-2 | Draft autosave | M | Nice | |
| FRM-3 | Error summary plus inline messages | S | Must | |
| FRM-4 | Smart defaults | S | Must | Mostly built: phase 8 (next page prefilled), phase 25 (Log reading opens on the item logged most recently, quick buttons +5 / +10 / +20 / To the end) |
| FRM-6 | Duplicate detection | S | Nice | |
| FRM-7 | Phone-friendly number entry | S | Nice | Partly covered by the Log reading quick buttons (built in phase 25) |

### Feedback and states
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| FBK-2 | Snackbar rules | S | Must | Undo (30) uses snackbars; could join 30 |
| FBK-4 | Keep work across disconnects | M | Nice | Needs .NET 10 (22) |
| FBK-5 | Skeleton loaders | S | Nice | Already in the look (LOOK.md section 5) |
| FBK-6 | Progress for long jobs | S | Nice | |
| FBK-7 | Sync status panel | S | Nice | |

### Look and personalisation
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| LOOK-1 | Light and high-contrast themes | M | Nice | Clashes with the dark design in LOOK.md |
| LOOK-2 | Text size setting | S | Nice | |
| LOOK-3 | Start page choice | S | Optional | |
| LOOK-4 | In-app motion and photo switches | S | Nice | |
| LOOK-5 | Complete icon set | S | Must | Mostly inside PHONE-1 (42) |
| LOOK-6 | Print stylesheet | S | Optional | |
| LOOK-7 | Share cards | M | Optional | |
| LOOK-8 | Voice and tone sheet | S | Nice | Could join 28 |

### Stats
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| STAT-1 | Every chart viewable as a table | S | Must | |
| STAT-2 | Period switch: year / all time | S | Nice | |
| STAT-3 | Session distributions | S | Nice | Minutes part dropped with READ-1; pages per session still possible |
| STAT-4 | When I read | S | Nice | Needed READ-1's times (rejected); likely drop |
| STAT-5 | Score analytics | M | Nice | |
| STAT-6 | Habit strength score | S | Nice | |
| STAT-7 | Personal records | S | Nice | |
| STAT-8 | On this day | S | Nice | Nothing to show until Jul 2027 |
| STAT-9 | Chart annotations | S | Optional | Stats already labels volume finishes (LOOK.md page 5) |

### Reading
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| READ-2 | Paused and Dropped statuses | S | Nice | Dropped exists already; only Paused is new |
| READ-3 | Stop-point note | S | Nice | Mostly covered by chapter maps (29) |
| READ-4 | Per-story activity journal | M | Nice | Builds on DATA-3 (31) |
| READ-5 | "What should I read next?" picker | S | Optional | |
| READ-6 | Format / edition field | S | Optional | Volumes already store an edition |

### Notes
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| NOTE-1 | Quotes and highlights | M | Nice | |
| NOTE-2 | Session journal note | S | Nice | |
| NOTE-3 | Written review per side story | M | Nice | |
| NOTE-4 | Resurfacing | S | Optional | Needs NOTE-1 |
| NOTE-6 | Personal glossary | M | Optional | |

### Goals
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| GOAL-1 | Multiple goals | M | Nice | Extends the goal in 34 |
| GOAL-2 | Streak freezes and repair | S | Nice | Changes the streak, which the sheet mirrors |
| GOAL-3 | Milestones and achievements | M | Optional | |
| GOAL-4 | Weekly review | S | Nice | |
| GOAL-5 | Streak-at-risk indicator | S | Nice | Its push part depended on NOTIF-1 (rejected); a Home message is still possible |

### Notifications
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| NOTIF-2 | Email summary | M | Optional | Needs a mail account; check the free rule |
| NOTIF-4 | In-app notification centre | M | Optional | |

### Help
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| HELP-1 | Keyboard shortcuts and cheat sheet | M | Nice | Uses HotKeys2 like NAV-1 |
| HELP-2 | "What's new" page | S | Must | Needs REL-2 |
| HELP-3 | About and system info | S | Must | |
| HELP-4 | Contextual help | S | Nice | |
| HELP-5 | Runbook and developer docs | S | Must | The restore steps start in 21 |
| HELP-6 | First-run setup | S | Optional | |

### Accessibility
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| A11Y-2 | Focus never hidden | S | Must | Not added to 28 (Bobi's choice, 6 Dec 2026) |
| A11Y-4 | Live announcements | S | Nice | |
| A11Y-5 | Reflow and zoom checks | S | Nice | Not added to 28 (Bobi's choice, 6 Dec 2026). Approved for gen 2 (D14); built in phase 30 |
| A11Y-6 | Accessible sign-in | S | Must if SEC-2 | Only with SEC-2 |

### Phone
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| PHONE-2 | Home-screen shortcuts | S | Nice | Android only |
| PHONE-3 | Safe areas and standalone polish | S | Nice | Could join 42 |
| PHONE-4 | Offline "PC is asleep" page | M | Optional | Needs a service worker |
| PHONE-5 | Bottom navigation bar | M | Optional | Clashes with V1 and LOOK.md (no bottom tab bar) |

### Security and privacy
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| SEC-2 | Lightweight sign-in (passkey or PIN) | M | Nice | Tailscale already limits who can reach the app |
| SEC-5 | Secrets out of the code | S | Must | |
| SEC-6 | Vulnerable package scan | S | Must | |
| SEC-7 | Upload hardening | S | Must | Hardens phase 20's attachments |
| SEC-8 | No third-party requests | S | Nice | Fonts are self-hosted already (LOOK.md) |
| SEC-9 | Rate limiting | S | Optional | Only with SEC-2 |

### Data safety
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| DATA-4 | Integrity check page | M | Nice | |
| DATA-5 | Backup health alerts | S | Must | Could join 21 |
| DATA-6 | Automatic backup before migrations | S | Must | Could join 21 or 41 |
| DATA-7 | Resilient sheet sync | S | Nice | |

### Performance
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| PERF-1 | Thumbnails and WebP | M | Nice | |
| PERF-2 | Asset compression and caching | S | Nice | |
| PERF-3 | Index and query review | S | Nice | |
| PERF-4 | Cache computed stats | S | Optional | |
| PERF-5 | Speed budget | S | Optional | |

### Logging
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| LOG-2 | In-app log viewer | M | Nice | Needs LOG-1 (22) |
| LOG-4 | Health checks and status page | S | Nice | REL-3 (41) builds a small health check already |

### Testing
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| TEST-1 | bUnit component tests | M | Nice | |
| TEST-2 | Playwright end-to-end tests | M | Nice | Approved (D12 S2); built in phase 30 |
| TEST-3 | Automated accessibility scans | S | Nice | Approved (D12 S2); built in phase 30 |
| TEST-4 | Visual regression | M | Optional | |
| TEST-5 | Real MySQL integration tests | M | Nice | Testcontainers needs Docker Desktop |
| TEST-6 | Analyzers and formatting | S | Must | |

### Release
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| REL-1 | Git and GitHub Actions CI | M | Nice | Free for a private repo within GitHub's monthly minutes; check the free rule |
| REL-2 | Versioning and changelog | S | Must | |
| REL-4 | Feature flags | S | Optional | |

### Import, export and integrations
| ID | Feature | Size | Priority | Note |
| --- | --- | --- | --- | --- |
| IO-1 | Full JSON export | S | Nice | Could join 21 |
| IO-2 | CSV and Markdown exports | S | Nice | |
| IO-3 | Import with preview | M | Optional | |
| IO-4 | Read-only local API | M | Optional | |
| IO-5 | Calendar feed | S | Optional | Refreshes only while the PC is on |

## Also on the later list (not from the catalogue)
From the 3 Dec visual pass, not picked yet: spoiler guard, rubric what-if lab, side-by-side comparison, reread tracking, library/wishlist, anime/manga mapping, extra photos per page with "change photo", a Covers grid toggle on Side content.
