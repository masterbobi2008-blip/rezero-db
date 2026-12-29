package views

import (
	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
)

// The lines of maths, one function each, used by the page How it's calculated
// (guide.go) and by the info icons on the pages themselves (phase 66): an icon
// says the line of the number it stands beside, with one sentence of its topic.

func (w *World) dayMaths() string {
	return w.today.Display() + " − " + w.start.Display() + " + 1 = " + whole(journey.DayNumber(w.start, w.today))
}

func paceMaths(st journey.Stats, today int) string {
	return whole(st.TotalPages) + " ÷ " + whole(today) + " = " + paceText(st.TotalPages, today) + " a day"
}

func weekMaths(st journey.Stats, pages int) string {
	return whole(pages) + " ÷ 7 = " + fixed(st.Last7DaysPace, journey.PaceDecimals) + " a day"
}

// streakOf is where the current streak begins and ends in the counted days: it
// ends today, or yesterday while nothing is logged today.
func streakOf(st journey.Stats) (from, end int) {
	end = len(st.Days) - 1
	if st.PagesToday == 0 {
		end--
	}
	return end - st.CurrentStreak + 1, end
}

func streakMaths(st journey.Stats) string {
	from, end := streakOf(st)
	return fromTo(st.Days[from].Date, st.Days[end].Date) + " = " + count(st.CurrentStreak, "day") + " in a row"
}

func restMaths(st journey.Stats) string {
	return count(st.DaysCounted, "day") + " − " + count(st.ReadingDays, "reading day") + " = " + count(st.RestDays, "rest day")
}

func bookMaths(p journey.Progress) string {
	return count(p.LastDay-p.ReadDay+1, "day") + " − " + count(len(p.DaysNotRead), "rest day") + " = " + count(p.DaysTaken, "reading day")
}

func arcMaths(a journeyArc) string {
	return "Day " + whole(a.End) + " − day " + whole(a.Start) + " + 1 = " + count(a.Length(), "day")
}

// --- The icons --------------------------------------------------------------------

func (w *World) dayInfo() *api.GuideInfo {
	return &api.GuideInfo{
		Topic: "journey-day", Name: "Journey day", Label: "How the journey day is calculated",
		Line: w.dayMaths(), Sentence: "The day you started is day 1, so one is added at the end.",
	}
}

// Nothing logged yet: no line, so no icon. The same goes for every one below.

func paceInfo(st journey.Stats, today int) *api.GuideInfo {
	if st.TotalPages == 0 {
		return nil
	}
	return &api.GuideInfo{
		Topic: "pace", Name: "Pace", Label: "How your pace is calculated",
		Line: paceMaths(st, today), Sentence: "Your pace shares all your pages out over every day of the journey, rest days too.",
	}
}

func readingDaysInfo(st journey.Stats) *api.GuideInfo {
	if st.TotalPages == 0 {
		return nil
	}
	return &api.GuideInfo{
		Topic: "streaks", Name: "Streaks and rest days", Label: "How your reading days are calculated",
		Line: restMaths(st), Sentence: "A day with at least one page is a reading day.",
	}
}

func streakInfo(st journey.Stats) *api.GuideInfo {
	if st.CurrentStreak == 0 {
		return nil
	}
	return &api.GuideInfo{
		Topic: "streaks", Name: "Streaks and rest days", Label: "How your streak is calculated",
		Line: streakMaths(st), Sentence: "Today never ends it before the day is over.",
	}
}

func (w *World) weekInfo(st journey.Stats) *api.GuideInfo {
	if st.TotalPages == 0 {
		return nil
	}
	pages := 0
	for _, s := range w.sessions {
		if ago := w.today.DaysSince(s.Date); ago >= 0 && ago < 7 {
			pages += s.Pages()
		}
	}
	return &api.GuideInfo{
		Topic: "home-and-stats", Name: "Home and Stats", Label: "How the last 7 days are calculated",
		Line: weekMaths(st, pages), Sentence: "The last 7 days are today and the six days before it, always shared out over 7.",
	}
}

func (w *World) queueInfo() *api.GuideInfo {
	if w.plan.FinishDay == 0 {
		return nil
	}
	return &api.GuideInfo{
		Topic: "queue", Name: "When the queue will be finished", Label: "How the finish date is calculated",
		Line: w.queueMaths(), Sentence: "The pages left in your queue are divided by your pace, and today is the first of those days.",
	}
}

func arcInfo(a journeyArc) *api.GuideInfo {
	return &api.GuideInfo{
		Topic: "arcs", Name: "Arcs and the timeline", Label: "How this arc’s days are calculated",
		Line: arcMaths(a), Sentence: "An arc starts on the first day of its first volume.",
	}
}

func bookInfo(p journey.Progress) *api.GuideInfo {
	if !p.Started {
		return nil
	}
	return &api.GuideInfo{
		Topic: "started-finished-days", Name: "Started, finished, days", Label: "How the days read are calculated",
		Line: bookMaths(p), Sentence: "The days in between that you didn’t read it are left out.",
	}
}

func (w *World) sideStoriesInfo() *api.GuideInfo {
	line, _ := w.sideStoriesMaths()
	if line == "" {
		return nil
	}
	return &api.GuideInfo{
		Topic: "volumes-and-side-stories", Name: "Volumes and side stories", Label: "How a side story gets its volume",
		Line: line, Sentence: "A side story belongs to the last volume you had started when you first read it.",
	}
}

func scoreInfo(r *Rubric, values map[string]decimal.Decimal) *api.GuideInfo {
	res, done := rate(r, values)
	if !done {
		return nil
	}
	return &api.GuideInfo{
		Topic: "scores", Name: "Scores", Label: "How the score is calculated",
		Line: scoreMaths(scoreParts(r, values), res, r.Decimals), Sentence: weighed(r),
	}
}

// shiftInfoOf is about a story's Shift on another version than the Current one.
func shiftInfoOf(other, current *Rubric, was, now decimal.Decimal) *api.GuideInfo {
	from, to := scoreOf{now, current.Decimals}, scoreOf{was, other.Decimals}
	if other.Status == "draft" {
		from, to = to, from
	}
	return &api.GuideInfo{
		Topic: "shift", Name: "Older versions, Shift and Drafts", Label: "How the Shift is calculated",
		Line: shiftMaths(from, to), Sentence: "It’s worked out from the exact scores and rounded only at the end.",
	}
}
