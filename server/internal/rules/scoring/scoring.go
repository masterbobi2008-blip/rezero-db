// Package scoring turns a rating's component values into a score (03,
// "Scoring"). It is pure maths: no database, network or clock, exact
// decimals only.
//
// Two formulas exist, as in gen 1:
//   - FormulaV3, "v3's formula": Yield from the three content components plus
//     Craft (rubric v3, Current since 28 Nov 2026, and Drafts built on it);
//   - FormulaSum, "sum of the components": every value added up (rubric v2,
//     shown with 1 decimal, and Drafts that pick it).
//
// Either way the score is clamped to 0–10. The unclamped total is kept as
// "uncapped" for ties at 10.00.
package scoring

import (
	"errors"
	"fmt"
	"sort"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/shopspring/decimal"
)

// Formula names how a rubric version turns values into a score. The value is
// what a rubric version stores (phase 6).
type Formula string

const (
	FormulaV3  Formula = "v3"
	FormulaSum Formula = "sum"
)

var (
	minScore = decimal.Zero
	maxScore = decimal.NewFromInt(10)

	five = decimal.NewFromInt(5)
	two  = decimal.NewFromInt(2)
	four = decimal.NewFromInt(4)

	worthItCraft = decimal.NewFromInt(-2)
	worthItYield = decimal.NewFromInt(3)
)

// WorthIt is v3's verdict. Other formulas have none.
type WorthIt string

const (
	WorthItNone WorthIt = ""
	WorthItYes  WorthIt = "Yes"
	WorthItNo   WorthIt = "No"
)

// Result is a scored rating, unrounded. Round only to show a value (Show)
// or to compare a shown value (Shift, bands).
type Result struct {
	// Uncapped is the total before clamping (v3: Yield + Craft).
	Uncapped decimal.Decimal
	// Score is Uncapped clamped to 0–10. Official numbers, Shift and
	// rankings use this, never a rounded copy.
	Score decimal.Decimal
	// Yield exists only for FormulaV3.
	Yield decimal.NullDecimal
	// WorthIt is WorthItNone except for FormulaV3.
	WorthIt WorthIt
}

// ErrValues means the values don't fit the formula (wrong count).
var ErrValues = errors.New("scoring: wrong number of values for the formula")

// Calculate scores one complete rating. values come in the rubric version's
// component order (v3: Character, World, Reach, Craft). A rating with any
// value missing is unscored (03, v3 step 6) and must not be passed here.
// Range checks (a value inside its component's range) are the API's job.
func Calculate(f Formula, values []decimal.Decimal) (Result, error) {
	switch f {
	case FormulaV3:
		if len(values) != 4 {
			return Result{}, fmt.Errorf("%w: v3 needs 4, got %d", ErrValues, len(values))
		}
		return V3(values[0], values[1], values[2], values[3]), nil
	case FormulaSum:
		if len(values) == 0 {
			return Result{}, fmt.Errorf("%w: sum needs at least 1", ErrValues)
		}
		return Sum(values...), nil
	default:
		return Result{}, fmt.Errorf("scoring: unknown formula %q", f)
	}
}

// V3 is "Sidecontent Rating Index v3" (03):
//  1. Character, World and Reach sorted high to low: Top, Mid, Low;
//  2. Yield = (5 × Top + 2 × Mid + Low) ÷ 4;
//  3. Uncapped = Yield + Craft;
//  4. Score = Uncapped clamped to 0–10;
//  5. Worth it is No only when Craft ≤ −2 and the unrounded Yield < 3.
func V3(character, world, reach, craft decimal.Decimal) Result {
	top, mid, low := TopMidLow(character, world, reach)
	yield := rounding.Div(five.Mul(top).Add(two.Mul(mid)).Add(low), four)
	uncapped := yield.Add(craft)

	worth := WorthItYes
	if craft.LessThanOrEqual(worthItCraft) && yield.LessThan(worthItYield) {
		worth = WorthItNo
	}
	return Result{
		Uncapped: uncapped,
		Score:    rounding.Clamp(uncapped, minScore, maxScore),
		Yield:    decimal.NullDecimal{Decimal: yield, Valid: true},
		WorthIt:  worth,
	}
}

// TopMidLow sorts v3's three content components high to low.
func TopMidLow(character, world, reach decimal.Decimal) (top, mid, low decimal.Decimal) {
	v := []decimal.Decimal{character, world, reach}
	sort.Slice(v, func(i, j int) bool { return v[i].GreaterThan(v[j]) })
	return v[0], v[1], v[2]
}

// Sum is "sum of the components": every value added up, clamped to 0–10.
// Rubric v2 (Psychology + Lore + Delivery, 1 decimal) uses it.
func Sum(values ...decimal.Decimal) Result {
	total := decimal.Sum(decimal.Zero, values...)
	return Result{
		Uncapped: total,
		Score:    rounding.Clamp(total, minScore, maxScore),
	}
}
