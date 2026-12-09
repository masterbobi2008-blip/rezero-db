package journey

import (
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/shopspring/decimal"
)

// Work is what ItemProgress needs to know about a volume or a side story.
type Work struct {
	ID string
	// Kind is the one kind of session that moves this work's progress:
	// Mainline for a main volume, SideContent for a side story.
	Kind Kind
	// LastPage is the book's last page; 0 when unknown.
	LastPage int
	// FirstTextPage is where the text starts (Volume 2: 13); 0 means 1.
	FirstTextPage int
}

func (w Work) firstText() int {
	if w.FirstTextPage < 1 {
		return 1
	}
	return w.FirstTextPage
}

// Progress is how far a volume or a side story has got (03, "Item
// progress"). Day numbers are journey days.
type Progress struct {
	Started bool
	// ReadDay is the first session's day ("Read Day"); LastDay the latest's.
	ReadDay, LastDay    int
	FirstDate, LastDate calendar.Date
	DaysTaken           int                 // distinct session days
	DaysNotRead         []int               // the gaps between ReadDay and LastDay
	PagesRead           int                 // the sum of session pages: the log is the truth
	FurthestPage        int                 // the highest "to"
	NextPage            int                 // furthest + 1, or the first text page before any session
	TextPages           int                 // last page − first text page + 1; 0 when the last page is unknown
	PagesDone           int                 // furthest − first text page + 1, never below 0: the "15" of "15 / 197"
	PagesLeft           int                 // text pages − pages done, never below 0; 0 when the last page is unknown
	LastPageLogged      bool                // the app then asks whether to set Completed; it never sets it itself
	PagesPerDay         decimal.NullDecimal // pages read ÷ days taken (Volume 2: 272 ÷ 12)
}

// ItemProgress works out a work's progress from the log. Only sessions of
// the work's own kind count: re-reads and Other never move progress (03).
func ItemProgress(start calendar.Date, w Work, sessions []Session) Progress {
	p := Progress{NextPage: w.firstText()}
	if w.LastPage > 0 {
		p.TextPages = max(w.LastPage-w.firstText()+1, 0)
	}
	if w.Kind != Mainline && w.Kind != SideContent {
		p.PagesLeft = p.TextPages
		return p
	}
	var days []int
	for _, s := range inLogOrder(sessions) {
		if s.Work != w.ID || s.Kind != w.Kind {
			continue
		}
		if !p.Started {
			p.Started, p.FirstDate = true, s.Date
		}
		p.LastDate = s.Date
		days = append(days, DayNumber(start, s.Date))
		p.PagesRead += s.Pages()
		p.FurthestPage = max(p.FurthestPage, s.To)
	}
	if p.Started {
		days = distinctSorted(days)
		p.ReadDay, p.LastDay = days[0], days[len(days)-1]
		p.DaysTaken = len(days)
		p.DaysNotRead = gaps(days)
		p.NextPage = p.FurthestPage + 1
		p.PagesDone = max(p.FurthestPage-w.firstText()+1, 0)
		p.PagesPerDay = Pace(p.PagesRead, p.DaysTaken)
	}
	if w.LastPage > 0 {
		p.PagesLeft = max(p.TextPages-p.PagesDone, 0)
		p.LastPageLogged = p.FurthestPage >= w.LastPage
	}
	return p
}
