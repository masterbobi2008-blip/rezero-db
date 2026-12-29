package views

import (
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
)

// The Google Sheet's room of Settings, the line at the top and the Push plate
// (phase 71, docs/design/settings-picks.md) and the Pull plate (72), in words. No name and no ID of the
// spreadsheet is in them.

// SheetRun is one push or Pull that ended.
type SheetRun struct {
	At            time.Time
	Rows          int // the rows pushed, or the changes pulled
	Code, ErrorID string
}

// SheetNow is what the app knows about its sheet.
type SheetNow struct {
	Linked       bool
	Name         string
	Auto         bool // "Push after each save"
	Keyed        bool // this deployment has Google's key
	Behind       bool
	BehindSince  time.Time
	ClaimedUntil time.Time // zero: no push holds the sheet
	Good, Failed *SheetRun // the last of each since it was linked
	LastPull     time.Time
	Pulled       *SheetRun // the last Pull that went well, and the last that failed
	PullFailed   *SheetRun
}

// sheetPatience is how long a save may wait before the room says that something
// is wrong. A push comes a few seconds after a save.
const sheetPatience = 2 * time.Minute

const againWords = " The app tries again every minute while it is open."

// passing are the troubles that go away by themselves.
var passing = []string{"google.no_answer", "google.server", "google.too_many", "google.out_of_time", "jobs.unreachable", "api.unreachable"}

// SheetPasses says whether trying again can help by itself.
func SheetPasses(code string) bool {
	return slices.Contains(passing, code) || strings.HasPrefix(code, "api.http_5")
}

// sheetWhy says what went wrong, by its code.
func sheetWhy(code, at string) string {
	switch {
	case code == "google.key_refused", code == "google.no_key", code == "google.bad_key":
		return "Google didn’t take the app’s key " + at + "."
	case strings.HasPrefix(code, "google."):
		return "Google didn’t answer " + at + "."
	case code == SheetNotTheTestCopy:
		return "The app writes only into a sheet whose name ends with (gen 2 test), and this one’s doesn’t."
	case strings.HasPrefix(code, "sheet.header_"):
		words := strings.Fields(strings.ReplaceAll(strings.TrimPrefix(code, "sheet.header_"), "_", " "))
		for i, w := range words {
			words[i] = strings.ToUpper(w[:1]) + w[1:]
		}
		return "A heading was moved or renamed in " + strings.Join(words, " ") + ", so nothing was written."
	case code == "sheet.tab_missing", code == "sheet.tab_too_small":
		return "A tab the app needs is missing or too small, so nothing was written."
	case SheetPasses(code):
		return "The app’s own service didn’t answer " + at + "."
	}
	return "The push stopped " + at + "."
}

const (
	// SheetTestCopy is the lock of F11, kept here a second time (jobs/ has the
	// first): until phase 78 only a spreadsheet whose name ends like this is linked.
	SheetTestCopy = "(gen 2 test)"
	// SheetNotTheTestCopy is the code of a sheet without that ending.
	SheetNotTheTestCopy = "sheet.not_the_test_copy"
)

// SheetLinkRefused says why a sheet can't be linked, by the jobs service's code.
func SheetLinkRefused(code string) string {
	switch code {
	case "jobs.not_set_up", "google.no_key", "google.bad_key", "google.key_refused":
		return "The app has no Google key yet, so it can’t open a sheet."
	case "google.refused", "google.not_found":
		return "The app can’t open this sheet. Share it with the app first, as Editor."
	case SheetNotTheTestCopy:
		return "This sheet’s name doesn’t end with (gen 2 test). For now the app writes only into such a copy."
	}
	return "Google didn’t answer. Try again in a minute."
}

// clockWords is a moment inside a sentence: "today at 21:38", "13 Dec 2026, 21:38".
func clockWords(t, now time.Time) string {
	day, clock := calendar.InSofia(t), calendar.ClockInSofia(t)
	switch calendar.InSofia(now).DaysSince(day) {
	case 0:
		return "today at " + clock
	case 1:
		return "yesterday at " + clock
	}
	return day.Display() + ", " + clock
}

func upperFirst(s string) string { return strings.ToUpper(s[:1]) + s[1:] }

