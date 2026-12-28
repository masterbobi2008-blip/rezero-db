package views

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

func TestMadeUpViews(t *testing.T) {
	checkMadeUpViews(t, MadeUp())
}

// checkMadeUpViews checks every view of the made-up journey (reading
// position Volume 6): the numbers, and that no hidden value (CANARY#) is in
// any answer. Stories are found by title, so the same checks run on the
// in-memory journey and on the one read back from a database.
func checkMadeUpViews(t *testing.T, d *Data) {
	t.Helper()
	w := Build(d, testNow)
	answers := 0
	noCanary := func(where string, v any) {
		t.Helper()
		b, err := json.Marshal(v)
		if err != nil {
			t.Fatalf("%s: %v", where, err)
		}
		answers++
		if hasCanary(string(b)) {
			t.Errorf("%s: a hidden value leaked into the answer", where)
		}
	}

	home := w.Home()
	noCanary("home", home)
	side := w.SideContent()
	noCanary("side content", side)
	daily := w.DailyLog()
	noCanary("daily log", daily)
	for _, m := range daily.Calendar.Months {
		page, err := w.DiaryPage(m.Key, "", "")
		if err != nil {
			t.Fatalf("diary %s: %v", m.Key, err)
		}
		noCanary("diary "+m.Key, page)
	}
	ids := map[string]string{}
	stories := map[string]api.StoryView{}
	for _, row := range side.Stories {
		ids[row.Title] = row.Id
		v, err := w.Story(row.Id)
		if err != nil {
			t.Fatalf("story %s: %v", row.Id, err)
		}
		noCanary("story "+row.Id, v)
		stories[row.Title] = v
	}
	// Every work's pages preview, chapter names included.
	works := []string{}
	for _, v := range d.Volumes {
		works = append(works, v.Work)
	}
	works = append(works, mapValues(ids)...)
	for _, id := range works {
		from, to := 1, 40
		p, err := w.PagesPreview(api.PagesPreviewRequest{Work: id, PagesFrom: &from, PagesTo: &to})
		if err != nil {
			t.Fatalf("pages preview %s: %v", id, err)
		}
		noCanary("pages preview "+id, p)
	}
	if len(side.Stories) != 16 || answers < 2+16+46 {
		t.Fatalf("checked %d stories in %d answers; want 16 stories", len(side.Stories), answers)
	}

	t.Run("Home", func(t *testing.T) {
		if home.ReadingPosition != 6 || home.JourneyDay != 164 || home.Greeting != api.Afternoon {
			t.Errorf("position %d, day %d, greeting %s; want 6, 164 (11 Dec 2026), afternoon",
				home.ReadingPosition, home.JourneyDay, home.Greeting)
		}
		if home.Current == nil || home.Current.Title != titleOf(10) || home.Current.Kind != api.WorkKindStory {
			t.Errorf("currently reading %+v; want the made-up story being read", home.Current)
		} else if p := home.Current.Progress; p.PagesDone != 15 || p.TextPages != 30 || p.NextPage != 16 {
			t.Errorf("its progress %d / %d, next %d; want 15 / 30, next 16", p.PagesDone, p.TextPages, p.NextPage)
		}
		if home.UpNext == nil || home.UpNext.Title != "Volume 7" || !home.UpNext.Cover.Shown && home.UpNext.Cover.Placeholder != nil {
			t.Errorf("up next %+v; want Volume 7 (reached: no placeholder)", home.UpNext)
		}
		if home.QueueFinishes == nil {
			t.Error("the queue has no finish date")
		}
		if len(home.Shelf.Volumes) != 6 || *home.Shelf.NextVolume != 7 || home.Shelf.CompletedStories != 9 {
			t.Errorf("shelf: %d volumes, next %v, %d stories; want 6, 7, 9",
				len(home.Shelf.Volumes), home.Shelf.NextVolume, home.Shelf.CompletedStories)
		}
		if len(home.Week.Days) != 7 || home.Week.PagesToday != 0 || home.Week.LastReadingDate == nil {
			t.Errorf("week: %+v", home.Week)
		}
	})

	t.Run("Side content", func(t *testing.T) {
		want := map[api.StoryStatus]int{api.StoryStatusUpcoming: 4, api.StoryStatusReading: 1, api.StoryStatusCompleted: 9, api.StoryStatusBypassed: 1, api.StoryStatusDropped: 1}
		for _, s := range side.Statuses {
			if s.Count != want[s.Status] {
				t.Errorf("%s: %d stories, want %d", s.Status, s.Count, want[s.Status])
			}
		}
		if len(side.Arcs) != 10 || side.Arcs[3].Arc.Label != "Arc 4" || side.Arcs[3].Stories != 0 {
			t.Errorf("arc banners: %+v", side.Arcs)
		}
		if side.Arcs[0].Arc.Label != "The Lantern Road (made up)" {
			t.Errorf("Arc 1's label %q: its first volume is reached, so its name shows", side.Arcs[0].Arc.Label)
		}
		// The Lantern Keeper's Errand: 0.7, 1.1, 0.3, craft −0.50 → Yield
		// (5 × 1.1 + 2 × 0.7 + 0.3) ÷ 4 = 1.8 → 1.3 → "1.30", red.
		for _, row := range side.Stories {
			if row.Title != titleOf(1) {
				continue
			}
			if row.Score == nil || row.Score.Score.Exact.String() != "1.3" || row.Score.Score.Shown != "1.30" ||
				row.Score.Score.Band.Name != api.Red || row.Score.ShowUncapped {
				t.Errorf("its score %+v; want exact 1.3, shown 1.30, red", row.Score)
			}
		}
		for _, row := range side.Stories {
			if row.Score != nil && row.Score.Score.Shown != rounding.Fixed(row.Score.Score.Exact.Value(), 2) {
				t.Errorf("%s: shown %s isn't its exact %s rounded", row.Title, row.Score.Score.Shown, row.Score.Score.Exact)
			}
		}
	})

	t.Run("Story pages", func(t *testing.T) {
		// Story 14 is upcoming, after a volume not finished and not the
		// queue's current item: its hidden people and chapter titles leave
		// no trace (and no count).
		s := stories[titleOf(14)]
		if len(s.Characters) != 2 || len(s.Locations) != 1 {
			t.Errorf("story 14 shows %d characters and %d places; want only the met ones, 2 and 1", len(s.Characters), len(s.Locations))
		}
		if s.Chapters == nil || len(s.Chapters.Parts) != 3 {
			t.Fatalf("story 14's chapters: %+v", s.Chapters)
		}
		for _, p := range s.Chapters.Parts {
			if p.Title != nil {
				t.Errorf("story 14's chapter %s shows a title", p.Name)
			}
		}
		// Story 1 is read (Completed): its titles show.
		one := stories[titleOf(1)]
		if one.Chapters == nil || one.Chapters.Parts[1].Title == nil || *one.Chapters.Parts[1].Title != "The Errand" {
			t.Errorf("story 1's chapters: %+v", one.Chapters)
		}
		if one.Rating.Current == nil || !one.Rating.Current.Complete || one.Rating.Current.Yield.Shown != "1.80" ||
			one.Rating.Current.WorthIt == nil || *one.Rating.Current.WorthIt != api.RatingWorthItYes {
			t.Errorf("story 1's rating: %+v", one.Rating.Current)
		}
		if one.Version < 1 || one.Reading.QueuePosition == nil || len(one.Reading.Sessions) == 0 {
			t.Errorf("story 1's version %d, queue position %v, %d sessions", one.Version, one.Reading.QueuePosition, len(one.Reading.Sessions))
		}
		if _, err := w.Story("not-a-story"); !errors.Is(err, ErrNotFound) {
			t.Errorf("a missing story: %v, want ErrNotFound", err)
		}
		if _, err := w.Story(d.Volumes[0].Work); !errors.Is(err, ErrNotFound) {
			t.Errorf("a volume as a story: %v, want ErrNotFound", err)
		}
	})

	t.Run("Pages preview", func(t *testing.T) {
		from, to := 16, 30
		p, err := w.PagesPreview(api.PagesPreviewRequest{Work: ids[titleOf(10)], PagesFrom: &from, PagesTo: &to})
		if err != nil || !p.Complete || *p.PagesRead != 15 || *p.DoneAfter != 30 || *p.TextPages != 30 || !p.ReachesEnd {
			t.Errorf("the story being read, pages 16–30: %+v (%v)", p, err)
		}
		from, to = 1, 20
		p, _ = w.PagesPreview(api.PagesPreviewRequest{Work: d.Volumes[6].Work, PagesFrom: &from, PagesTo: &to})
		if *p.DoneAfter != 20 || len(p.ChaptersCovered) != 1 || p.ChaptersCovered[0] != "Prologue" || len(p.ChaptersFinished) != 0 {
			t.Errorf("Volume 7, pages 1–20: %+v", p)
		}
		from, to = 10, 5
		p, _ = w.PagesPreview(api.PagesPreviewRequest{Work: d.Volumes[6].Work, PagesFrom: &from, PagesTo: &to})
		if p.Complete || len(p.Problems) != 1 || p.Problems[0].Field != "pagesTo" {
			t.Errorf("pages 10–5: %+v", p)
		}
		p, _ = w.PagesPreview(api.PagesPreviewRequest{Work: d.Volumes[6].Work})
		if p.Complete || len(p.Problems) != 2 {
			t.Errorf("no pages yet: %+v", p)
		}
		if _, err := w.PagesPreview(api.PagesPreviewRequest{Work: "nothing"}); !errors.Is(err, ErrNotFound) {
			t.Errorf("an unknown work: %v, want ErrNotFound", err)
		}
	})
}

