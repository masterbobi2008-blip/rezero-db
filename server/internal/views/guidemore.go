package views

import (
	"slices"
	"strings"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/scoring"
)

// The second half of How it's calculated (phase 66): scores, the Shift, the
// queue, volumes and side stories, names, covers. As in guide.go, a number
// comes from the function behind the page it explains.

const (
	// queueBars is how many bars the queue's drawing has at most.
	queueBars = 15
	// bookletsFit is how many side stories the shelf's drawing holds one by
	// one; past it every volume has one block with their number.
	bookletsFit = 30
	// scoreFits is the narrowest piece, in percent, that holds a part's number
	// and its name under it, on a phone too.
	scoreFits = 21
	// pastHere is where on the scale the Shift's words go before the score.
	pastHere = 60
)

// partOfWhole is a part of a whole in percent; the whole must not be zero.
func partOfWhole(part, all decimal.Decimal) decimal.Decimal {
	return rounding.Div(part.Mul(hundred), all)
}

// --- Scores -----------------------------------------------------------------------

// scorePart is a part as it counts: v3's Top five times, Mid twice and Low
// once, each divided by 4; Craft, and every part of a sum, as it is.
type scorePart struct {
	name     string
	counts   decimal.Decimal
	modifier bool // added after the sum in v3
}

// scoreParts are the parts of a complete rating in the formula's order. They
// add up to the uncapped score.
func scoreParts(r *Rubric, values map[string]decimal.Decimal) []scorePart {
	places := partPlaces(r, values)
	weight := map[api.RubricStoryPartPlace]int64{
		api.RubricStoryPartPlaceTop: 5, api.RubricStoryPartPlaceMid: 2, api.RubricStoryPartPlaceLow: 1,
	}
	var out, after []scorePart
	order := map[string]int64{}
	for i, c := range r.Components {
		value := values[c.ID]
		times, weighed := weight[places[i]]
		switch {
		case weighed:
			out = append(out, scorePart{name: c.Name, counts: rounding.Div(value.Mul(decimal.NewFromInt(times)), decimal.NewFromInt(4))})
			order[c.Name] = -times
		case r.Formula == "v3":
			after = append(after, scorePart{name: c.Name, counts: value, modifier: true})
		default:
			out = append(out, scorePart{name: c.Name, counts: value})
		}
	}
	slices.SortStableFunc(out, func(a, b scorePart) int { return int(order[a.name] - order[b.name]) })
	return append(out, after...)
}

func scoreMaths(parts []scorePart, res scoring.Result, places int32) string {
	numbers := make([]string, len(parts))
	for i, p := range parts {
		numbers[i] = shownValue(p.counts, places)
	}
	return joinSigned(numbers) + " = " + shownValue(res.Uncapped, places)
}

// weighed says how a version's formula puts the parts together.
func weighed(r *Rubric) string {
	if r.Formula == "v3" {
		return "The highest counts five times, the middle one twice and the lowest once, and the sum is divided by 4."
	}
	return andList(partNames(r)) + " are added up."
}

func scoreSentences(r *Rubric) []string {
	if r.Formula != "v3" {
		return []string{weighed(r)}
	}
	var sorted []string
	for _, c := range r.Components {
		if c.Role == "yield" {
			sorted = append(sorted, c.Name)
		}
	}
	return []string{andList(sorted) + " are sorted from high to low.", weighed(r)}
}

// scored are the stories an example may be about: Completed, with a score made
// of something, the one rated last first.
func (g *guide) scored() []gave {
	var out []gave
	if g.w.current == nil {
		return nil
	}
	for _, x := range g.w.ratedWith(g.w.current) {
		if g.w.storyByWork[x.work].Status == "completed" && x.result.Uncapped.IsPositive() {
			out = append(out, x)
		}
	}
	slices.SortStableFunc(out, g.w.ratedLast)
	return out
}

// endsInHalf says whether a score lies exactly between two shown values.
func endsInHalf(score decimal.Decimal, places int32) bool {
	last := score.Shift(places + 1)
	return last.IsInteger() && last.Mod(ten).Equal(decimal.NewFromInt(5))
}