// SheetView puts the sheet's state into words.
func SheetView(s SheetNow, now time.Time) api.SheetView {
	out := api.SheetView{PushAfterSave: s.Auto, Behind: s.Behind}
	if !s.Linked {
		out.State = api.SheetViewStateNone
		out.Title = "No sheet linked yet"
		out.Text = "The app can keep a copy of your reading and scores in a Google Sheet."
		out.Plate = api.JobPlate{Text: "No sheet linked yet"}
		out.Pull = out.Plate
		return out
	}
	out.Name = &s.Name
	if !s.LastPull.IsZero() {
		words := "Last pull " + clockWords(s.LastPull, now)
		out.LastPull = &words
	}
	pushed := "Nothing is written yet."
	if s.Good != nil {
		pushed = "Pushed " + clockWords(s.Good.At, now)
	}
	failed := s.Failed
	if failed != nil && s.Good != nil && !failed.At.After(s.Good.At) {
		failed = nil // it has worked since
	}
	died := !s.ClaimedUntil.IsZero() && !s.ClaimedUntil.After(now)
	late := s.Behind && s.Auto && now.Sub(s.BehindSince) > sheetPatience
	switch {
	case !s.ClaimedUntil.IsZero() && !died:
		out.State, out.Title, out.Text = api.SheetViewStatePushing, "Writing to your sheet…", "This takes a few seconds"
	case !s.Keyed && s.Behind:
		out.State, out.Title = api.SheetViewStateBehind, "Your sheet is behind"
		out.Text = "The app has no Google key here, so it can’t write."
	case failed != nil && (failed.Code == "google.refused" || failed.Code == "google.not_found"):
		out.State, out.Title = api.SheetViewStateLost, "The app can’t open your sheet any more"
		out.Text = "Share it with the app again, as Editor, or change the link."
		out.ErrorId = &failed.ErrorID
	case failed != nil:
		out.State, out.Title = api.SheetViewStateBehind, "Your sheet is behind"
		at := "at " + calendar.ClockInSofia(failed.At)
		if calendar.InSofia(failed.At) != calendar.InSofia(now) {
			at = "on " + clockWords(failed.At, now)
			at = strings.Replace(at, "on yesterday", "yesterday", 1)
		}
		out.Text = sheetWhy(failed.Code, at)
		out.ErrorId = &failed.ErrorID
		out.Again = s.Auto && SheetPasses(failed.Code)
		if out.Again {
			out.Text += againWords
		} else if SheetPasses(failed.Code) {
			out.Text += " Press Push now to try again."
		}
	case died || late:
		out.State, out.Title = api.SheetViewStateBehind, "Your sheet is behind"
		out.Text = "Your last save isn’t in it yet."
		if died {
			out.Text = "The last push didn’t finish."
		}
		out.Again = s.Auto
		if out.Again {
			out.Text += againWords
		}
	case s.Behind:
		out.State, out.Title, out.Again = api.SheetViewStateWaiting, "A change waits for your sheet", s.Auto
		out.Text = "The app writes it in a few seconds"
		if !s.Auto {
			out.Text = "Press Push now to write it"
		}
	case s.Good == nil:
		out.State, out.Title = api.SheetViewStateLinked, "Your sheet is linked"
		out.Text = "Nothing is written yet. Press Push now to write everything."
	default:
		out.State, out.Title, out.Text = api.SheetViewStateGood, "Your sheet is up to date", pushed
	}
	out.Line = sheetLine(out, s, now)
	out.Plate, out.Pull = sheetPlate(out, s, now), pullPlate(s, now)
	return out
}

// sheetLine speaks only of the sheet until the backups exist (settled 12).
func sheetLine(v api.SheetView, s SheetNow, now time.Time) *api.SettingsLine {
	written := "Nothing is written into your sheet yet"
	if s.Good != nil {
		written = "Sheet written " + strings.TrimPrefix(clockWords(s.Good.At, now), "today ")
	}
	if v.State == api.SheetViewStateBehind || v.State == api.SheetViewStateLost {
		return &api.SettingsLine{Problem: true, Title: v.Title, Text: written}
	}
	return &api.SettingsLine{Title: "Everything is all right", Text: written}
}

func sheetPlate(v api.SheetView, s SheetNow, now time.Time) api.JobPlate {
	p := api.JobPlate{Text: "Not pushed yet"}
	if s.Good != nil {
		when := upperFirst(clockWords(s.Good.At, now))
		p.When, p.Text = &when, "Everything is in your sheet"
		if v.Behind {
			p.Text = "A change waits"
		}
	}
	plateFailure(&p, s.Failed, now)
	return p
}

func pullPlate(s SheetNow, now time.Time) api.JobPlate {
	p := api.JobPlate{Text: "Not pulled yet"}
	if s.Pulled != nil {
		when := upperFirst(clockWords(s.Pulled.At, now))
		p.When, p.Text = &when, strconv.Itoa(s.Pulled.Rows)+" "+plural(s.Pulled.Rows, "change")+" taken"
	}
	plateFailure(&p, s.PullFailed, now)
	return p
}

// plateFailure keeps a failure on the plate until the end of its day, also when it
// has worked since.
func plateFailure(p *api.JobPlate, failed *SheetRun, now time.Time) {
	if failed != nil && calendar.InSofia(failed.At) == calendar.InSofia(now) {
		words := calendar.ClockInSofia(failed.At) + " failed"
		p.Failed, p.ErrorId = &words, &failed.ErrorID
	}
}
