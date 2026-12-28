package journey

import (
	"slices"
	"testing"

	"github.com/shopspring/decimal"
)

func TestAChartsScale(t *testing.T) {
	for _, c := range []struct {
		most, least, step int
		top               string
		lines             []int
	}{
		{0, 30, 10, "31.2", []int{10, 20, 30}},
		{30, 30, 10, "31.2", []int{10, 20, 30}},
		{36, 30, 10, "37.44", []int{10, 20, 30}},
		{37, 30, 20, "38.48", []int{20}},
		{145, 30, 50, "150.8", []int{50, 100, 150}},
		{0, 0, 5, "1.04", nil},
		{2214, 100, 1000, "2302.56", []int{1000, 2000}},
		{9000, 100, 2500, "9360", []int{2500, 5000, 7500}},
		{900000, 100, 100000, "936000", []int{100000, 200000, 300000, 400000, 500000, 600000, 700000, 800000, 900000}},
	} {
		got := NewChart(c.most, c.least)
		if got.Step != c.step || got.Top.String() != c.top || !slices.Equal(got.Lines(), c.lines) {
			t.Errorf("%d: step %d, top %s, lines %v; want %d, %s, %v", c.most, got.Step, got.Top, got.Lines(), c.step, c.top, c.lines)
		}
	}
	// Never more than three lines while the steps reach.
	for most := 1; most < 100000; most += 37 {
		if n := len(NewChart(most, 30).Lines()); n > 3 || n < 1 {
			t.Fatalf("%d pages: %d lines", most, n)
		}
	}
}

func TestAShareOfNothingIsNothing(t *testing.T) {
	if got := Share(decimal.NewFromInt(3), decimal.Zero); !got.IsZero() {
		t.Errorf("%s", got)
	}
	if got := Share(decimal.NewFromInt(1), decimal.NewFromInt(3)); got.String() != "33.33" {
		t.Errorf("%s", got)
	}
	if got := NewChart(145, 30).Height(145).String(); got != "96.15" {
		t.Errorf("the highest value stands at %s", got)
	}
}
