// Package queue is the Reading Queue's maths (03, "Reading Queue"): which
// items count, the pages each has left, the pace, the days each needs, the
// projected day and date of each, the plan's totals and the folding groups.
//
// It is pure, like the rest of the rules engine: the journey's start, today
// in Sofia, the queue in its order and every session come in as arguments.
// Nothing is stored; the API works it all out per request (D7).
//
// One choice beyond 03 (phase 4, D7 R1): the running total of days is one
// division (pages so far ÷ pace), never a sum of each item's rounded days,
// so a total that is a whole number stays whole and rounding it up never
// adds a day.
package queue

import (
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/shopspring/decimal"
)

// ItemKind is what a queue item is.
type ItemKind string

const (
	// Volume is a main volume. It starts a group.
	Volume ItemKind = "Volume"
	// Story is a side story.
	Story ItemKind = "Story"
	// Typed is a work of kind "other" (gen 1's typed title): it has no
	// status, and its pages are the override, else the work's own.
	Typed ItemKind = "Typed"
)

// Status is a side story's status.
type Status string

// The side-story statuses (02).
const (
	Upcoming  Status = "Upcoming"
	Reading   Status = "Reading"
	Completed Status = "Completed"
	Bypassed  Status = "Bypassed"
	Dropped   Status = "Dropped"
)

// Item is one queue entry, in the queue's order.
type Item struct {
	Kind ItemKind
	// Work is the book: its ID (as sessions name it), last page and first
	// text page. Its Kind is set here from the item's kind. A typed item
	// needs only an ID.
	Work journey.Work
	// Volume is a volume's number; 0 for other items.
	Volume int
	// Status is a side story's status; volumes and typed items have none.
	Status Status
	// Heading is the bridge label shown above the item ("Read after
	// Volume 6"); empty when none.
	Heading string
	// PagesOverride is a typed item's pages, or stands in for a book with no
	// page count; 0 when none.
	PagesOverride int
}

// Row is one item's projection.
type Row struct {
	// Counted is false for a Completed, Bypassed or Dropped story and a
	// finished volume: they stay in place, faint and unprojected.
	Counted bool
	// PagesKnown is false for a counted item with no page count and no
	// override: it gets no date and adds nothing to the running total.
	PagesKnown bool
	// Pages is the pages it has left (counted items with known pages).
	Pages int
	// DaysNeeded is Pages ÷ pace, unrounded; CumulativeDays the running
	// total up to and including this item. Empty when not projected.
	DaysNeeded, CumulativeDays decimal.NullDecimal
	// ProjectedDay is the journey day it should be done on: yesterday's
	// day + the running total rounded up (never before today). 0 when not
	// projected.
	ProjectedDay  int
	ProjectedDate calendar.Date
	// StartDate is the day its first page is read at this pace: the day the
	// items before it end on, or the next one when that day is full (phase
	// 43). Zero when not projected.
	StartDate calendar.Date
	// Current marks the first counted item.
	Current bool
	// AboutDays is the current item's "about N reading days": its days
	// rounded up, at least 1. 0 for other items or without a projection.
	AboutDays int
}

// Projected says whether the row has a date.
func (r Row) Projected() bool { return r.ProjectedDay > 0 }

// Group is a run of the queue that folds as one (03): a volume starts a
// group; the items before the first volume form a group of their own.
type Group struct {
	// Volume is the number of the volume that starts the group; 0 for the
	// group before the first volume.
	Volume int
	// Title is the group before the first volume's title: its first item's
	// bridge label, else "Up first". Empty for a volume's group (the page
	// names it after its volume, through the reveal rules).
	Title string
	// First and End are the group's rows: Rows[First:End].
	First, End int
	// Counted is how many of its items count; PagesLeft their known pages.
	Counted, PagesLeft int
	// DoneBy is the latest projected date in the group; zero when none.
	DoneBy calendar.Date
	// Open is true only for the group holding the current item.
	Open bool
}

// Items is how many items the group holds.
func (g Group) Items() int { return g.End - g.First }

