package journey

import (
	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

// The scale of a chart (Stats, phase 52): a round step, at most three lines,
// and the highest value almost at the top.

// chartSteps are the steps a scale may have.
var chartSteps = []int{5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000}

// Chart is the scale from 0 to Top.
type Chart struct {
	Step int
	Top  decimal.Decimal
}

var (
	mostSteps = decimal.New(36, -1)  // of the highest value: never a fourth line
	headroom  = decimal.New(104, -2) // room over the highest value
	percent   = decimal.NewFromInt(100)
)

// NewChart is the scale for values up to most; least is the lowest value it is
// made for, so a first week of 3 pages doesn't fill the height.
func NewChart(most, least int) Chart {
	m := decimal.NewFromInt(int64(max(most, least, 1)))
	step := chartSteps[len(chartSteps)-1]
	for _, s := range chartSteps {
		if m.LessThanOrEqual(mostSteps.Mul(decimal.NewFromInt(int64(s)))) {
			step = s
			break
		}
	}
	return Chart{Step: step, Top: m.Mul(headroom)}
}

// Lines are the values that get a line, from the lowest up.
func (c Chart) Lines() []int {
	var out []int
	for v := c.Step; decimal.NewFromInt(int64(v)).LessThanOrEqual(c.Top); v += c.Step {
		out = append(out, v)
	}
	return out
}

// Height is a value's height in percent of the chart's, to two decimals.
func (c Chart) Height(value int) decimal.Decimal {
	return Share(decimal.NewFromInt(int64(value)), c.Top)
}

// Share is part of whole in percent, to two decimals; 0 of nothing.
func Share(part, whole decimal.Decimal) decimal.Decimal {
	if whole.IsZero() {
		return decimal.Zero
	}
	return rounding.Round(rounding.Div(part.Mul(percent), whole), 2)
}
