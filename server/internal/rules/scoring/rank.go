package scoring

import (
	"sort"

	"github.com/shopspring/decimal"
)

// Entry is one scored story to rank. ID is whatever the caller uses to find
// the story again; scoring never looks inside it.
type Entry struct {
	ID       string
	Score    decimal.Decimal // clamped, unrounded
	Uncapped decimal.Decimal
}

// Ranked is an Entry with its place.
type Ranked struct {
	Entry
	Rank int
}

// Rank orders stories for Rankings and every "top N" (03, "Uncapped score
// and ties"): by score, then by uncapped, both high to low, comparing exact
// values. Stories with the same score and the same uncapped share a rank,
// and the next rank skips (1, 2, 2, 4). Within a shared rank the input order
// is kept, so the caller decides that order. Unscored stories never reach
// here: they are left out of rankings and averages.
func Rank(entries []Entry) []Ranked {
	out := make([]Ranked, len(entries))
	for i, e := range entries {
		out[i] = Ranked{Entry: e}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if c := out[i].Score.Cmp(out[j].Score); c != 0 {
			return c > 0
		}
		return out[i].Uncapped.GreaterThan(out[j].Uncapped)
	})
	for i := range out {
		if i > 0 && out[i].Score.Equal(out[i-1].Score) && out[i].Uncapped.Equal(out[i-1].Uncapped) {
			out[i].Rank = out[i-1].Rank
		} else {
			out[i].Rank = i + 1
		}
	}
	return out
}