// scoreExample is the story of the topics Scores and Shift: one whose rounding
// ends in a half, else the one rated last.
func (g *guide) scoreExample() (gave, bool) {
	list := g.scored()
	if len(list) == 0 {
		return gave{}, false
	}
	for _, x := range list {
		if x.result.Score.Equal(x.result.Uncapped) && endsInHalf(x.result.Score, g.w.current.Decimals) {
			return x, true
		}
	}
	return list[0], true
}

func (g *guide) scores() api.GuideTopic {
	t := api.GuideTopic{Id: "scores", Name: "Scores", Lines: []string{}, Sentences: []string{}}
	r := g.w.current
	if r == nil {
		return waits(t, waitForScore)
	}
	t.Sentences = scoreSentences(r)
	x, ok := g.scoreExample()
	if !ok {
		if r.Formula == "v3" {
			t.Sentences = append(t.Sentences, modifierName(r)+" is added at the end.")
		}
		return waits(t, waitForScore)
	}
	parts := scoreParts(r, x.rating.Values)
	marks, small := scoreMarks(parts, x.result)
	t.About = some(g.w.d.Works[x.work].Title)
	t.Drawing = &api.GuideDrawing{Kind: api.GuideDrawingKindPieces, Marks: marks}
	t.Lines = []string{scoreMaths(parts, x.result, r.Decimals)}
	sc := score(x.result.Score, r.Decimals)
	t.Score = &sc
	t.Sentences = append(t.Sentences, aboutParts(parts, small)...)
	t.Sentences = append(t.Sentences, aboutRounding(x.result, r.Decimals)...)
	return t
}

// scoreMarks are the parts as pieces of a bar, and the names of the ones too
// narrow for theirs. What takes away lies over the bar's end.
func scoreMarks(parts []scorePart, res scoring.Result) (marks []api.GuideMark, small []string) {
	marks = []api.GuideMark{}
	added := decimal.Zero
	for _, p := range parts {
		if p.counts.IsPositive() {
			added = added.Add(p.counts)
		}
	}
	at := decimal.Zero
	for _, p := range parts {
		if !p.counts.IsPositive() {
			continue
		}
		size := partOfWhole(p.counts, added)
		m := guideMark(at, size)
		if size.GreaterThanOrEqual(decimal.NewFromInt(scoreFits)) {
			m.Label, m.Under = some(shownValue(p.counts, 2)), some(p.name)
		} else {
			small = append(small, p.name)
		}
		marks = append(marks, m)
		at = at.Add(size)
	}
	if left := decimal.Max(res.Uncapped, decimal.Zero); left.LessThan(added) {
		at := partOfWhole(left, added)
		m := guideMark(at, hundred.Sub(at))
		m.Look = look(api.GuideMarkLookAway)
		marks = append(marks, m)
	}
	return marks, small
}

// aboutParts names the pieces too narrow for a name, and says what the
// modifier does here.
func aboutParts(parts []scorePart, small []string) []string {
	modifier, value := "", decimal.Zero
	for _, p := range parts {
		if p.modifier {
			modifier, value = p.name, p.counts
		}
	}
	end := ""
	switch {
	case modifier == "":
	case value.IsZero():
		end = modifier + " is 0 here, so it adds nothing."
	case value.IsNegative():
		end = modifier + " is below 0 here, so it takes a piece away at the end."
	case !slices.Contains(small, modifier):
		end = modifier + " is added at the end."
	}
	var out []string
	switch len(small) {
	case 0:
	case 1:
		out = append(out, "The small piece here is "+small[0])
	case 2:
		out = append(out, "The two small pieces here are "+andList(small))
	default:
		out = append(out, "The small pieces here are "+andList(small))
	}
	if len(out) > 0 {
		if slices.Contains(small, modifier) {
			out[0] += ", which is added at the end"
		}
		out[0] += "."
	}
	if end != "" {
		out = append(out, end)
	}
	return out
}

