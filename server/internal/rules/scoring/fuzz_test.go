package scoring

import (
	"testing"

	"github.com/shopspring/decimal"
)

// inRange turns any fuzzed number into a value with 2 decimals inside
// [low, high] (both in hundredths), as a rating form would allow.
func inRange(n int32, low, high int64) decimal.Decimal {
	span := high - low + 1
	v := int64(n) % span
	if v < 0 {
		v += span
	}
	return decimal.New(low+v, -2)
}

var ten = decimal.NewFromInt(10)

func between0and10(t *testing.T, r Result) {
	t.Helper()
	if r.Score.IsNegative() || r.Score.GreaterThan(ten) {
		t.Fatalf("score %s is outside 0–10 (uncapped %s)", r.Score, r.Uncapped)
	}
	shown := Show(r.Score, 2)
	if shown.Band.Number < 1 || shown.Band.Number > 7 {
		t.Fatalf("score %s has no band", r.Score)
	}
}

// A v3 score always lands between 0 and 10, the order of Character, World
// and Reach never matters, and Worth it follows its rule (D7, R3).
func FuzzV3(f *testing.F) {
	f.Add(int32(250), int32(110), int32(260), int32(30))
	f.Add(int32(500), int32(500), int32(500), int32(100))
	f.Add(int32(0), int32(0), int32(0), int32(-300))
	f.Fuzz(func(t *testing.T, c, w, r, craft int32) {
		character, world, reach := inRange(c, 0, 500), inRange(w, 0, 500), inRange(r, 0, 500)
		cr := inRange(craft, -300, 100)
		res := V3(character, world, reach, cr)
		between0and10(t, res)

		for _, p := range [][3]decimal.Decimal{
			{world, reach, character}, {reach, character, world}, {reach, world, character},
		} {
			if other := V3(p[0], p[1], p[2], cr); !other.Uncapped.Equal(res.Uncapped) {
				t.Fatalf("order changed the score: %s vs %s", other.Uncapped, res.Uncapped)
			}
		}
		if !res.Uncapped.Equal(res.Yield.Decimal.Add(cr)) {
			t.Fatalf("uncapped %s is not Yield %s + Craft %s", res.Uncapped, res.Yield.Decimal, cr)
		}
		wantNo := cr.LessThanOrEqual(decimal.NewFromInt(-2)) && res.Yield.Decimal.LessThan(decimal.NewFromInt(3))
		if (res.WorthIt == WorthItNo) != wantNo {
			t.Fatalf("worth it %q for craft %s and yield %s", res.WorthIt, cr, res.Yield.Decimal)
		}
	})
}

// A sum score (v2 and Drafts) always lands between 0 and 10.
func FuzzSum(f *testing.F) {
	f.Add(int32(270), int32(140), int32(50))
	f.Add(int32(60), int32(20), int32(-230))
	f.Fuzz(func(t *testing.T, a, b, c int32) {
		res := Sum(inRange(a, 0, 450), inRange(b, 0, 450), inRange(c, -300, 100))
		between0and10(t, res)
	})
}
