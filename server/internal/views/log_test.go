package views

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

// The log's rules (phase 25, 03 "Reading sessions"; the words are the picks').
// The made-up journey: Story 10 is being read (15 of 30 pages), Story 12 is
// upcoming, Story 9 dropped, Volume 7 is the next volume, not started.

func logWorld(t *testing.T, extra ...Session) *World {
	t.Helper()
	d := MadeUp()
	d.Sessions = append(d.Sessions, extra...)
	return Build(d, testNow)
}

func check(t *testing.T, w *World, f LogForm) (api.LogPreview, LogDraft) {
	t.Helper()
	if f.DateMode == "" {
		f.DateMode = "today"
	}
	p, d, err := w.LogCheck(f, false)
	if err != nil {
		t.Fatalf("LogCheck(%+v): %v", f, err)
	}
	return p, d
}

func str(p *string) string {
	if p == nil {
		return "<none>"
	}
	return *p
}

func TestLogCheckFieldMessages(t *testing.T) {
	w := logWorld(t)
	cases := []struct {
		name         string
		f            LogForm
		from, to     string // the messages wanted ("<none>" for no message)
		date         string
		complete, ok bool
	}{
		{"a good range", LogForm{Work: "story-10", From: "16", To: "20"}, "<none>", "<none>", "<none>", true, true},
		{"empty from", LogForm{Work: "story-10", From: "", To: "20"}, "Enter the first page you read.", "<none>", "<none>", false, false},
		{"a letter in from", LogForm{Work: "story-10", From: "x", To: "20"}, "Enter a page number.", "<none>", "<none>", false, false},
		{"a decimal point is not a page", LogForm{Work: "story-10", From: "1.5", To: "20"}, "Enter a page number.", "<none>", "<none>", false, false},
		{"to empty, not tried", LogForm{Work: "story-10", From: "16"}, "<none>", "<none>", "<none>", false, false},
		{"to empty, tried", LogForm{Work: "story-10", From: "16", Tried: true}, "<none>", "Enter the page you reached.", "<none>", false, false},
		{"to before from", LogForm{Work: "story-10", From: "20", To: "16"}, "<none>", "Pages to can't be before pages from (20).", "<none>", false, false},
		{"to past the last page", LogForm{Work: "story-10", From: "16", To: "31"}, "<none>", "The Last Tea of Summer ends on page 30. Enter 30 or less.", "<none>", false, false},
		{"from past the last page", LogForm{Work: "story-10", From: "31", To: "31"}, "The Last Tea of Summer ends on page 30.", "The Last Tea of Summer ends on page 30. Enter 30 or less.", "<none>", false, false},
		{"from before the first page", LogForm{Work: "story-10", From: "0", To: "3"}, "The text starts on page 1.", "<none>", "<none>", false, false},
		{"a huge number is not a page", LogForm{Work: "story-10", From: "1", To: "99999999999999999999"}, "<none>", "Enter a page number.", "<none>", false, false},
		{"a future date", LogForm{Work: "story-10", From: "16", To: "20", DateMode: "other", OtherDate: "2026-12-12"}, "<none>", "<none>", "Pick a day from 1 Jul 2026 to today.", true, false},
		{"before day 1", LogForm{Work: "story-10", From: "16", To: "20", DateMode: "other", OtherDate: "2026-06-30"}, "<none>", "<none>", "Pick a day from 1 Jul 2026 to today.", true, false},
		{"no date picked", LogForm{Work: "story-10", From: "16", To: "20", DateMode: "other"}, "<none>", "<none>", "Pick a date.", true, false},
		{"day 1 is fine", LogForm{Work: "story-10", From: "16", To: "20", DateMode: "other", OtherDate: "2026-07-01"}, "<none>", "<none>", "<none>", true, true},
		{"a finished item without Re-read, past its end", LogForm{Work: "story-11", From: "50", To: "50"}, "You've read all of it. To log it again, turn on Re-read under More options.", "Paper Boats ends on page 43. Enter 43 or less.", "<none>", false, false},
		{"a finished item without Re-read, inside its pages", LogForm{Work: "story-11", From: "1", To: "5"}, "<none>", "<none>", "<none>", true, true},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			p, _ := check(t, w, c.f)
			if got := str(p.Errors.From); got != c.from {
				t.Errorf("from message %q; want %q", got, c.from)
			}
			if got := str(p.Errors.To); got != c.to {
				t.Errorf("to message %q; want %q", got, c.to)
			}
			if got := str(p.Errors.Date); got != c.date {
				t.Errorf("date message %q; want %q", got, c.date)
			}
			if p.Complete != c.complete || p.SaveAllowed != c.ok {
				t.Errorf("complete %v, save allowed %v; want %v, %v", p.Complete, p.SaveAllowed, c.complete, c.ok)
			}
		})
	}
}