func aboutRounding(res scoring.Result, places int32) []string {
	exact, shown := shownValue(res.Uncapped, places), rounding.Fixed(res.Score, places)
	switch {
	case res.Uncapped.GreaterThan(res.Score):
		return []string{"The sum is above " + res.Score.String() + ", so the score is kept at " + shown + "."}
	case endsInHalf(res.Score, places):
		return []string{exact + " lies exactly between two values, so it’s rounded up to " + shown + "."}
	case !rounding.Round(res.Score, places).Equal(res.Score):
		return []string{exact + " is rounded to " + shown + "."}
	}
	return nil
}

// --- The Shift ----------------------------------------------------------------------

// scoreOf is a score with the number of decimals its version shows.
type scoreOf struct {
	score  decimal.Decimal
	places int32
}

// shiftMaths is the later score minus the earlier one, unrounded, and the Shift
// it shows as.
func shiftMaths(from, to scoreOf) string {
	shown, _ := shiftWords(scoring.Shift(from.score, to.score))
	return shownValue(from.score, from.places) + " − " + shownValue(to.score, to.places) + " = " +
		shownValue(from.score.Sub(to.score), 2) + ", shown as " + shown
}

// otherVersion is a story's complete rating on another version: an Archived
// one before a Draft.
func (w *World) otherVersion(work string) (r *Rubric, res scoring.Result, ok bool) {
	for _, x := range w.d.Ratings[work] {
		rub := w.rubrics[x.Rubric]
		if rub == nil || rub == w.current {
			continue
		}
		if s, done := rate(rub, x.Values); done && (!ok || (r.Status == "draft" && rub.Status != "draft")) {
			r, res, ok = rub, s, true
		}
	}
	return r, res, ok
}

func (g *guide) shift() api.GuideTopic {
	t := api.GuideTopic{
		Id: "shift", Name: "Older versions, Shift and Drafts", Lines: []string{},
		Sentences: []string{
			"Shift says how far a score moved between two versions of your rubric.",
			"It’s worked out from the exact scores and rounded only at the end.",
			"For a Draft it’s the Draft’s score minus today’s, so ▲ means the Draft scores it higher.",
			"Only the Current version counts anywhere else in the app.",
		},
	}
	list := g.scored()
	if first, ok := g.scoreExample(); ok {
		list = slices.Insert(list, 0, first) // the same story, if it has two versions
	}
	for _, x := range list {
		rub, res, ok := g.w.otherVersion(x.work)
		if !ok {
			continue
		}
		now, older := scoreOf{x.result.Score, g.w.current.Decimals}, scoreOf{res.Score, rub.Decimals}
		from, to := now, older
		if rub.Status == "draft" {
			from, to = older, now
		}
		t.About = some(g.w.d.Works[x.work].Title)
		t.Lines = []string{shiftMaths(from, to)}
		t.Drawing = shiftDrawing(now, older, scoring.Shift(from.score, to.score))
		return t
	}
	return waits(t, waitForShift)
}

func shiftDrawing(now, older scoreOf, shift scoring.ShiftResult) *api.GuideDrawing {
	place := func(d decimal.Decimal) decimal.Decimal { return d.Mul(ten) } // 0 to 10, in percent
	low, high := decimal.Min(now.score, older.score), decimal.Max(now.score, older.score)
	way := guideMark(place(low), place(high.Sub(low)))
	way.Look = look(api.GuideMarkLookWay)
	was := guideMark(place(older.score), decimal.Zero)
	was.Look, was.Label = look(api.GuideMarkLookOlder), some(rounding.Fixed(older.score, older.places))
	is := guideMark(place(now.score), decimal.Zero)
	sc := score(now.score, now.places)
	is.Score = &sc
	words, _ := shiftWords(shift)
	d := &api.GuideDrawing{
		Kind: api.GuideDrawingKindScale, Marks: []api.GuideMark{way, was, is}, Whole: &words, From: some("0"), To: some("10"),
	}
	if place(older.score).GreaterThan(decimal.NewFromInt(pastHere)) {
		d.Flip = some(true)
	}
	return d
}

// --- The queue ------------------------------------------------------------------------

// queueDays is how many days the plan takes, today included.
func (w *World) queueDays() int {
	return w.plan.FinishDay - journey.DayNumber(w.start, w.today) + 1
}

