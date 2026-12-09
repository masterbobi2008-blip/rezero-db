package scoring

import (
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/shopspring/decimal"
)

// Direction is a Shift's arrow.
type Direction string

const (
	Up   Direction = "▲"
	Down Direction = "▼"
	Same Direction = "="
)

// ShiftResult is how far a story's score moved between two rubric versions.
type ShiftResult struct {
	Value     decimal.Decimal // rounded to 2 decimals
	Direction Direction       // from the rounded value: too small to show is "="
}

// Shift = round(from − to, 2), using the clamped, unrounded scores (03,
// "Shift"). On a Draft's page: Shift(draft, current). On an Archived page:
// Shift(current, archived).
//
// Exact decimals make two golden rows differ from the sheet: 5.775 − 5.5 is
// exactly 0.275 and shows +0.28, where the sheet's floats said 0.27.
func Shift(from, to decimal.Decimal) ShiftResult {
	v := rounding.Round(from.Sub(to), 2)
	d := Same
	switch v.Sign() {
	case 1:
		d = Up
	case -1:
		d = Down
	}
	return ShiftResult{Value: v, Direction: d}
}

// String shows the Shift with its arrow and sign: "▲ +0.48", "▼ −0.28", "= 0.00".
func (s ShiftResult) String() string {
	return string(s.Direction) + " " + Signed(s.Value, 2)
}

// Signed writes a value with a leading "+" or "−" (a true minus sign) and
// the given decimals; zero has no sign.
func Signed(d decimal.Decimal, places int32) string {
	text := rounding.Fixed(d.Abs(), places)
	switch rounding.Round(d, places).Sign() {
	case 1:
		return "+" + text
	case -1:
		return "−" + text
	}
	return text
}
