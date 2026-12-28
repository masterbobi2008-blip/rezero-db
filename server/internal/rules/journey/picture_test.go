package journey

import (
	"fmt"
	"slices"
	"testing"

	"github.com/shopspring/decimal"
)

// days lists the days from a to b.
func daysFrom(a, b int) []int {
	var out []int
	for d := a; d <= b; d++ {
		out = append(out, d)
	}
	return out
}

func TestLineCutsLongBreaks(t *testing.T) {
	cases := []struct {
		name    string
		arc     Arc
		today   int
		waiting bool
		breaks  []Break
		length  int
		end     int
	}{
		{"every day read", Arc{Start: 1, End: 10, Days: daysFrom(1, 10)}, 10, false, nil, 10, 10},
		{"six days off are drawn", Arc{Start: 1, End: 8, Days: []int{1, 8}}, 8, false, nil, 8, 8},
		{"seven are cut", Arc{Start: 1, End: 9, Days: []int{1, 9}}, 9, false, []Break{{From: 2, To: 8, At: 1}}, 9, 9},
		{"nineteen take the room of seven", Arc{Start: 1, End: 30, Days: append(daysFrom(1, 10), 30)}, 30, false,
			[]Break{{From: 11, To: 29, At: 10}}, 18, 18},
		{"today isn't logged yet", Arc{Start: 1, End: 4, Days: daysFrom(1, 3)}, 4, true, nil, 4, 3},
		{"six days off and today is no break yet", Arc{Start: 1, End: 8, Days: []int{1}}, 8, true, nil, 8, 7},
		{"seven days off and today", Arc{Start: 1, End: 9, Days: []int{1}}, 9, true,
			[]Break{{From: 2, To: 9, At: 1, Now: true}}, 8, 8},
		{"a break that ends an arc is over", Arc{Start: 1, End: 9, Days: []int{1}}, 20, true,
			[]Break{{From: 2, To: 9, At: 1}}, 8, 8},
		{"something that counts nowhere was logged today", Arc{Start: 1, End: 8, Days: []int{1}}, 8, false,
			[]Break{{From: 2, To: 8, At: 1, Now: true}}, 8, 8},
		{"day 1, nothing read", Arc{Start: 1, End: 1}, 1, true, nil, 1, 0},
	}
	for _, c := range cases {
		got := c.arc.Line(c.today, c.waiting)
		if !slices.Equal(got.Breaks, c.breaks) || got.Length != c.length || got.End != c.end {
			t.Errorf("%s: breaks %v, length %d, end %d; want %v, %d, %d",
				c.name, got.Breaks, got.Length, got.End, c.breaks, c.length, c.end)
		}
		// Every day has its place, in order, inside the line.
		if len(got.Days) != c.arc.Length() {
			t.Errorf("%s: %d days, want %d", c.name, len(got.Days), c.arc.Length())
		}
		for i, d := range got.Days {
			if d.Day != c.arc.Start+i || d.At.IsNegative() || !d.At.LessThan(decimal.NewFromInt(int64(got.Length))) ||
				i > 0 && !d.At.GreaterThan(got.Days[i-1].At) {
				t.Errorf("%s: day %d stands at %s", c.name, d.Day, d.At)
			}
		}
	}
	if got := (Arc{Start: 1, End: 30, Days: append(daysFrom(1, 10), 30)}).Line(30, false); fmt.Sprint(got.Days[10].At, got.Days[29].At) != "10 17" {
		t.Errorf("the break starts at %s and the day after it at %s, want 10 and 17", got.Days[10].At, got.Days[29].At)
	}
}

func TestScale(t *testing.T) {
	if got := Scale(nil); got != 60 {
		t.Errorf("no line: %d, want 60", got)
	}
	if got := Scale([]Line{{Length: 14}, {Length: 120}, {Length: 36}}); got != 120 {
		t.Errorf("the longest line: %d, want 120", got)
	}
}