// queueMaths divides the pages left by the pace. The days are shown with one
// decimal, or with as many as it takes to see why they are rounded up.
func (w *World) queueMaths() string {
	days := w.plan.Pace.DaysFor(w.plan.PagesLeft)
	places := int32(1)
	for places < 4 && !rounding.Round(days, places).Ceil().Equal(days.Ceil()) {
		places++
	}
	pace := fixed(w.plan.Pace.Value(), 2)
	if !w.plan.Pace.Measured {
		pace = shortPace(w.plan.Pace.Value())
	}
	return whole(w.plan.PagesLeft) + " ÷ " + pace + " a day = " + fixed(days, places) + ", so " + count(w.queueDays(), "day")
}

func (g *guide) queue() api.GuideTopic {
	w := g.w
	own := "If you set a planning pace, the app uses that instead."
	if w.d.Settings.PlanningPace.Valid {
		own = "You set a planning pace, so the app uses that one."
	}
	t := api.GuideTopic{
		Id: "queue", Name: "When the queue will be finished", Lines: []string{},
		Sentences: []string{
			"The pages left in your queue are divided by your pace, and today is the first of those days.",
			"A book you’ve started counts only what it has left.",
			"Changing the order moves the date of each book, but not the last one.",
			own,
		},
	}
	switch {
	case w.plan.FinishDay > 0:
	case w.plan.PagesLeft > 0: // no pace to divide by yet
		return waits(t, waitForPages)
	default:
		return waits(t, waitForQueue)
	}
	days := w.queueDays()
	d := api.GuideDrawing{
		Kind: api.GuideDrawingKindSteps, Marks: []api.GuideMark{},
		From: some("today, " + pagesText(w.plan.PagesLeft) + " left"),
	}
	if days > 1 {
		d.To = some(w.plan.FinishDate.Short())
	}
	bars := min(days, queueBars)
	for i := range bars {
		d.Marks = append(d.Marks, guideMark(percent(i, bars), percent(bars-i, bars)))
	}
	t.Drawing = &d
	t.Lines = []string{w.queueMaths(), "The last day is " + w.plan.FinishDate.Display()}
	return t
}

// --- Volumes and side stories -------------------------------------------------------------

// finishedAfter is how many finished side stories stand after each volume
// begun, and how many after none.
func (w *World) finishedAfter() (volumes []volumeCard, after map[int]int, none int) {
	after = map[int]int{}
	for _, s := range w.d.Stories {
		if s.Status == "completed" {
			after[w.storyVolume(s)]++
		}
	}
	for _, c := range w.listed() {
		if c.begun() || after[c.Number] > 0 {
			volumes = append(volumes, c)
		}
	}
	return volumes, after, after[0]
}

// sideStoriesMaths adds them up volume by volume; "" without one. more is the
// line about those after no volume.
func (w *World) sideStoriesMaths() (line, more string) {
	volumes, after, none := w.finishedAfter()
	numbers, sum := make([]string, len(volumes)), 0
	for i, c := range volumes {
		numbers[i] = whole(after[c.Number])
		sum += after[c.Number]
	}
	switch {
	case sum == 0:
		return "", ""
	case len(numbers) == 1:
		line = whole(sum) + " finished after " + volumes[0].name()
	default:
		line = strings.Join(numbers, " + ") + " = " + whole(sum) + " finished"
	}
	if none > 0 {
		more = whole(none) + " more after no volume"
	}
	return line, more
}

func (g *guide) sideStories() api.GuideTopic {
	t := api.GuideTopic{
		Id: "volumes-and-side-stories", Name: "Volumes and side stories", Lines: []string{},
		Sentences: []string{
			"A side story belongs to the last volume you had started when you first read it.",
			"The app takes that from your log.",
			"You can choose another volume for a story, and your choice always wins.",
		},
	}
	line, more := g.w.sideStoriesMaths()
	if line == "" {
		return waits(t, waitForStory)
	}
	volumes, after, none := g.w.finishedAfter()
	d := api.GuideDrawing{Kind: api.GuideDrawingKindShelf, Marks: []api.GuideMark{}, Key: some("Dashed: side stories read after it")}
	sum := -none
	for _, n := range after {
		sum += n
	}
	if sum > bookletsFit {
		d.More = some(true)
	}
	for i, c := range volumes {
		m := guideMark(percent(i, len(volumes)), percent(1, len(volumes)))
		m.Label, m.Stories = some(whole(c.Number)), some(after[c.Number])
		d.Marks = append(d.Marks, m)
	}
	t.Drawing, t.Lines = &d, []string{line}
	if more != "" {
		t.Lines = append(t.Lines, more)
	}
	return t
}