func TestLogCheckReadsAFinishedItemOnlyWithReread(t *testing.T) {
	w := logWorld(t)
	finished := w.logItems()
	var done logItem
	for _, it := range finished {
		if it.pagesFinished() && it.story != nil {
			done = it
			break
		}
	}
	if done.id == "" {
		t.Fatal("no finished story in the made-up journey")
	}
	f := LogForm{Work: done.id, From: whole(done.last + 1), To: whole(done.last + 1)}
	p, _ := check(t, w, f)
	if !strings.HasPrefix(str(p.Errors.From), done.title+" ends on page") && !strings.HasPrefix(str(p.Errors.From), "You've read all of it") {
		t.Errorf("from message %q", str(p.Errors.From))
	}
	f = LogForm{Work: done.id, From: "1", To: "1", Reread: true}
	p, d := check(t, w, f)
	if !p.SaveAllowed || !d.Reread {
		t.Errorf("a re-read of a finished item should save: %+v", p.Errors)
	}
	if p.AutoReading || p.ReachesEnd {
		t.Error("a re-read moves no status and asks nothing")
	}
}

func TestStatusAutomation(t *testing.T) {
	w := logWorld(t)
	cases := []struct {
		name       string
		f          LogForm
		auto, ends bool
		noteHas    string
	}{
		{"a first session on an upcoming story", LogForm{Work: "story-12", From: "1", To: "5"}, true, false, "Saving moves it from Upcoming to Reading."},
		{"bypassed", LogForm{Work: "story-5", From: "1", To: "5"}, true, false, "from Bypassed to Reading"},
		{"dropped", LogForm{Work: "story-9", From: "39", To: "40"}, true, false, "from Dropped to Reading"},
		{"already reading", LogForm{Work: "story-10", From: "16", To: "20"}, false, false, ""},
		{"a re-read of an upcoming story changes nothing", LogForm{Work: "story-12", From: "1", To: "5", Reread: true}, false, false, "A re-read keeps progress and status"},
		{"the last page", LogForm{Work: "story-10", From: "16", To: "30"}, false, true, "This reaches the last page."},
		{"a volume has no status", LogForm{Work: "volume-7", From: "1", To: "5"}, false, false, ""},
		{"something else moves nothing", LogForm{Work: OtherWork, From: "1", To: "5", OtherTitle: "A made-up book", OtherPages: "50"}, false, false, "It moves no volume or story."},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			p, _ := check(t, w, c.f)
			if p.AutoReading != c.auto || p.ReachesEnd != c.ends {
				t.Errorf("auto reading %v, reaches end %v; want %v, %v", p.AutoReading, p.ReachesEnd, c.auto, c.ends)
			}
			all := ""
			for _, n := range p.Notes {
				all += n.Text + "\n"
			}
			if !strings.Contains(all, c.noteHas) {
				t.Errorf("notes %q; want one with %q", all, c.noteHas)
			}
		})
	}
}