// testNow is the moment the tests work the made-up journey out at: noon on
// 11 Dec 2026 in Sofia (a Friday).
var testNow = time.Date(2026, 12, 11, 10, 0, 0, 0, time.UTC)

// titleOf is a made-up story's title by its index in the generator.
func titleOf(i int) string { return fakedata.Generate().Stories[i].Title }

// hasCanary says whether text holds a canary marker.
func hasCanary(text string) bool { return strings.Contains(text, fakedata.Canary) }

func mapValues(m map[string]string) []string {
	var out []string
	for _, v := range m {
		out = append(out, v)
	}
	return out
}

func TestGreeting(t *testing.T) {
	for hour, want := range map[int]api.HomeViewGreeting{
		0: api.Late, 4: api.Late, 5: api.Morning, 11: api.Morning, 12: api.Afternoon,
		17: api.Afternoon, 18: api.Evening, 22: api.Evening, 23: api.Late,
	} {
		if got := Greeting(hour); got != want {
			t.Errorf("%02d:00: %s, want %s", hour, got, want)
		}
	}
}

// awkwardDuo is the Awkward Duo's v3 values (a golden title): 5.075, shown
// 5.08.
func awkwardDuo() *map[string]wire.Decimal {
	m := map[string]wire.Decimal{}
	for code, v := range map[string]string{"character": "2.5", "world": "1.1", "reach": "2.6", "craft": "0.3"} {
		var x wire.Decimal
		if err := json.Unmarshal([]byte(`"`+v+`"`), &x); err != nil {
			panic(err)
		}
		m[code] = x
	}
	return &m
}

