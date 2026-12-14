package scoring

import (
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/shopspring/decimal"
)

// Shown is a score as the API sends it (D7, R2): the exact value, the value
// rounded for display, and the band picked from that rounded value. React
// only puts these on screen; it never rounds.
type Shown struct {
	Exact     string // "5.075"
	Displayed string // "5.08"
	Band      Band
}

// Show prepares a score for display with its rubric version's number of
// decimals (v3: 2, v2: 1).
func Show(score decimal.Decimal, decimals int32) Shown {
	displayed := rounding.Round(score, decimals)
	return Shown{
		Exact:     score.String(),
		Displayed: displayed.StringFixed(decimals),
		Band:      BandOf(displayed),
	}
}

// Band is one of the seven score bands (03, "Score bands"). The thresholds
// are fixed for every rubric version; the colours belong to the theme
// (D10), so only the band's name in the scale (phase 17) is kept here, as its
// key. The name is never put in the label (phase 18.1).
type Band struct {
	Number int    // 1 (lowest) to 7 (highest)
	Range  string // "5–5.99", for the tooltip and screen-reader label
	Name   string // the scale's name: "red", "orange", "yellow", "green", "teal", "ocean", "sapphire"
}

// Label is the tooltip and screen-reader text: "Score band 5–5.99". It is the
// range only, so no theme changes the words (D10, phase 17).
func (b Band) Label() string {
	return "Score band " + b.Range
}

// Bands lists the seven bands from the lowest up.
var Bands = []Band{
	{1, "0–1.99", "red"},
	{2, "2–3.99", "orange"},
	{3, "4–4.99", "yellow"},
	{4, "5–5.99", "green"},
	{5, "6–7.99", "teal"},
	{6, "8–8.99", "ocean"},
	{7, "9–10", "sapphire"},
}

var bandFloors = []decimal.Decimal{
	decimal.Zero,
	decimal.NewFromInt(2),
	decimal.NewFromInt(4),
	decimal.NewFromInt(5),
	decimal.NewFromInt(6),
	decimal.NewFromInt(8),
	decimal.NewFromInt(9),
}

// BandOf picks the band for a score that is already rounded for display, so
// a chip reading "2.00" is never coloured as 1.99 (03). Pass Show's rounded
// value, never the exact score.
func BandOf(displayed decimal.Decimal) Band {
	for i := len(bandFloors) - 1; i > 0; i-- {
		if displayed.GreaterThanOrEqual(bandFloors[i]) {
			return Bands[i]
		}
	}
	return Bands[0]
}
