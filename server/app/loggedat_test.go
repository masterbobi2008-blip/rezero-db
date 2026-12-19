package app

import (
	"testing"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
)

// TestCheckLoggedAt: the time a device says it logged a session is read as an
// RFC 3339 time, may be a little ahead of the server's clock and may not be
// before the journey began (D15 N1).
func TestCheckLoggedAt(t *testing.T) {
	server := time.Date(2026, 12, 19, 22, 0, 0, 0, time.UTC)
	start := calendar.MustParse("2026-07-01")
	cases := []struct {
		name string
		raw  string
		text string
		code string
	}{
		{"a time a few hours ago, with milliseconds", "2026-12-19T19:50:03.512Z", "2026-12-19T19:50:03.512Z", ""},
		{"no fraction", "2026-12-19T19:50:03Z", "2026-12-19T19:50:03Z", ""},
		{"an offset is turned into UTC", "2026-12-19T23:50:03+02:00", "2026-12-19T21:50:03Z", ""},
		{"a few minutes ahead of the server's clock", "2026-12-19T22:09:00Z", "2026-12-19T22:09:00Z", ""},
		{"too far ahead of the server's clock", "2026-12-19T22:11:00Z", "", "out_of_range"},
		{"the first moment of the journey's first day in Sofia", "2026-06-30T21:00:00Z", "2026-06-30T21:00:00Z", ""},
		{"a moment before the journey began", "2026-06-30T20:59:59Z", "", "out_of_range"},
		{"not a time", "yesterday", "", "bad_format"},
		{"a date only", "2026-12-19", "", "bad_format"},
		{"no zone", "2026-12-19T19:50:03", "", "bad_format"},
		{"a month that doesn't exist", "2026-13-19T19:50:03Z", "", "bad_format"},
		{"an offset that doesn't exist", "2026-12-19T19:50:03+99:00", "", "bad_format"},
		{"empty", "", "", "bad_format"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			text, code, message := checkLoggedAt(c.raw, server, start)
			if code != c.code || text != c.text {
				t.Fatalf("got %q, %q (%s), want %q, %q", text, code, message, c.text, c.code)
			}
			if (code != "") != (message != "") {
				t.Fatalf("a problem needs its message, and only a problem: code %q, message %q", code, message)
			}
		})
	}
}
