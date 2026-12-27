package library

import (
	"slices"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// Have is what the database's library holds.
type Have struct {
	Stories  map[int]store.ListLibraryStoriesRow
	Chapters map[int][]store.CoreLibraryChapter
	PDFs     map[int]map[int]store.ListLibraryPDFsRow // story → arc (0 for none) → its newest row
	Texts    map[textKey]string
	Rows     int
}

type textKey struct {
	Story, Chapter, Position int
	Kind                     string
}

// NewStory, NewChapter, NewPDF and NewText are the rows a plan adds.
type (
	// NewStory is a story that isn't there.
	NewStory struct{ Story }
	// NewChapter is a chapter that isn't there.
	NewChapter struct {
		Story, Position int
		Chapter
	}
	// NewPDF is a step that isn't there, or whose PDF or link is another one.
	NewPDF struct {
		Story int
		PDF
		DriveID string
	}
	// NewText is a note or credit that isn't there.
	NewText struct {
		Story int
		Text
	}
)

// Counts is what the report says.
type Counts struct {
	Stories, Chapters, PDFs, Texts int // in the files
	Notes, Credits, Estimates      int
	InApp                          int // stories the list says were in the app first

	Known    int // stories already there
	Renamed  int // their title, translation or name in the app differs: left as it is
	Moved    int // their arc or an old chapter differs: left entirely alone
	Reworded int // a note or credit differs: left as it is

	Linked int // PDFs with a Drive link after this import
	Pages  int // steps already there that get a new row because a page count, the PDF or its link changed
}

// Plan is what an import adds. It never changes or removes a row.
type Plan struct {
	Stories  []NewStory
	Chapters []NewChapter
	PDFs     []NewPDF
	Texts    []NewText
	Counts   Counts
}

// Added is how many rows the plan adds.
func (p Plan) Added() int {
	return len(p.Stories) + len(p.Chapters) + len(p.PDFs) + len(p.Texts)
}

// Compute compares the files with the database. A story that is there keeps
// its row; new chapters at its end, new steps, PDFs, links and notes are
// added. One whose arc or old chapters no longer agree with the list is left
// entirely alone: the rows are only added, so half of a change could show a
// chapter under the wrong arc.
func Compute(have Have, src Source) Plan {
	var p Plan
	c := &p.Counts
	for _, s := range src.Stories {
		c.Stories++
		c.Chapters += len(s.Chapters)
		c.PDFs += len(s.PDFs)
		c.Texts += len(s.Texts)
		for _, t := range s.Texts {
			if t.Kind == "note" {
				c.Notes++
			} else {
				c.Credits++
			}
		}
		if s.AppTitle != "" {
			c.InApp++
		}

		old, there := have.Stories[s.Number]
		if !there {
			p.Stories = append(p.Stories, NewStory{s})
		} else {
			c.Known++
			if moved(old, have.Chapters[s.Number], s) {
				c.Moved++
				for _, row := range have.PDFs[s.Number] {
					if row.DriveID != nil {
						c.Linked++
					}
				}
				continue
			}
			if old.Title != s.Title || old.Translation != s.Translation || word(old.AppTitle) != s.AppTitle {
				c.Renamed++
			}
		}
		for i := len(have.Chapters[s.Number]); i < len(s.Chapters); i++ {
			p.Chapters = append(p.Chapters, NewChapter{Story: s.Number, Position: i + 1, Chapter: s.Chapters[i]})
		}
		for _, pdf := range s.PDFs {
			if pdf.Estimate {
				c.Estimates++
			}
			row, stepThere := have.PDFs[s.Number][pdf.Arc]
			drive := src.Links.IDs[pdf.File]
			if drive == "" && stepThere {
				drive = word(row.DriveID) // the link stays when this file list leaves it out
			}
			if drive != "" {
				c.Linked++
			}
			if stepThere && samePDF(row, pdf, drive) {
				continue
			}
			if stepThere {
				c.Pages++
			}
			p.PDFs = append(p.PDFs, NewPDF{Story: s.Number, PDF: pdf, DriveID: drive})
		}
		for _, t := range s.Texts {
			old, textThere := have.Texts[textKey{s.Number, t.Chapter, t.Position, t.Kind}]
			switch {
			case !textThere:
				p.Texts = append(p.Texts, NewText{Story: s.Number, Text: t})
			case old != t.Text:
				c.Reworded++
			}
		}
	}
	return p
}

func moved(old store.ListLibraryStoriesRow, chapters []store.CoreLibraryChapter, s Story) bool {
	if small(old.Arc) != s.Arc || len(chapters) > len(s.Chapters) {
		return true
	}
	for i, c := range chapters {
		if int(c.Position) != i+1 || c.Title != s.Chapters[i].Title || small(c.UnlockArc) != s.Chapters[i].Arc {
			return true
		}
	}
	return false
}

func samePDF(row store.ListLibraryPDFsRow, p PDF, drive string) bool {
	return int(row.Chapters) == p.Chapters && int(row.Pages) == p.Pages && row.Estimate == p.Estimate &&
		word(row.Sha256) == p.SHA256 && word(row.DriveID) == drive &&
		slices.EqualFunc(row.Starts, p.Starts, func(a int32, b int) bool { return int(a) == b })
}

func word(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func small(n *int16) int {
	if n == nil {
		return 0
	}
	return int(*n)
}