// Read says whether every item in the group is done ("N items · read").
func (g Group) Read() bool { return g.Counted == 0 }

// UpFirst is the title of the group before the first volume when its first
// item has no bridge label.
const UpFirst = "Up first"

// Plan is the whole queue's projection.
type Plan struct {
	Pace Pace
	Rows []Row
	// PagesLeft is the sum of the counted items' known pages.
	PagesLeft int
	// WithoutPages is how many counted items have no page count.
	WithoutPages int
	// FinishDay and FinishDate are the latest projected day and date; 0 and
	// zero when nothing is projected.
	FinishDay  int
	FinishDate calendar.Date
	// ReadingDays is the final running total rounded up.
	ReadingDays int
	// Current is the index of the current item; -1 when none.
	Current int
	Groups  []Group

	start     calendar.Date
	yesterday int
}

// DateAfter is the date a counted item is done on when it ends so many pages
// into the plan: what a place in the queue would mean for it (phase 43). ok is
// false without a pace.
func (p Plan) DateAfter(pages int) (date calendar.Date, ok bool) {
	if !p.Pace.Valid() {
		return calendar.Date{}, false
	}
	return journey.DateOf(p.start, p.yesterday+max(ceil(p.Pace.DaysFor(pages)), 1)), true
}

// Input is everything the projection needs.
type Input struct {
	Start, Today calendar.Date
	Items        []Item
	Sessions     []journey.Session
	// PaceOverride is the planning pace in Settings (0.1–999.9); empty means
	// the measured pace.
	PaceOverride decimal.NullDecimal
}

// Project works out the queue's projection (03, "Reading Queue").
func Project(in Input) Plan {
	plan := Plan{Current: -1}
	if in.PaceOverride.Valid {
		plan.Pace = Override(in.PaceOverride.Decimal)
	} else {
		plan.Pace = Measured(in.Start, in.Today, in.Sessions)
	}
	yesterday := journey.DayNumber(in.Start, in.Today) - 1
	plan.start, plan.yesterday = in.Start, yesterday
	cumPages := 0
	var last decimal.Decimal
	for _, it := range in.Items {
		r := Row{}
		r.Counted, r.PagesKnown, r.Pages = count(in.Start, it, in.Sessions)
		if r.Counted && plan.Current < 0 {
			plan.Current = len(plan.Rows)
			r.Current = true
		}
		if r.Counted && !r.PagesKnown {
			plan.WithoutPages++
		}
		if r.Counted && r.PagesKnown {
			plan.PagesLeft += r.Pages
			cumPages += r.Pages
			if plan.Pace.Valid() {
				r.StartDate = journey.DateOf(in.Start, yesterday+int(last.Floor().IntPart())+1)
				r.DaysNeeded = decimal.NewNullDecimal(plan.Pace.DaysFor(r.Pages))
				last = plan.Pace.DaysFor(cumPages)
				r.CumulativeDays = decimal.NewNullDecimal(last)
				r.ProjectedDay = yesterday + max(ceil(last), 1)
				r.ProjectedDate = journey.DateOf(in.Start, r.ProjectedDay)
				plan.FinishDay, plan.FinishDate = r.ProjectedDay, r.ProjectedDate
				if r.Current {
					r.AboutDays = max(ceil(r.DaysNeeded.Decimal), 1)
				}
			}
		}
		plan.Rows = append(plan.Rows, r)
	}
	if plan.FinishDay > 0 {
		plan.ReadingDays = ceil(last)
	}
	plan.Groups = groups(in.Items, plan.Rows)
	return plan
}