func TestEditingNeverMovesAStatus(t *testing.T) {
	w := logWorld(t)
	p, _, err := w.LogCheck(LogForm{Work: "story-12", From: "1", To: "5", DateMode: "today"}, true)
	if err != nil {
		t.Fatal(err)
	}
	if p.AutoReading || p.ReachesEnd || p.SaveLabel != "Save changes" {
		t.Errorf("an edit: auto %v, ends %v, label %q", p.AutoReading, p.ReachesEnd, p.SaveLabel)
	}
}

func TestOverlapAndDuplicate(t *testing.T) {
	w0 := logWorld(t)
	day := w0.today
	earlier := Session{ID: "s-a", Date: day, Work: "story-10", From: 16, To: 20}
	w := logWorld(t, earlier)
	cases := []struct {
		name     string
		f        LogForm
		kind     api.LogWarningKind
		none     bool
		contains string
	}{
		{"the same range is a duplicate", LogForm{Work: "story-10", From: "16", To: "20"}, api.Duplicate, false, "This looks like the session you logged earlier today: The Last Tea of Summer, pages 16–20."},
		{"a shared page is an overlap", LogForm{Work: "story-10", From: "20", To: "25"}, api.Overlap, false, "Today you already logged pages 16–20 of The Last Tea of Summer. Page 20 would count twice."},
		{"several shared pages", LogForm{Work: "story-10", From: "18", To: "25"}, api.Overlap, false, "Pages 18–20 would count twice."},
		{"the next pages are fine", LogForm{Work: "story-10", From: "21", To: "25"}, "", true, ""},
		{"another day is fine", LogForm{Work: "story-10", From: "16", To: "20", DateMode: "yesterday"}, "", true, ""},
		{"another item is fine", LogForm{Work: "story-12", From: "16", To: "20"}, "", true, ""},
		{"something else never warns", LogForm{Work: OtherWork, From: "16", To: "20", OtherTitle: "A made-up book", OtherPages: "50"}, "", true, ""},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			p, _ := check(t, w, c.f)
			if c.none {
				if p.Warning != nil || p.SaveLabel == "Save anyway" {
					t.Errorf("a warning %+v where there should be none", p.Warning)
				}
				return
			}
			if p.Warning == nil {
				t.Fatal("no warning")
			}
			if p.Warning.Kind != c.kind || !strings.Contains(p.Warning.Text, c.contains) {
				t.Errorf("warning %s %q; want %s %q", p.Warning.Kind, p.Warning.Text, c.kind, c.contains)
			}
			if p.SaveLabel != "Save anyway" || !p.SaveAllowed {
				t.Errorf("save label %q, allowed %v: a warning is advice, never a block", p.SaveLabel, p.SaveAllowed)
			}
			if p.Warning.ChangeFrom != 21 {
				t.Errorf("change-from page %d; want the next page after the earlier session (21)", p.Warning.ChangeFrom)
			}
		})
	}
}

func TestAnEditDoesNotWarnAboutItself(t *testing.T) {
	d := MadeUp()
	d.Sessions = append(d.Sessions, Session{ID: "s-own", Date: Build(d, testNow).today, Work: "story-10", From: 16, To: 20, Version: 1})
	rest, found, ok := WithoutSession(d, "s-own")
	if !ok || found.From != 16 || len(rest.Sessions) != len(d.Sessions)-1 {
		t.Fatalf("WithoutSession: %v %+v", ok, found)
	}
	w := Build(rest, testNow)
	f, _ := w.FormOf(found)
	p, _, err := w.LogCheck(f, true)
	if err != nil {
		t.Fatal(err)
	}
	if p.Warning != nil || !p.SaveAllowed {
		t.Errorf("the edit page warns about its own session: %+v", p.Warning)
	}
	if _, _, ok := WithoutSession(d, "nothing"); ok {
		t.Error("a session that isn't there was found")
	}
}

