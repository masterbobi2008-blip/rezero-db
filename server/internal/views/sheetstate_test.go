package views

import (
	"strings"
	"testing"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// TestTheSheetInWords goes through every state of the room, the line and the
// plate (phase 71, settings-picks.md).
func TestTheSheetInWords(t *testing.T) {
	now := time.Date(2026, 12, 17, 20, 0, 0, 0, time.UTC) // 22:00 in Sofia
	ago := func(d time.Duration) time.Time { return now.Add(-d) }
	good := &SheetRun{At: ago(22 * time.Minute)}
	fail := func(code string, d time.Duration) *SheetRun {
		return &SheetRun{At: ago(d), Code: code, ErrorID: "E-7K2M4P"}
	}
	up := func(change func(*SheetNow)) SheetNow {
		s := SheetNow{Linked: true, Name: "Made-up (gen 2 test)", Auto: true, Keyed: true, Good: good}
		change(&s)
		return s
	}
	cases := []struct {
		name              string
		in                SheetNow
		state             api.SheetViewState
		title, text       string
		again             bool
		line, plate, fell string
	}{
		{"none linked", SheetNow{Auto: true}, "none", "No sheet linked yet", "The app can keep a copy of your reading and scores in a Google Sheet.", false, "", "No sheet linked yet", ""},
		{"linked, nothing written", up(func(s *SheetNow) { s.Good = nil }), "linked", "Your sheet is linked", "Nothing is written yet. Press Push now to write everything.", false,
			"Everything is all right / Nothing is written into your sheet yet", "Not pushed yet", ""},
		{"up to date", up(func(*SheetNow) {}), "good", "Your sheet is up to date", "Pushed today at 21:38", false, "Everything is all right / Sheet written at 21:38", "Today at 21:38 / Everything is in your sheet", ""},
		{"up to date since yesterday", up(func(s *SheetNow) { s.Good = &SheetRun{At: ago(24 * time.Hour)} }), "good", "Your sheet is up to date", "Pushed yesterday at 22:00", false,
			"Everything is all right / Sheet written yesterday at 22:00", "Yesterday at 22:00 / Everything is in your sheet", ""},
		{"longer ago", up(func(s *SheetNow) { s.Good = &SheetRun{At: ago(96 * time.Hour)} }), "good", "Your sheet is up to date", "Pushed 13 Dec 2026, 22:00", false,
			"Everything is all right / Sheet written 13 Dec 2026, 22:00", "13 Dec 2026, 22:00 / Everything is in your sheet", ""},
		{"a push runs", up(func(s *SheetNow) {
			s.Behind, s.BehindSince, s.ClaimedUntil = true, ago(time.Hour), now.Add(time.Minute)
		}), "pushing", "Writing to your sheet…", "This takes a few seconds", false,
			"Everything is all right / Sheet written at 21:38", "Today at 21:38 / A change waits", ""},
		{"just saved", up(func(s *SheetNow) { s.Behind, s.BehindSince = true, ago(3*time.Second) }), "waiting", "A change waits for your sheet", "The app writes it in a few seconds", true,
			"Everything is all right / Sheet written at 21:38", "Today at 21:38 / A change waits", ""},
		{"saved, and the switch is off", up(func(s *SheetNow) { s.Auto, s.Behind, s.BehindSince = false, true, ago(72*time.Hour) }), "waiting", "A change waits for your sheet", "Press Push now to write it", false,
			"Everything is all right / Sheet written at 21:38", "Today at 21:38 / A change waits", ""},
		{"saved, and no push came", up(func(s *SheetNow) { s.Behind, s.BehindSince = true, ago(3*time.Minute) }), "behind", "Your sheet is behind", "Your last save isn’t in it yet." + againWords, true,
			"! Your sheet is behind / Sheet written at 21:38", "Today at 21:38 / A change waits", ""},
		{"a push that died", up(func(s *SheetNow) { s.ClaimedUntil = ago(time.Second) }), "behind", "Your sheet is behind", "The last push didn’t finish." + againWords, true,
			"! Your sheet is behind / Sheet written at 21:38", "Today at 21:38 / Everything is in your sheet", ""},
		{"Google didn't answer", up(func(s *SheetNow) { s.Behind, s.Failed = true, fail("google.no_answer", time.Minute) }), "behind", "Your sheet is behind", "Google didn’t answer at 21:59." + againWords, true,
			"! Your sheet is behind / Sheet written at 21:38", "Today at 21:38 / A change waits", "21:59 failed"},
		{"the same, with the switch off", up(func(s *SheetNow) { s.Auto, s.Failed = false, fail("google.server", time.Minute) }), "behind", "Your sheet is behind", "Google didn’t answer at 21:59. Press Push now to try again.", false,
			"! Your sheet is behind / Sheet written at 21:38", "Today at 21:38 / Everything is in your sheet", "21:59 failed"},
		{"the app's own service", up(func(s *SheetNow) { s.Good, s.Failed = nil, fail("jobs.unreachable", 24*time.Hour) }), "behind", "Your sheet is behind", "The app’s own service didn’t answer yesterday at 22:00." + againWords, true,
			"! Your sheet is behind / Nothing is written into your sheet yet", "Not pushed yet", ""},
		{"a moved heading", up(func(s *SheetNow) { s.Behind, s.Failed = true, fail("sheet.header_daily_log", time.Minute) }), "behind", "Your sheet is behind", "A heading was moved or renamed in Daily Log, so nothing was written.", false,
			"! Your sheet is behind / Sheet written at 21:38", "Today at 21:38 / A change waits", "21:59 failed"},
		{"no permission any more", up(func(s *SheetNow) { s.Behind, s.Failed = true, fail("google.refused", time.Minute) }), "lost", "The app can’t open your sheet any more", "Share it with the app again, as Editor, or change the link.", false,
			"! The app can’t open your sheet any more / Sheet written at 21:38", "Today at 21:38 / A change waits", "21:59 failed"},
		{"failed, and worked since", up(func(s *SheetNow) { s.Failed = fail("google.server", time.Hour) }), "good", "Your sheet is up to date", "Pushed today at 21:38", false,
			"Everything is all right / Sheet written at 21:38", "Today at 21:38 / Everything is in your sheet", "21:00 failed"},
		{"linked, but no key here", up(func(s *SheetNow) { s.Keyed, s.Behind, s.BehindSince = false, true, ago(time.Second) }), "behind", "Your sheet is behind", "The app has no Google key here, so it can’t write.", false,
			"! Your sheet is behind / Sheet written at 21:38", "Today at 21:38 / A change waits", ""},
	}
	for _, c := range cases {
		v := SheetView(c.in, BackupsNow{}, now)
		line := ""
		if v.Line != nil {
			line = v.Line.Title + " / " + v.Line.Text
			if v.Line.Problem {
				line = "! " + line
			}
		}
		plate := v.Plate.Text
		if v.Plate.When != nil {
			plate = *v.Plate.When + " / " + plate
		}
		fell := ""
		if v.Plate.Failed != nil {
			fell = *v.Plate.Failed
		}
		if v.State != c.state || v.Title != c.title || v.Text != c.text || v.Again != c.again || line != c.line || plate != c.plate || fell != c.fell {
			t.Errorf("%s:\n got %s | %s | %s | again %v | %s | %s | %s\nwant %s | %s | %s | again %v | %s | %s | %s", c.name,
				v.State, v.Title, v.Text, v.Again, line, plate, fell, c.state, c.title, c.text, c.again, c.line, c.plate, c.fell)
		}
		if problem := v.State == "behind" || v.State == "lost"; problem != (strings.HasPrefix(line, "!")) {
			t.Errorf("%s: the line and the room don't agree", c.name)
		}
	}
	pulled := up(func(s *SheetNow) { s.LastPull = time.Date(2026, 12, 12, 16, 5, 0, 0, time.UTC) })
	if v := SheetView(pulled, BackupsNow{}, now); v.LastPull == nil || *v.LastPull != "Last pull 12 Dec 2026, 18:05" {
		t.Errorf("the last pull: %v", v.LastPull)
	}
}
