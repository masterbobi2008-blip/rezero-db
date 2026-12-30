package views

import (
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// "Download everything" (phase 73): what the app shows Bobi, as tables to read in
// Excel or as JSON. It is made from the push's own data (Sheet), so every name in it
// came through the gate, and nothing says that there is anything else. The jobs
// service only turns the tables into a file.

const (
	exText   = api.ExportColumnKindText
	exNumber = api.ExportColumnKindNumber
	exDate   = api.ExportColumnKindDate
)

// exportTable is one table being written: its columns, then the row at hand.
type exportTable struct {
	out api.ExportTable
	row []*string
}

func newTable(name string) *exportTable {
	return &exportTable{out: api.ExportTable{Name: name, Columns: []api.ExportColumn{}, Rows: [][]*string{}}}
}

// column names a column, once: a table without rows has its headings too.
func (t *exportTable) column(kind api.ExportColumnKind, names ...string) {
	for _, n := range names {
		t.out.Columns = append(t.out.Columns, api.ExportColumn{Name: n, Kind: kind})
	}
}

// put adds values to the row at hand; end closes it.
func (t *exportTable) put(values ...any) {
	for _, v := range values {
		t.row = append(t.row, exportText(v))
	}
}

func (t *exportTable) end() {
	t.out.Rows = append(t.out.Rows, t.row)
	t.row = nil
}

// exportText is a value as text; nil for one that isn't there.
func exportText(v any) *string {
	switch x := v.(type) {
	case string:
		return some(x)
	case *string:
		if x == nil {
			return nil
		}
		return some(*x)
	case int:
		return some2(strconv.Itoa(x))
	case *int:
		if x == nil {
			return nil
		}
		return some2(strconv.Itoa(*x))
	case bool:
		if x {
			return some2("Yes")
		}
		return some2("No")
	case *wire.Decimal:
		if x == nil {
			return nil
		}
		return some2(x.Value().String())
	case wire.Date:
		return some2(x.Value().String())
	case *wire.Date:
		if x == nil {
			return nil
		}
		return some2(x.Value().String())
	case []string:
		return some(strings.Join(x, ", "))
	}
	panic("views: export: a value of a kind it doesn't know")
}

// Export is everything the app shows, as tables.
func (w *World) Export(now time.Time) api.ExportData {
	d := w.Sheet(now)
	return api.ExportData{
		Made: calendar.InSofia(now).Display() + ", " + calendar.ClockInSofia(now),
		Tables: []api.ExportTable{
			w.exportStories(d), w.exportRatings(d), exportSessions(d), exportVolumes(d), exportQueue(d),
			exportNames(d), exportChapters(d), w.exportRubric(), w.exportSettings(),
		},
	}
}

// partNames are the parts of the versions, the newest version's first, each once.
func (w *World) partNames() []string {
	var out []string
	add := func(r *Rubric) {
		for _, c := range r.Components {
			if !slices.Contains(out, c.Name) {
				out = append(out, c.Name)
			}
		}
	}
	if w.current != nil {
		add(w.current)
	}
	for i := range w.d.Rubrics {
		add(&w.d.Rubrics[i])
	}
	return out
}

func putParts(t *exportTable, names []string, parts []api.SheetValue) {
	for _, n := range names {
		at := slices.IndexFunc(parts, func(p api.SheetValue) bool { return p.Name == n })
		if at < 0 {
			t.put("")
			continue
		}
		t.put(&parts[at].Value)
	}
}

func (w *World) exportStories(d api.SheetData) api.ExportTable {
	t := newTable("Side stories")
	var parts []string
	if w.current != nil {
		for _, c := range w.current.Components {
			parts = append(parts, c.Name)
		}
	}
	t.column(exText, "Story")
	t.column(exNumber, "Arc")
	t.column(exText, "Status")
	t.column(exNumber, parts...)
	t.column(exNumber, "Score", "Uncapped score")
	t.column(exText, "Worth it")
	t.column(exNumber, "v2 score", "Shift")
	t.column(exText, "When it happens", "When to read it")
	t.column(exNumber, "Pages", "Pages read", "Pages left", "First read on day", "Days taken", "Pages per day")
	t.column(exText, "Source", "Camp", "Main characters", "Supporting characters", "Places", "Focus note", "Rating note", "Notes", "To confirm")
	for i, s := range d.Stories {
		t.put(s.Name, s.Arc, s.Status)
		putParts(t, parts, s.Parts)
		worth := ""
		if s.WorthIt != nil {
			worth = string(*s.WorthIt)
		}
		t.put(s.Score, s.Uncapped, worth, s.V2Score, s.Shift, s.Period, s.Reading,
			s.Pages, s.PagesRead, s.PagesLeft, s.ReadDay, s.DaysTaken, s.PagesPerDay,
			s.Source, s.Camp, s.MainCharacters, s.SupportingCharacters, s.Locations, w.d.Stories[i].FocusNote, s.RatingNote, s.Notes, s.ToConfirm)
		t.end()
	}
	return t.out
}

func (w *World) exportRatings(d api.SheetData) api.ExportTable {
	t := newTable("Ratings")
	parts := w.partNames()
	t.column(exText, "Story", "Version", "Version is")
	t.column(exDate, "Rated on")
	t.column(exNumber, "Score")
	t.column(exNumber, parts...)
	for _, r := range d.Ratings {
		t.put(r.StoryName, r.Version, r.VersionStatus, r.RatedOn, r.Score)
		putParts(t, parts, r.Parts)
		t.end()
	}
	return t.out
}

func exportSessions(d api.SheetData) api.ExportTable {
	t := newTable("Reading log")
	t.column(exDate, "Date")
	t.column(exNumber, "Day", "Arc", "Day of the arc")
	t.column(exText, "Kind", "What")
	t.column(exNumber, "From page", "To page", "Pages")
	t.column(exText, "Pages guessed", "Note")
	for _, s := range d.Sessions {
		t.put(s.Date, s.Day, s.Arc, s.ArcDay, string(s.Type), s.Item, s.From, s.To, s.Pages, s.Estimated, s.Note)
		t.end()
	}
	return t.out
}

func exportVolumes(d api.SheetData) api.ExportTable {
	t := newTable("Volumes")
	t.column(exNumber, "Volume", "Arc", "Pages", "First text page")
	t.column(exText, "Edition")
	t.column(exNumber, "Started on day", "Finished on day", "Days read", "Pages read", "Pages per day")
	t.column(exText, "Notes")
	for _, v := range d.Volumes {
		t.put(v.Number, v.Arc, v.Pages, v.FirstTextPage, v.Edition, v.Started, v.Finished, v.DaysRead, v.PagesRead, v.PagesPerDay, v.Notes)
		t.end()
	}
	return t.out
}

func exportQueue(d api.SheetData) api.ExportTable {
	t := newTable("Reading Queue")
	t.column(exText, "What", "Kind", "Status")
	t.column(exNumber, "Score", "Pages", "Pages read", "Pages left", "Days needed", "Done on day")
	t.column(exDate, "Done on")
	t.column(exText, "Heading", "Note")
	for _, q := range d.Queue {
		t.put(q.Item, string(q.Kind), q.Status, q.Score, q.Pages, q.PagesRead, q.PagesLeft, q.DaysNeeded, q.Day, q.Date, q.Heading, q.Note)
		t.end()
	}
	return t.out
}

func exportNames(d api.SheetData) api.ExportTable {
	t := newTable("Names")
	t.column(exText, "Kind", "Name", "Other names")
	t.column(exNumber, "Stories")
	t.column(exText, "Main in", "Also in")
	for _, n := range d.Index {
		lead, rest := []string{}, []string{}
		for _, s := range n.Stories {
			if s.Role != nil && *s.Role == api.SheetNameStoryRoleMain {
				lead = append(lead, s.Name)
			} else {
				rest = append(rest, s.Name)
			}
		}
		t.put(string(n.Kind), n.Name, n.Aliases, len(n.Stories), strings.Join(lead, "; "), strings.Join(rest, "; "))
		t.end()
	}
	return t.out
}

func exportChapters(d api.SheetData) api.ExportTable {
	t := newTable("Chapters")
	t.column(exText, "Book", "Part", "Title")
	t.column(exNumber, "From page", "To page", "Pages", "Pages read", "Days", "Pages per day")
	t.column(exDate, "Finished on")
	for _, b := range d.Chapters {
		for _, p := range b.Parts {
			t.put(b.Book, p.Name, p.Title, p.Start, p.End, p.Pages, p.PagesRead, p.Days, p.PagesPerDay, p.FinishedOn)
			t.end()
		}
	}
	return t.out
}

func (w *World) exportRubric() api.ExportTable {
	t := newTable("Rubric")
	t.column(exText, "Version", "Name", "Version is")
	t.column(exDate, "Since")
	t.column(exText, "Part")
	t.column(exNumber, "From", "To")
	t.column(exText, "What it is made of", "Note")
	for _, r := range w.d.Rubrics {
		for _, c := range r.Components {
			made := c.Definition
			if len(c.Items) > 0 {
				items := []string{}
				for _, i := range c.Items {
					items = append(items, i.Name+" "+i.Worth.String())
				}
				made = strings.Join(items, ", ")
			}
			t.put(r.Code, r.Name, upperFirst(r.Status), date(r.Introduced), c.Name, exact(c.Min), exact(c.Max), made, c.Note)
			t.end()
		}
	}
	return t.out
}

func (w *World) exportSettings() api.ExportTable {
	t := newTable("Settings")
	t.column(exText, "Setting", "Value")
	s := w.d.Settings
	pace := "The app works it out"
	if s.PlanningPace.Valid {
		pace = s.PlanningPace.Decimal.String() + " pages a day"
	}
	for _, line := range [][2]string{
		{"The journey began on", w.start.Display()},
		{"Pace of the plan", pace},
		{"Stats count from day", strconv.Itoa(s.StatsFromDay)},
		{"Volumes out in English", strconv.Itoa(s.EnglishVolumes)},
	} {
		t.put(line[0], line[1])
		t.end()
	}
	return t.out
}