// count says whether an item counts, whether its pages are known, and the
// pages it has left (03): a story counts unless Completed, Bypassed or
// Dropped; a volume until its last page is logged; a typed item too (Bobi, 28
// Dec 2026; in gen 1 it counted for ever). A started book counts only what it has left, a volume from its first text
// page. The override stands in for a book with no page count, as its text
// pages (pages already read come off it).
func count(start calendar.Date, it Item, sessions []journey.Session) (counted, known bool, pages int) {
	switch it.Kind {
	case Typed:
		all := it.PagesOverride
		if all == 0 {
			all = it.Work.LastPage
		}
		if all == 0 {
			return true, false, 0
		}
		done := TypedDone(it.Work.ID, sessions)
		return done < all, done < all, max(all-done, 0)
	case Story:
		switch it.Status {
		case Completed, Bypassed, Dropped:
			return false, false, 0
		}
	}
	w := it.Work
	w.Kind = journey.SideContent
	if it.Kind == Volume {
		w.Kind = journey.Mainline
	}
	p := journey.ItemProgress(start, w, sessions)
	if it.Kind == Volume && p.LastPageLogged {
		return false, false, 0
	}
	if w.LastPage > 0 {
		return true, true, p.PagesLeft
	}
	if it.PagesOverride > 0 {
		return true, true, max(it.PagesOverride-p.PagesDone, 0)
	}
	return true, false, 0
}

// TypedDone is the furthest page logged of something typed by hand. Its
// sessions are "Something else": they move no other number (03).
func TypedDone(work string, sessions []journey.Session) int {
	done := 0
	for _, s := range sessions {
		if s.Work == work && s.Kind == journey.Other {
			done = max(done, s.To)
		}
	}
	return done
}

// groups folds the rows: a volume starts a group, and the items before the
// first volume make one titled by its first item's bridge label, else "Up
// first" (03). Only the current item's group is open.
func groups(items []Item, rows []Row) []Group {
	var out []Group
	for i, it := range items {
		if i == 0 || it.Kind == Volume {
			g := Group{First: i, End: i}
			if it.Kind == Volume {
				g.Volume = it.Volume
			} else {
				g.Title = it.Heading
				if g.Title == "" {
					g.Title = UpFirst
				}
			}
			out = append(out, g)
		}
		g := &out[len(out)-1]
		g.End = i + 1
		r := rows[i]
		if r.Counted {
			g.Counted++
			g.PagesLeft += r.Pages
		}
		if r.Projected() && r.ProjectedDate.After(g.DoneBy) {
			g.DoneBy = r.ProjectedDate
		}
		if r.Current {
			g.Open = true
		}
	}
	return out
}

// ceil rounds d up to a whole number.
func ceil(d decimal.Decimal) int { return int(d.Ceil().IntPart()) }

// Pace is the pages a day the queue plans with: the planning pace override,
// or the measured pace. It is kept as pages over days, so the days a number
// of pages needs is one exact division.
type Pace struct {
	pages, days decimal.Decimal
	// Measured is true when the pace comes from the log, not Settings.
	Measured bool
}

// Override is the planning pace typed in Settings.
func Override(perDay decimal.Decimal) Pace {
	return Pace{pages: perDay, days: decimal.NewFromInt(1)}
}

// Measured is the pace from the log (03): Mainline and Side content pages
// read up to today ÷ today's journey day. Re-reads and Other don't count.
func Measured(start, today calendar.Date, sessions []journey.Session) Pace {
	pages := 0
	for _, s := range sessions {
		if (s.Kind == journey.Mainline || s.Kind == journey.SideContent) && !s.Date.After(today) {
			pages += s.Pages()
		}
	}
	day := max(journey.DayNumber(start, today), 0)
	return Pace{pages: decimal.NewFromInt(int64(pages)), days: decimal.NewFromInt(int64(day)), Measured: true}
}

// Valid says whether the pace can project: more than 0 pages over more
// than 0 days.
func (p Pace) Valid() bool { return p.pages.IsPositive() && p.days.IsPositive() }

// Value is the pace in pages a day, unrounded; zero when not valid. Show it
// with rounding.Fixed(value, journey.PaceDecimals).
func (p Pace) Value() decimal.Decimal {
	if !p.Valid() {
		return decimal.Zero
	}
	return rounding.Div(p.pages, p.days)
}

// DaysFor is the days n pages need at this pace, unrounded: n × days ÷
// pages in one division. The pace must be valid.
func (p Pace) DaysFor(n int) decimal.Decimal {
	return rounding.Div(decimal.NewFromInt(int64(n)).Mul(p.days), p.pages)
}