func TestQuickButtonsStepsAndTheEnd(t *testing.T) {
	w := logWorld(t)
	p, _ := check(t, w, LogForm{Work: "story-10", From: "16", To: "25"})
	targets := map[string]int{}
	on := map[string]bool{}
	for _, q := range p.Quick {
		if q.To != nil {
			targets[q.Label] = *q.To
		}
		on[q.Label] = q.On
	}
	if targets["+5"] != 20 || targets["+10"] != 25 || targets["+20"] != 30 || targets["To the end"] != 30 {
		t.Errorf("quick targets %v; want +5→20, +10→25, +20→30 (capped), To the end→30", targets)
	}
	if !on["+10"] || on["+5"] || on["To the end"] {
		t.Errorf("the lit button %v; want only +10", on)
	}
	if p.Steps.Back != 24 || p.Steps.Forward != 26 {
		t.Errorf("steps %+v; want 24 and 26", p.Steps)
	}
	last, _ := check(t, w, LogForm{Work: "story-10", From: "16", To: "30"})
	if last.Steps.Forward != 30 || !last.ReachesEnd {
		t.Errorf("at the end: forward %d, reaches end %v", last.Steps.Forward, last.ReachesEnd)
	}
	if last.EndReason != "" {
		t.Errorf("To the end is on, so it needs no reason; got %q", last.EndReason)
	}
	// Empty "to": the buttons start from "Pages from".
	e, _ := check(t, w, LogForm{Work: "story-10", From: "16"})
	if *e.Quick[0].To != 20 || e.Steps.Back != 16 || e.Steps.Forward != 16 {
		t.Errorf("empty to: first button %d, steps %+v", *e.Quick[0].To, e.Steps)
	}
	// Something typed without its page count has no end.
	o, _ := check(t, w, LogForm{Work: OtherWork, From: "1", To: "5"})
	if o.Quick[3].To != nil || o.EndReason != "To use To the end, enter how many pages it has." {
		t.Errorf("something else without pages: %+v %q", o.Quick[3], o.EndReason)
	}
	if o.OpenEnded == nil || o.Thread != nil {
		t.Error("with no last page there is no thread, only the open-ended note")
	}
}

func TestTheLiveLineAndNextPage(t *testing.T) {
	w := logWorld(t)
	p, d := check(t, w, LogForm{Work: "story-10", From: "16", To: "25"})
	want := "10 pages read · pages 16–25 · 25 / 30 after this"
	if str(p.LiveLine) != want {
		t.Errorf("live line %q; want %q", str(p.LiveLine), want)
	}
	if d.From != 16 || d.To != 25 || d.Work != "story-10" || d.BarFrom == nil || d.BarTo == nil {
		t.Errorf("draft %+v", d)
	}
	if d.BarFrom.String() != "50" || d.BarTo.StringFixed(3) != "83.333" {
		t.Errorf("bar %s → %s; want 50 → 83.333", d.BarFrom, d.BarTo)
	}
	r, rd := check(t, w, LogForm{Work: "story-10", From: "1", To: "3", Reread: true})
	if strings.Contains(str(r.LiveLine), "after this") || rd.BarFrom != nil {
		t.Errorf("a re-read leaves progress alone: %q", str(r.LiveLine))
	}
	one, _ := check(t, w, LogForm{Work: "story-10", From: "16", To: "16"})
	if !strings.HasPrefix(str(one.LiveLine), "1 page read") {
		t.Errorf("live line %q", str(one.LiveLine))
	}
	if str(p.LiveLine) == "" || p.OfLast != "of 30" {
		t.Errorf("of last %q", p.OfLast)
	}
}

func TestNotFound(t *testing.T) {
	w := logWorld(t)
	for _, id := range []string{"", "nothing", "volume-8", "volume-46", "not-an-id", "story-99"} {
		if _, _, err := w.LogCheck(LogForm{Work: id, From: "1", To: "2"}, false); !errors.Is(err, ErrNotFound) {
			t.Errorf("work %q: err %v; want not found (later volumes never appear)", id, err)
		}
	}
	if _, err := w.LogView("story-99", ""); !errors.Is(err, ErrNotFound) {
		t.Errorf("an unknown story: %v", err)
	}
	if _, err := w.LogView("", "99"); !errors.Is(err, ErrNotFound) {
		t.Errorf("an unknown volume: %v", err)
	}
	if _, err := w.LogView("", "8"); !errors.Is(err, ErrNotFound) {
		t.Errorf("Volume 8 is past the position + 1: %v", err)
	}
	if _, err := w.LogView("", "x"); !errors.Is(err, ErrNotFound) {
		t.Errorf("a malformed volume: %v", err)
	}
}

