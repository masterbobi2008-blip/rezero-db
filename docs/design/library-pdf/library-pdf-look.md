# How a library story's PDF looks (for phase 38.3)

Settled with Bobi in the planning chat, 26 Dec 2026, from a side story he has already read and counts pages from. **Read this before planning phase 38.3** ("One PDF per story"). It answers that phase's open question about the page size, font and margins. It is about the PDF files only, not about the app's pages.

## What Bobi wants
- The same typography as the PDFs he reads now: it looks like the light novel, and his page counts come from it.
- Pictures that fill their page like in the light novel: no white bars, not stretched, never spilling onto a second page.
- **Page counts that are true.** No empty page, no page with only a sliver of a picture.
- PDFs, because he reads them on the phone in a page-flipping reader.

## The files
| File | What |
| --- | --- |
| `library-pdf-look.md` | this file |
| `library-sources.md` | where the texts and the full list come from (phases 38.1 and 38.2) |
| `library-pdf.css` | the rules as CSS, tested |
| `library-pdf-example.pdf` | an example with made-up text and a drawn picture, 3 pages. Open this one to see the look |
| `data/assets/library-pdf-sample/Rems Latte Art - fixed sample.pdf` | the real story with these rules, 9 pages. **Never committed** |
| `data/assets/library-pdf-sample/Rems Latte Art - original.pdf` | the PDF it came from, 10 pages. **Never committed** |

**The repository is public.** The two real PDFs hold a copyrighted story and its illustration, so they live in `data/`, which git ignores. Never copy them, their text or their picture anywhere else. Bobi gave this one story as a sample, so Claude Code may open these two files. The rule "never open the story library" still holds for everything else.

## What was wrong with the old PDF
- Its picture was 652 pt tall and the space between the margins was 648 pt. The converter put it on page 9, then used all of page 10 for the last 4 pt. **The story has 9 pages, not 10.**
- A section number stood alone at the bottom of page 2.
- Wide white margins made the text small on a phone.

## The page
| | Value |
| --- | --- |
| Page | 522 × 742.4 pt, every page the same (the shape of the sample's picture, 1440 × 2048) |
| Margins | 47.2 pt top and bottom, 32 pt left and right |
| Text area | 458 × 648 pt, **the same as in the old PDF** (US Letter with wide margins), so the pages break in the same places |
| Text | Liberation Serif, 15 pt on 17.25 pt, black, left-aligned (not justified), no added hyphens |
| Paragraphs | first line in by 27 pt, no space between them; the first one after the title or a section number is not indented |
| Paragraph breaks | at least 2 lines stay together at the bottom and the top of a page |
| Title | bold, black, 21.25 pt, centred, 77.6 pt down on page 1, 40 pt of space under it |
| Section number | bold, 15 pt, left, 15 pt above and 11.25 pt below, **never alone at the bottom of a page** |
| `END` | bold, 15 pt, centred |
| Page numbers, headers, footers | none |

Only the margins shrank, so the text looks about 17% bigger on a phone.

Italics and bold from the EPUB stay. The sample has no italics, so check a story that does.

## Pictures
1. **One picture = one page, edge to edge.** No margins and no caption.
2. **A slightly different shape:** trim a thin strip off the longer side, never stretch. Suggested limit: 8% of that side.
3. **A wide picture** (two pages in the book): turned sideways so that it fills the page.
4. **Any other shape** that needs more trimming than that: shown whole and centred, and counted in the script's output. Decide with Bobi what to do with them.
5. **Small drawings and dividers** stay in the text at their own size. They are not pages.
6. **A picture in the middle of a story must not leave a half-empty text page before it**, because that adds pages. Lay out the text first without the full-page pictures, find the page each one falls on, then put the picture's page right after it.

**Pages of a story = text pages + picture pages.** Count them from the finished PDF.

## How it was tested
- The old PDF's text was laid out again from plain text with these rules in headless Chromium, but without the section-number rule. **All 273 lines landed on the same page as in the old PDF**, at most 0.9 pt away.
- With the section-number rule, the "2" moves to page 3 and the story still has 8 text pages. With the picture that makes 9.

**Do the same test first in phase 38.3**, with the program and version it will really use: the sample must come out with 9 pages and these lines per text page: 28, 35, 36, 36, 36, 35, 37, 30. If not, stop and find out why before converting anything else.

Suggested program: headless Edge, which the repository already uses for the app's icons, so nothing new to install and nothing to pay. Embed the font: Windows doesn't have Liberation Serif (free, SIL OFL).

## Checks for every PDF
- Every page is 522 × 742.4 pt.
- No page is empty, and no picture is on two pages.
- The number of full-page pictures equals the number of picture pages.
- The text is complete: the same characters as in the piece cut from the EPUB, spaces aside, without the translator's notes and credits. What was cut out is saved as text, so nothing is lost.
- The script prints counts and neutral names only, never a title or a line of text.

## Settled with Bobi (26 Dec 2026)
1. **The title is black, not underlined.** The blue in the old PDFs was only a link: they were cut from one massive compiled PDF (from Scribd), with about 30 pages of contents at the start, and each story's title linked back to those contents. No links stay in the PDFs.
2. **Old page counts with a fake page are corrected, not left as they are.** The sample story is logged as pages 1 to 10 but has 9, and Bobi expects quite a few stories to lose a page.
   - **Never a blanket "minus one".** Each correction comes from that story's own old PDF: count its pages without the empty ones and the picture slivers.
   - A story whose new PDF differs for another reason (other text, another translation) is not corrected by the script. It goes on a list for Bobi.
   - Phase 38.3 only makes the list (stories he has read, old count, true count, reason) and changes nothing. He approves the corrections.
   - Suggested moment to apply them: after the switch to gen 2 (phase 78). Before that, the data is still loaded again from gen 1, which would bring the old counts back. A correction changes the story's pages, its logged sessions, the totals and the golden numbers together.
   - This replaces "the page counts already in the app don't change" in D18 L6 and in phase 38.3's roadmap entry.
3. **Translator's notes and credits are not in the PDF and not in the page count.** They are cut out and kept as text, and the app shows them on the story's page.
   - Suggested: a part of their own, `Translator's notes`, folded, under Notes. Not inside Notes, because those are Bobi's own words. It shows only when there is something in it, and only for a story he may see (D18 L2), since a note can spoil too.
   - Phase 38.3 keeps the text beside the story's PDF, in `data/sealed/library/`. Phase 39.2 brings it into the app with the library.

## For phases 38.1 and 38.2
The omnibus is **not** the Scribd PDF the old PDFs were cut from (Bobi, 26 Dec 2026), so don't count on its titles linking back to the contents. What is known about both, and where the full list of side stories comes from: `library-sources.md`, in this folder.

## Settled for phase 38.3 (Bobi, 27 Dec 2026)
- **Notes inside the text:** the mark goes, and the note is kept as text beside the PDF (13 stories have notes).
- **Chapters:** each starts on a new page under its heading, in the title's look; the first one stands under the title on page 1.
- **Steps:** a story that unlocks in steps has one PDF per step, each with every chapter up to it.
- **Titles** are printed without their translation label.
- **Other shapes of pictures** are shown whole, upright and centred on their own page.
- **The test is part of every run:** `library pdf` makes the sample again first and stops if a line moved. The sample's own story, taken from the omnibus, gives the same 9 pages and the same lines.