func TestScorePreview(t *testing.T) {
	rubrics := MadeUp().Rubrics
	values := func(kv ...string) *map[string]wire.Decimal {
		m := map[string]wire.Decimal{}
		for i := 0; i < len(kv); i += 2 {
			var x wire.Decimal
			_ = json.Unmarshal([]byte(kv[i+1]), &x)
			m[kv[i]] = x
		}
		return &m
	}
	t.Run("the Awkward Duo shows 5.08", func(t *testing.T) {
		p := ScorePreview(rubrics, api.ScorePreviewRequest{Values: awkwardDuo()})
		if !p.Complete || p.Line.Score.Exact.String() != "5.075" || p.Line.Score.Shown != "5.08" ||
			p.Line.Score.Band.Name != api.Green || p.Yield.Exact.String() != "4.775" || *p.WorthIt != api.ScorePreviewWorthItYes ||
			p.Rubric.Code != "v3" {
			t.Errorf("%+v", p)
		}
	})
	t.Run("worth it: no", func(t *testing.T) {
		p := ScorePreview(rubrics, api.ScorePreviewRequest{Values: values(
			"character", `"1"`, "world", `"1"`, "reach", `"1"`, "craft", `"-2"`)})
		if !p.Complete || *p.WorthIt != api.ScorePreviewWorthItNo || p.Line.Score.Shown != "0.00" {
			t.Errorf("%+v", p)
		}
	})
	t.Run("v2's −1.5 shows 0.0", func(t *testing.T) {
		code := "V2"
		p := ScorePreview(rubrics, api.ScorePreviewRequest{Rubric: &code, Values: values(
			"psychology", `"0"`, "lore", `"0.5"`, "delivery", `"-2"`)})
		if !p.Complete || p.Line.Score.Shown != "0.0" || p.Line.Uncapped.Shown != "-1.5" || p.Yield != nil || p.WorthIt != nil {
			t.Errorf("%+v", p)
		}
	})
	t.Run("half-typed: dashes, every problem named", func(t *testing.T) {
		p := ScorePreview(rubrics, api.ScorePreviewRequest{Values: values(
			"character", `"5.5"`, "world", `2.5`, "reach", `"1.234"`, "ghost", `"1"`)})
		if p.Complete || p.Line != nil {
			t.Errorf("complete with problems: %+v", p)
		}
		got := map[string]string{}
		for _, e := range p.Problems {
			got[e.Field] = e.Code
		}
		want := map[string]string{
			"values.character": "out_of_range", "values.world": "not_text", "values.reach": "too_precise",
			"values.craft": "missing", "values": "unknown",
		}
		for f, c := range want {
			if got[f] != c {
				t.Errorf("%s: %q, want %q (all: %v)", f, got[f], c, got)
			}
		}
	})
	t.Run("nothing typed yet: every value missing, no error", func(t *testing.T) {
		p := ScorePreview(rubrics, api.ScorePreviewRequest{})
		if p.Complete || len(p.Problems) != 4 || p.Rubric == nil || p.Rubric.Code != "v3" {
			t.Errorf("%+v", p)
		}
	})
	t.Run("an unknown version", func(t *testing.T) {
		code := "v9"
		p := ScorePreview(rubrics, api.ScorePreviewRequest{Rubric: &code})
		if p.Complete || len(p.Problems) != 1 || p.Problems[0].Field != "rubric" {
			t.Errorf("%+v", p)
		}
	})
}

// TestTodayIsSofias: the journey day follows Sofia's date, not UTC's.
func TestTodayIsSofias(t *testing.T) {
	d := MadeUp()
	late := testNow.Add(12 * 60 * 60 * 1e9) // 22:00 UTC is already 00:00 the next day in Sofia (winter)
	if got := Build(d, late).Home().Today.Value(); got != calendar.New(2026, 12, 12) {
		t.Errorf("today at 22:00 UTC on 11 Dec: %s, want 2026-12-12", got)
	}
}