func TestTheOpeningItem(t *testing.T) {
	w := logWorld(t)
	v, err := w.LogView("", "")
	if err != nil {
		t.Fatal(err)
	}
	if v.Opening.Work != "story-10" || v.Opening.From != "16" || v.Opening.Reread {
		t.Errorf("opening %+v; want the story logged last, from its next page (16)", v.Opening)
	}
	if v.Preview.Item.Title != "The Last Tea of Summer" {
		t.Errorf("the preview is for %q", v.Preview.Item.Title)
	}
	for _, c := range []struct{ story, volume, work, from string }{
		{"story-12", "", "story-12", "1"},
		{"", "7", "volume-7", "1"},
		{"story-11", "", "story-11", "1"}, // finished: opens in Re-read from page 1
	} {
		got, err := w.LogView(c.story, c.volume)
		if err != nil {
			t.Fatalf("%+v: %v", c, err)
		}
		if got.Opening.Work != c.work || got.Opening.From != c.from {
			t.Errorf("%+v opened on %+v", c, got.Opening)
		}
	}
	fin, _ := w.LogView("story-11", "")
	if !fin.Opening.Reread {
		t.Error("a finished item opens with Re-read on")
	}
	groups := []string{}
	for _, g := range v.Groups {
		groups = append(groups, g.Name)
	}
	if strings.Join(groups, ",") != "Being read,Not finished,Finished,Something else" {
		t.Errorf("groups %v", groups)
	}
	for _, g := range v.Groups {
		for _, e := range g.Entries {
			if e.Id == "volume-8" || strings.Contains(e.Title, "Volume 8") {
				t.Error("a volume past the position + 1 is in the list")
			}
		}
	}
	if v.Day.Today.String() != "2026-12-11" || v.Day.FirstDay.String() != "2026-07-01" {
		t.Errorf("day %+v", v.Day)
	}
}

func TestThreadGeometryIsExactAndInRange(t *testing.T) {
	w := logWorld(t)
	for _, f := range []LogForm{
		{Work: "story-10", From: "16", To: "25"},
		{Work: "story-10", From: "1", To: "30"},
		{Work: "story-10", From: "16", To: "16"},
		{Work: "volume-7", From: "1", To: "40"},
		{Work: "volume-1", From: "5", To: "9", Reread: true},
		{Work: OtherWork, From: "1", To: "7", OtherTitle: "A made-up book", OtherPages: "50"},
	} {
		p, _ := check(t, w, f)
		if p.Thread == nil {
			t.Fatalf("%+v: no thread", f)
		}
		b, _ := json.Marshal(p.Thread)
		var raw map[string]any
		if err := json.Unmarshal(b, &raw); err != nil {
			t.Fatal(err)
		}
		// Every percentage is text (never a JSON number) between 0 and 100.
		var walk func(string, any)
		walk = func(path string, v any) {
			switch x := v.(type) {
			case map[string]any:
				for k, y := range x {
					walk(path+"."+k, y)
				}
			case []any:
				for _, y := range x {
					walk(path+"[]", y)
				}
			case float64:
				// Whole numbers (pages, targets) are fine; none may carry a fraction.
				if x != float64(int64(x)) {
					t.Errorf("%+v: %s is a fractional JSON number %v", f, path, x)
				}
			}
		}
		walk("thread", raw)
		if strings.Contains(string(b), "NaN") {
			t.Errorf("%+v: NaN in the thread", f)
		}
	}
}

