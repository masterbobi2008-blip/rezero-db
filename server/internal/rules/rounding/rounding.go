// Package rounding holds the rules engine's one shared way to divide and
// round exact decimals (D7, R1). Every rule that rounds or divides goes
// through it, so the whole app rounds the same way gen 1 and the sheet did.
//
// No float types here or anywhere under rules/: a lint rule fails CI if one
// appears (see .golangci.yml).
package rounding

import "github.com/shopspring/decimal"

// DivisionDigits is how many digits after the point a division keeps:
// 28, to match gen 1's C# decimal. The queue (phase 4) rounds a running total
// of days up to a whole day, so a shorter division could move a date.
const DivisionDigits = 28

// Div divides a by b, keeping DivisionDigits digits after the point (the
// last one rounded half away from zero). b must not be zero.
func Div(a, b decimal.Decimal) decimal.Decimal {
	return a.DivRound(b, DivisionDigits)
}

// Round rounds d to the given number of digits after the point, half away
// from zero: 5.075 → 5.08, 0.125 → 0.13, −0.275 → −0.28. (Rounding half to
// even, the default in many languages, would give 0.12; that's wrong here.)
func Round(d decimal.Decimal, places int32) decimal.Decimal {
	return d.Round(places)
}

// Fixed rounds d like Round and writes it with exactly that many digits
// after the point: Fixed(5.075, 2) is "5.08", Fixed(10, 2) is "10.00".
func Fixed(d decimal.Decimal, places int32) string {
	return Round(d, places).StringFixed(places)
}

// Clamp keeps d between low and high (inclusive).
func Clamp(d, low, high decimal.Decimal) decimal.Decimal {
	if d.LessThan(low) {
		return low
	}
	if d.GreaterThan(high) {
		return high
	}
	return d
}

// MustParse reads a decimal written as text ("5.075"). It panics on bad
// text, so use it only for constants in code and tests; anything typed by a
// person or read from a file goes through decimal.NewFromString and its error.
func MustParse(s string) decimal.Decimal {
	return decimal.RequireFromString(s)
}
