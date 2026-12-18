package calendar

import (
	"testing"
	"time"
)

func utc(s string) time.Time {
	t, err := time.Parse(time.RFC3339, s)
	if err != nil {
		panic(err)
	}
	return t
}

// Sofia is UTC+2 in winter and UTC+3 in summer; the date flips at Sofia's
// midnight, not at UTC's.
func TestInSofia(t *testing.T) {
	tests := []struct {
		name, at, want string
	}{
		{"summer, before Sofia's midnight", "2026-06-30T20:59:59Z", "2026-06-30"},
		{"summer, after Sofia's midnight", "2026-06-30T21:00:00Z", "2026-07-01"},
		{"winter, before Sofia's midnight", "2026-11-30T21:59:59Z", "2026-11-30"},
		{"winter, after Sofia's midnight", "2026-11-30T22:30:00Z", "2026-12-01"},
		{"the night summer time starts (29 Mar 2026)", "2026-03-28T22:30:00Z", "2026-03-29"},
		{"the night summer time ends (25 Oct 2026)", "2026-10-24T21:30:00Z", "2026-10-25"},
		{"the day summer time ends, late evening", "2026-10-25T21:30:00Z", "2026-10-25"},
		{"the day summer time ends, at midnight", "2026-10-25T22:00:00Z", "2026-10-26"},
		{"new year", "2026-12-31T22:00:00Z", "2027-01-01"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := InSofia(utc(tt.at)).String(); got != tt.want {
				t.Errorf("InSofia(%s) = %s, want %s", tt.at, got, tt.want)
			}
		})
	}
}

// The zone comes from the data built into the program, under its own name.
func TestZoneIsBuiltIn(t *testing.T) {
	if sofia.String() != Zone {
		t.Fatalf("zone %q, want %q", sofia, Zone)
	}
}

func TestDaysSince(t *testing.T) {
	start := MustParse("2026-07-01")
	tests := []struct {
		date string
		want int
	}{
		{"2026-07-01", 0},
		{"2026-07-09", 8},
		{"2026-11-28", 150},
		{"2026-11-30", 152},
		{"2026-12-05", 157},
		{"2026-06-30", -1},
		{"2026-10-26", 117}, // across the end of summer time: still whole days
		{"2027-07-01", 365},
	}
	for _, tt := range tests {
		if got := MustParse(tt.date).DaysSince(start); got != tt.want {
			t.Errorf("%s: %d days since 1 Jul 2026, want %d", tt.date, got, tt.want)
		}
	}
}

func TestAddDaysAndCompare(t *testing.T) {
	d := MustParse("2026-02-27")
	if got := d.AddDays(2).String(); got != "2026-03-01" {
		t.Errorf("27 Feb + 2 = %s", got)
	}
	if got := d.AddDays(-58).String(); got != "2025-12-31" {
		t.Errorf("27 Feb − 58 = %s", got)
	}
	a, b := MustParse("2026-07-01"), MustParse("2026-07-02")
	if !a.Before(b) || !b.After(a) || a.Compare(a) != 0 || b.Compare(a) != 1 {
		t.Error("dates out of order")
	}
	if New(2026, time.January, 32) != MustParse("2026-02-01") {
		t.Error("32 Jan should roll over to 1 Feb")
	}
}

// Weeks run Monday to Sunday: 1 Jul 2026 is a Wednesday, in the week that
// starts on Monday 29 Jun.
func TestMonday(t *testing.T) {
	tests := []struct{ date, want string }{
		{"2026-07-01", "2026-06-29"}, // Wednesday
		{"2026-06-29", "2026-06-29"}, // Monday
		{"2026-07-05", "2026-06-29"}, // Sunday
		{"2026-07-06", "2026-07-06"}, // the next Monday
		{"2026-11-30", "2026-11-30"}, // Monday
		{"2027-01-03", "2026-12-28"}, // Sunday, across the new year
	}
	for _, tt := range tests {
		if got := MustParse(tt.date).Monday().String(); got != tt.want {
			t.Errorf("Monday of %s = %s, want %s", tt.date, got, tt.want)
		}
	}
}

func TestParse(t *testing.T) {
	for _, bad := range []string{"", "28.11.2026", "2026-13-01", "2026-02-30"} {
		if _, err := Parse(bad); err == nil {
			t.Errorf("Parse(%q) should fail", bad)
		}
	}
	if (Date{}).String() != "" || !(Date{}).IsZero() {
		t.Error("the zero Date is no date")
	}
}

// Moving forward n days and counting back always gives n, and the Monday of
// any date is at most 6 days earlier and is a Monday.
func FuzzDays(f *testing.F) {
	f.Add(int32(0), int32(150))
	f.Add(int32(-400), int32(3650))
	f.Fuzz(func(t *testing.T, from, n int32) {
		base := MustParse("2026-07-01").AddDays(int(from % 40000))
		step := int(n % 40000)
		if got := base.AddDays(step).DaysSince(base); got != step {
			t.Fatalf("%s + %d days, counted back: %d", base, step, got)
		}
		m := base.Monday()
		if m.Weekday() != time.Monday || base.DaysSince(m) < 0 || base.DaysSince(m) > 6 {
			t.Fatalf("Monday of %s is %s", base, m)
		}
		if again, err := Parse(base.String()); err != nil || again != base {
			t.Fatalf("%s doesn't read back: %v %v", base, again, err)
		}
	})
}

func TestDisplayWritesTheDateTheWayTheAppDoes(t *testing.T) {
	cases := map[string]string{
		"2026-07-01": "1 Jul 2026",
		"2026-09-03": "3 Sep 2026", // "Sep", never the browser's "Sept"
		"2026-11-28": "28 Nov 2026",
	}
	for in, want := range cases {
		if got := MustParse(in).Display(); got != want {
			t.Errorf("Display(%s) = %q, want %q", in, got, want)
		}
	}
	if got := (Date{}).Display(); got != "" {
		t.Errorf("a zero date shows %q, want nothing", got)
	}
}
