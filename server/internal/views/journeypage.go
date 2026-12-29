package views

import (
	"slices"
	"strconv"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/chapters"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The Journey page, ready to show (phase 49, docs/design/journey-picks.md): one
// line of days per arc. The arcs, the blocks and their days are the timeline's
// (03, "The timeline"), so gen 1's numbers stay: a re-read and "Something else"
// count nowhere here, and a stretch ends on its last reading day. The page
// works nothing out; a place on the picture is a percent of its width.

// lowArcs is from how many arcs on every line is drawn lower (the picks).
const lowArcs = 5

// journeyBlock is one volume, or the side stories after it, with its words.
type journeyBlock struct {
	journey.Block
	pages int
	// running says that the stretch isn't over: the volume is being read, or no
	// later volume has begun.
	running bool
}

func (b journeyBlock) id() string {
	if b.Side {
		return "after-" + strconv.Itoa(b.Volume)
	}
	return "volume-" + strconv.Itoa(b.Volume)
}

func (b journeyBlock) kind() api.JourneyBlockKind {
	if b.Side {
		return api.JourneyBlockKindSide
	}
	return api.JourneyBlockKindVolume
}

// title is the block's heading: "Volume 5", "Side stories after Volume 6".
func (b journeyBlock) title() string {
	if b.Side {
		return "Side stories after " + volumeName(b.Volume)
	}
	return volumeName(b.Volume)
}

type journeyArc struct {
	journey.Arc
	line    journey.Line
	blocks  []journeyBlock // only those with something read
	current bool
	pages   int
}

func (a journeyArc) id() string   { return "arc-" + strconv.Itoa(a.Number) }
func (a journeyArc) name() string { return reveal.ArcLabel(a.Number) }

// journeyPage is one request's working for the page.
type journeyPage struct {
	w       *World
	today   int
	waiting bool // nothing at all is logged today
	arcs    []journeyArc
	scale   int
	// What was read on a day, in pages: a volume's, and side stories'.
	volume, side map[int]int
	// ended are the parts of a volume finished on a day, by volume and day.
	ended map[int]map[int][]chapters.Info
	// read is what each block read on a day, in pages; reads what was read at
	// all, work by work; finished the day each work was finished on.
	read     map[string]map[int]int
	reads    map[int][]journeyRead
	finished map[string]int
}

func (w *World) journeyPage() *journeyPage {
	p := &journeyPage{
		w: w, today: journey.DayNumber(w.start, w.today), waiting: true,
		volume: map[int]int{}, side: map[int]int{}, ended: map[int]map[int][]chapters.Info{},
		read: map[string]map[int]int{}, reads: w.readsOf(), finished: map[string]int{},
	}
	latest, begun := 0, 0 // the volume begun last, and its day
	reading := map[int]bool{}
	for _, v := range w.volumes {
		g := w.progress(v.AsWork())
		if !g.Started {
			continue
		}
		reading[v.Number] = !g.LastPageLogged
		if g.ReadDay >= begun {
			latest, begun = v.Number, g.ReadDay
		}
		p.ended[v.Number] = w.partsEnded(v)
	}
	arcs := journey.Timeline(w.start, w.today, w.volumes, w.sessions)
	sideOf := map[int]string{} // day → its side block
	for _, a := range arcs {
		for _, b := range a.Blocks {
			for _, d := range b.Days {
				if b.Side {
					sideOf[d] = journeyBlock{Block: b}.id()
				}
			}
		}
	}
	for _, s := range w.sessions {
		if s.Date == w.today {
			p.waiting = false
		}
		day := journey.DayNumber(w.start, s.Date)
		id := ""
		switch s.Kind {
		case journey.Mainline:
			if v, ok := w.volByWork[s.Work]; ok {
				id = "volume-" + strconv.Itoa(v.Number)
				p.volume[day] += s.Pages()
			}
		case journey.SideContent:
			// Before any volume was begun it belongs to no block, and counts in none.
			if id = sideOf[day]; id != "" {
				p.side[day] += s.Pages()
			}
		}
		if id == "" {
			continue
		}
		if p.read[id] == nil {
			p.read[id] = map[int]int{}
		}
		p.read[id][day] += s.Pages()
	}
	var lines []journey.Line
	for i, a := range arcs {
		out := journeyArc{Arc: a, current: i == len(arcs)-1, line: a.Line(p.today, p.waiting)}
		for _, b := range a.Blocks {
			if len(b.Days) == 0 {
				continue // a volume ahead stays unnamed
			}
			block := journeyBlock{Block: b, running: reading[b.Volume]}
			if b.Side {
				block.running = b.Volume == latest
			}
			for _, n := range p.read[block.id()] {
				block.pages += n
			}
			out.pages += block.pages
			out.blocks = append(out.blocks, block)
		}
		p.arcs = append(p.arcs, out)
		lines = append(lines, out.line)
	}
	p.scale = journey.Scale(lines)
	return p
}

// partsEnded are a volume's parts by the day each was finished on.
func (w *World) partsEnded(v journey.Volume) map[int][]chapters.Info {
	out := map[int][]chapters.Info{}
	m, _, ok := w.chapterMap(v.AsWork())
	if !ok {
		return out
	}
	for i, r := range m.Read(w.start, w.sessions) {
		if r.Finished() {
			out[r.FinishedDay] = append(out[r.FinishedDay], m.Parts[i])
		}
	}
	return out
}

// place is a number of units as a percent of the picture's width.
func (p *journeyPage) place(units decimal.Decimal) wire.Decimal {
	percent := rounding.Div(units.Mul(decimal.NewFromInt(100)), decimal.NewFromInt(int64(p.scale)))
	return wire.NewDecimal(rounding.Round(percent, 4))
}

func units(n int) decimal.Decimal { return decimal.NewFromInt(int64(n)) }

func (p *journeyPage) date(day int) calendar.Date { return journey.DateOf(p.w.start, day) }

// Journey is the Journey page.
func (w *World) Journey() api.JourneyView {
	p := w.journeyPage()
	out := api.JourneyView{
		Day: whole(p.today), Title: "Day " + whole(p.today) + " of your journey",
		Line:      w.today.Display() + ", started on " + w.start.Display(),
		ShortLine: "since " + w.start.Display(),
		Low:       len(p.arcs) >= lowArcs, Waiting: p.waiting, DayWidth: p.place(units(1)),
		Arcs: []api.JourneyArc{}, Rows: []api.JourneyRow{},
	}
	if p.today == 1 {
		out.Line = "It starts today, " + w.start.Display()
		out.ShortLine = out.Line
	}
	reading := false
	for _, c := range w.listed() {
		switch c.state {
		case api.VolumeStateReading:
			reading = true
		case api.VolumeStateNext:
			out.Next = &api.JourneyNext{Number: c.Number, Name: c.name(), Words: "is next"}
		}
	}
	if reading {
		out.Next = nil
	}
	for _, a := range p.arcs {
		out.Started = out.Started || len(a.blocks) > 0
		out.Arcs = append(out.Arcs, p.arc(a, out.Next != nil))
		out.Rows = append(out.Rows, p.rows(a)...)
	}
	return out
}

func (p *journeyPage) arc(a journeyArc, next bool) api.JourneyArc {
	length := count(a.Length(), "day")
	if a.current {
		length += " so far"
	}
	out := api.JourneyArc{
		Id: a.id(), Name: a.name(), Label: a.name() + ", " + length, Current: a.current,
		End: p.place(units(a.line.End)), Days: []api.JourneyDay{}, Breaks: []api.JourneyBreak{},
		Blocks: []api.JourneyBlock{}, Panel: p.panel(a),
	}
	if a.current {
		out.Info = arcInfo(a)
	}
	if !a.current || !next {
		out.Words = &length
	}
	at := map[int]decimal.Decimal{} // where each of the arc's days stands
	for _, d := range a.line.Days {
		at[d.Day] = d.At
		out.Days = append(out.Days, p.day(d))
	}
	for _, b := range a.line.Breaks {
		out.Breaks = append(out.Breaks, api.JourneyBreak{
			Day: b.From, At: p.place(units(b.At)), Width: p.place(units(journey.BreakDays)),
			Words: count(b.Days(), "day"), Short: whole(b.Days()), Now: b.Now,
		})
	}
	for _, b := range a.blocks {
		// A volume read out of order may reach past its own arc's line.
		inside := func(day int) int { return min(max(day, a.Start), a.End) }
		from := inside(b.From())
		if b.Side {
			// Side stories stand where no volume shares their day.
			if i := slices.IndexFunc(b.Days, func(d int) bool { return p.volume[d] == 0 }); i >= 0 {
				from = inside(b.Days[i])
			}
		}
		block := api.JourneyBlock{
			Id: b.id(), Kind: b.kind(), Number: b.Volume, Day: inside(b.From()),
			Label: b.title() + ", " + count(b.Active(), "reading day"),
			At:    p.place(at[from]), Width: p.place(at[inside(b.To())].Sub(at[from]).Add(units(1))),
			Reading: !b.Side && b.running, Panel: p.blockPanel(a, b),
		}
		if !b.Side {
			block.Image = p.w.spineImage(b.Volume)
		}
		out.Blocks = append(out.Blocks, block)
	}
	return out
}

func (p *journeyPage) day(d journey.LineDay) api.JourneyDay {
	volume, side := p.volume[d.Day], p.side[d.Day]
	out := api.JourneyDay{Day: d.Day, At: p.place(d.At), Kind: api.JourneyDayKindNone, Shade: journey.Shade(volume + side)}
	switch {
	case volume > 0 && side > 0:
		out.Kind = api.JourneyDayKindBoth
	case volume > 0:
		out.Kind = api.JourneyDayKindVolume
	case side > 0:
		out.Kind = api.JourneyDayKindSide
	case d.Cut:
		out.Kind = api.JourneyDayKindCut
	case d.Day == p.today && p.waiting:
		out.Kind = api.JourneyDayKindToday
	}
	for _, ended := range p.ended {
		out.Finished = out.Finished || len(ended[d.Day]) > 0
	}
	p.words(&out, d.Day, volume+side)
	return out
}

// panel is an opened arc: its dates, and how its days were spent.
func (p *journeyPage) panel(a journeyArc) api.JourneyArcPanel {
	out := api.JourneyArcPanel{
		Title: a.name(), Dates: dateRange(p.date(a.Start), p.date(a.End)),
		Line:   count(a.Length(), "day") + ", " + pagesText(a.pages),
		Pieces: []api.JourneyPiece{}, Numbers: p.numbers(a, a.Days, a.NotRead),
	}
	if a.current {
		out.Dates += ", so far"
	}
	days := map[api.JourneyPieceKind]int{api.JourneyPieceKindNone: len(a.NotRead)}
	for _, d := range a.Days {
		switch volume, side := p.volume[d] > 0, p.side[d] > 0; {
		case volume && side:
			days[api.JourneyPieceKindBoth]++
		case volume:
			days[api.JourneyPieceKindVolume]++
		default:
			days[api.JourneyPieceKindSide]++
		}
	}
	for _, piece := range []struct {
		kind  api.JourneyPieceKind
		words string
	}{
		{api.JourneyPieceKindVolume, "with a volume"}, {api.JourneyPieceKindSide, "with side stories"},
		{api.JourneyPieceKindBoth, "with both"}, {api.JourneyPieceKindNone, "not read"},
	} {
		if n := days[piece.kind]; n > 0 {
			out.Pieces = append(out.Pieces, api.JourneyPiece{Kind: piece.kind, Days: n, Words: whole(n) + " " + piece.words})
		}
	}
	return out
}

// rows is an arc in the table: each volume and its side stories, then the arc.
func (p *journeyPage) rows(a journeyArc) []api.JourneyRow {
	if len(a.blocks) == 0 {
		return nil
	}
	var out []api.JourneyRow
	row := func(id, name, dates string, read, notRead, pages int) api.JourneyRow {
		return api.JourneyRow{
			Id: id, Name: name, Dates: dates, Days: whole(read + notRead), Read: whole(read),
			NotRead: whole(notRead), Pages: whole(pages), PerDay: paceText(pages, read),
		}
	}
	for _, b := range a.blocks {
		name := b.title()
		if b.Side {
			name = "Side stories"
		}
		out = append(out, row(b.id(), name, p.shortDates(b.From(), b.To(), b.running), b.Active(), b.Inactive(), b.pages))
	}
	total := row(a.id(), a.name(), p.shortDates(a.Start, a.End, a.current), len(a.Days), len(a.NotRead), a.pages)
	total.Total = true
	return append(out, total)
}

// paceText is pages a day read: "20.3", "–" without a day.
func paceText(pages, days int) string {
	if pace := journey.Pace(pages, days); pace.Valid {
		return fixed(pace.Decimal, journey.PaceDecimals)
	}
	return "–"
}

// shortDates is a stretch's dates in the table: "6 Sep – 24 Sep", "since 20 Aug".
// The year is left out while the whole journey stands in one.
func (p *journeyPage) shortDates(from, to int, running bool) string {
	a, b := p.date(from), p.date(to)
	oneYear := p.w.start.Year() == p.w.today.Year()
	switch {
	case running && oneYear:
		return "since " + a.Short()
	case running:
		return "since " + a.Display()
	case !oneYear:
		return dateRange(a, b)
	case a == b:
		return a.Short()
	}
	return a.Short() + " – " + b.Short()
}