// --- Names and covers ---------------------------------------------------------------------

// names has no example of his: a name could be somebody (the run's plan, 7).
func (g *guide) names() api.GuideTopic {
	before, after := guideMark(decimal.Zero, decimal.Zero), guideMark(decimal.Zero, decimal.Zero)
	before.Label, before.Under = some("nothing"), some("before you meet them")
	after.Label, after.Under = some("Name"), some("after")
	return api.GuideTopic{
		Id: "characters", Name: "Characters, locations, camps", Lines: []string{},
		Drawing: &api.GuideDrawing{Kind: api.GuideDrawingKindMet, Marks: []api.GuideMark{before, after}},
		Sentences: []string{
			"A name appears once you’ve met it: in a volume you’ve finished, in a story you’ve started, or because you added it yourself.",
			"Until then it isn’t shown or counted anywhere.",
			"The counts beside a name come from the stories it’s linked to.",
		},
	}
}

func (g *guide) covers() api.GuideTopic {
	t := api.GuideTopic{
		Id: "covers", Name: "Covers and files", Lines: []string{},
		Sentences: []string{
			"A volume’s cover appears once you’ve finished the volume before it.",
			"Until then you see only its number, and its chapter titles stay hidden too.",
			"A side story’s cover appears once you’ve started a story from that book, or finished the volume it comes after.",
			"Files you add to a story keep their own name.",
		},
	}
	if g.w.d.Settings.ShowAllCovers {
		t.Sentences = append(t.Sentences, "In Settings you chose to show all covers, so none is hidden now.")
	}
	at := g.w.position
	d := api.GuideDrawing{Kind: api.GuideDrawingKindCovers, Marks: []api.GuideMark{}}
	for i, under := range []string{"finished", "next", "later"} {
		n := at + i
		if !slices.ContainsFunc(g.w.listed(), func(c volumeCard) bool { return c.Number == n }) {
			continue
		}
		m := guideMark(decimal.Zero, decimal.Zero)
		m.Label, m.Under = some(whole(n)), some(under)
		if i == 2 {
			m.Look = look(api.GuideMarkLookDashed)
		}
		d.Marks = append(d.Marks, m)
	}
	t.Drawing = &d
	return t
}

// --- The Google Sheet ---------------------------------------------------------------------

// sheet is the fourteenth topic (phase 71). The page draws the app and the sheet
// with an arrow each way; there is nothing of his in it but the last push.
func (g *guide) sheet() api.GuideTopic {
	return api.GuideTopic{
		Id: "sheet", Name: "The Google Sheet", Lines: []string{},
		Drawing: &api.GuideDrawing{Kind: api.GuideDrawingKindSheet, Marks: []api.GuideMark{}},
		Sentences: []string{
			"The app is the original, and your sheet is its copy.",
			"A few seconds after every change the app writes your reading and your scores into it.",
			"Back into the app comes only what you pull and tick yourself.",
			"The app never writes into cells that are yours.",
		},
	}
}

// GuidePushed adds the last push to the sheet's topic; a sheet never written has none.
// It says the whole date, because a kept copy of the page may be read later.
func GuidePushed(v api.GuideView, s SheetNow) api.GuideView {
	if !s.Linked || s.Good == nil {
		return v
	}
	line := "Last push: " + calendar.InSofia(s.Good.At).Display() + ", " + calendar.ClockInSofia(s.Good.At)
	for i := range v.Topics {
		if v.Topics[i].Id == "sheet" {
			v.Topics[i].Lines = []string{line}
		}
	}
	return v
}