func TestAPageNeverLeavesItsBounds(t *testing.T) {
	w := logWorld(t)
	for from := 0; from <= 40; from += 3 {
		for to := 0; to <= 40; to += 4 {
			f := LogForm{Work: "story-10", From: whole(from), To: whole(to)}
			p, d := check(t, w, f)
			if p.SaveAllowed && (d.From < 1 || d.To < d.From || d.To > 30) {
				t.Errorf("%d–%d saves as %d–%d, outside the item's pages", from, to, d.From, d.To)
			}
			for _, q := range p.Quick {
				if q.To != nil && (*q.To < 1 || *q.To > 30) {
					t.Errorf("%d–%d: a quick button targets page %d", from, to, *q.To)
				}
			}
			if p.Steps.Back < 1 || p.Steps.Forward > 30 {
				t.Errorf("%d–%d: steps %+v leave the item", from, to, p.Steps)
			}
		}
	}
}

func FuzzLogCheck(f *testing.F) {
	for _, s := range [][2]string{{"1", "5"}, {"", ""}, {"x", "9"}, {"0", "99999999999"}, {"-3", "4"}, {" 7 ", "8"}} {
		f.Add(s[0], s[1])
	}
	w := Build(MadeUp(), testNow)
	f.Fuzz(func(t *testing.T, from, to string) {
		p, d, err := w.LogCheck(LogForm{Work: "story-10", From: from, To: to, DateMode: "today"}, false)
		if err != nil {
			t.Fatal(err)
		}
		if p.SaveAllowed && (d.From < 1 || d.To < d.From || d.To > 30) {
			t.Fatalf("%q–%q saves as %d–%d", from, to, d.From, d.To)
		}
		if p.Steps.Back < 1 || p.Steps.Forward > 30 {
			t.Fatalf("%q–%q: steps %+v", from, to, p.Steps)
		}
	})
}

// TestNoLogAnswerHoldsAHiddenValue: every opening view and preview of the
// made-up journey (hidden chapter titles and names carry CANARY#) is clean.
func TestNoLogAnswerHoldsAHiddenValue(t *testing.T) {
	w := logWorld(t)
	answers, err := w.EveryView()
	if err != nil {
		t.Fatal(err)
	}
	logs := 0
	for _, a := range answers {
		if a.Route != "GET /views/log" && a.Route != "POST /previews/log" {
			continue
		}
		logs++
		if hasCanary(string(a.JSON)) {
			t.Errorf("%s: a hidden value leaked", a.Route)
		}
	}
	if logs < 40 {
		t.Errorf("only %d log answers were checked", logs)
	}
}

// TestTheThreadIsOneStepPerPage: the page places the light itself while it waits for
// the answer (web/src/pages/log/place.ts), from where the slider begins and how wide
// it is. That is right only while every page is an equal step of it.
func TestTheThreadIsOneStepPerPage(t *testing.T) {
	near := decimal.RequireFromString("0.002") // the coordinates are rounded to three decimals
	for _, last := range []int{40, 258, 611} {
		for _, first := range []int{1, 9} {
			it := logItem{first: first, last: last}
			for _, from := range []int{first, last / 2} {
				at := func(to int) api.LogThread {
					return buildThread(threadInput{it: it, fromN: from, toN: to, fromOK: true, complete: true})
				}
				open := at(from)
				step := rounding.Div(open.SliderWidth.Value(), decimal.NewFromInt(int64(open.Max-open.Min)))
				begin := open.SliderStart.Value().Sub(step)
				for to := from; to <= last; to++ {
					th := at(to)
					stretch := step.Mul(decimal.NewFromInt(int64(to - open.Min + 1)))
					for what, d := range map[string]decimal.Decimal{
						"light": th.Light.Value().Sub(begin.Add(stretch)), "stretch's start": th.StretchStart.Value().Sub(begin),
						"stretch": th.StretchScale.Value().Mul(hundred).Sub(stretch),
					} {
						if d.Abs().GreaterThan(near) {
							t.Fatalf("pages %d to %d, from %d to %d: the %s is %s off", first, last, from, to, what, d)
						}
					}
				}
			}
		}
	}
}
