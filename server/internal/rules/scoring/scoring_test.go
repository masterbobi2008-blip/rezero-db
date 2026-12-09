package scoring

import (
	"errors"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/shopspring/decimal"
)

func d(s string) decimal.Decimal { return rounding.MustParse(s) }

func ds(ss ...string) []decimal.Decimal {
	out := make([]decimal.Decimal, len(ss))
	for i, s := range ss {
		out[i] = d(s)
	}
	return out
}

func TestV3(t *testing.T) {
	tests := []struct {
		name                    string
		character, world, reach string
		craft                   string
		top, mid, low           string
		yield, uncapped, score  string
		shown                   string
		worth                   WorthIt
	}{
		// 03's example (The Awkward Duo): a float would show 5.07.
		{"example", "2.5", "1.1", "2.6", "0.3", "2.6", "2.5", "1.1", "4.775", "5.075", "5.075", "5.08", WorthItYes},
		// Held at 10.00 with uncapped 10.59 (Bonds of Ice).
		{"capped", "5", "4.8", "3.75", "1", "5", "4.8", "3.75", "9.5875", "10.5875", "10", "10.00", WorthItYes},
		{"all zero", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0.00", WorthItYes},
		{"below zero", "0", "0.4", "0", "-3", "0.4", "0", "0", "0.5", "-2.5", "0", "0.00", WorthItNo},
		{"everything", "5", "5", "5", "1", "5", "5", "5", "10", "11", "10", "10.00", WorthItYes},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := V3(d(tt.character), d(tt.world), d(tt.reach), d(tt.craft))
			top, mid, low := TopMidLow(d(tt.character), d(tt.world), d(tt.reach))
			for _, c := range []struct {
				what      string
				got, want decimal.Decimal
			}{
				{"top", top, d(tt.top)},
				{"mid", mid, d(tt.mid)},
				{"low", low, d(tt.low)},
				{"yield", r.Yield.Decimal, d(tt.yield)},
				{"uncapped", r.Uncapped, d(tt.uncapped)},
				{"score", r.Score, d(tt.score)},
			} {
				if !c.got.Equal(c.want) {
					t.Errorf("%s = %s, want %s", c.what, c.got, c.want)
				}
			}
			if !r.Yield.Valid {
				t.Error("v3 must have a Yield")
			}
			if got := Show(r.Score, 2).Displayed; got != tt.shown {
				t.Errorf("shown %s, want %s", got, tt.shown)
			}
			if r.WorthIt != tt.worth {
				t.Errorf("worth it %q, want %q", r.WorthIt, tt.worth)
			}
		})
	}
}

// Worth it is No only when Craft ≤ −2 and the unrounded Yield < 3.
func TestWorthIt(t *testing.T) {
	tests := []struct {
		name                           string
		character, world, reach, craft string
		want                           WorthIt
	}{
		// Three equal values v give Yield 2v, so Yield 3 needs values of 1.5.
		{"low yield, craft −2", "1", "1", "1", "-2", WorthItNo},         // Yield 2
		{"low yield, craft −3", "1", "1", "1", "-3", WorthItNo},         // Yield 2
		{"yield exactly 3", "1.5", "1.5", "1.5", "-2", WorthItYes},      // not below 3
		{"yield just under 3", "1.49", "1.49", "1.49", "-2", WorthItNo}, // 2.98
		{"yield rounds to 3", "1.5", "1.5", "1.49", "-2", WorthItNo},    // 2.9975: the unrounded Yield counts
		{"craft −1.99", "0", "0", "0", "-1.99", WorthItYes},             // craft above −2
		{"high yield, craft −3", "5", "5", "5", "-3", WorthItYes},       // Yield 10
	}
	for _, tt := range tests {
		r := V3(d(tt.character), d(tt.world), d(tt.reach), d(tt.craft))
		if r.WorthIt != tt.want {
			t.Errorf("%s: worth it %q, want %q (yield %s)", tt.name, r.WorthIt, tt.want, r.Yield.Decimal)
		}
	}
}

// v2 is the sum formula with 1 decimal; a total of −1.5 shows 0.0.
func TestSum(t *testing.T) {
	tests := []struct {
		values          []string
		uncapped, shown string
	}{
		{[]string{"2.7", "1.4", "0.5"}, "4.6", "4.6"},
		{[]string{"0.6", "0.2", "-2.3"}, "-1.5", "0.0"},
		{[]string{"4.5", "4.5", "1"}, "10", "10.0"},
		{[]string{"4.5", "4.5", "1", "3"}, "13", "10.0"},
		{[]string{"7"}, "7", "7.0"},
	}
	for _, tt := range tests {
		r := Sum(ds(tt.values...)...)
		if !r.Uncapped.Equal(d(tt.uncapped)) {
			t.Errorf("Sum%v uncapped %s, want %s", tt.values, r.Uncapped, tt.uncapped)
		}
		if got := Show(r.Score, 1).Displayed; got != tt.shown {
			t.Errorf("Sum%v shows %s, want %s", tt.values, got, tt.shown)
		}
		if r.Yield.Valid || r.WorthIt != WorthItNone {
			t.Errorf("Sum%v must have no Yield and no Worth it", tt.values)
		}
	}
}

func TestCalculate(t *testing.T) {
	r, err := Calculate(FormulaV3, ds("2.5", "1.1", "2.6", "0.3"))
	if err != nil || !r.Score.Equal(d("5.075")) {
		t.Fatalf("v3: %v, %v", r.Score, err)
	}
	r, err = Calculate(FormulaSum, ds("2.7", "1.4", "0.5"))
	if err != nil || !r.Score.Equal(d("4.6")) {
		t.Fatalf("sum: %v, %v", r.Score, err)
	}
	if _, err := Calculate(FormulaV3, ds("1", "2", "3")); !errors.Is(err, ErrValues) {
		t.Errorf("v3 with 3 values: %v", err)
	}
	if _, err := Calculate(FormulaSum, nil); !errors.Is(err, ErrValues) {
		t.Errorf("sum with no values: %v", err)
	}
	if _, err := Calculate("other", ds("1")); err == nil {
		t.Error("an unknown formula must fail")
	}
}

func TestShift(t *testing.T) {
	tests := []struct {
		from, to string
		want     string
	}{
		{"5.775", "5.5", "▲ +0.28"}, // sheet: 0.27, exact maths wins
		{"5.825", "6.1", "▼ −0.28"}, // sheet: −0.27
		{"5.075", "4.6", "▲ +0.48"},
		{"10", "10", "= 0.00"},
		{"5.004", "5", "= 0.00"}, // too small to show is "="
		{"5", "5.005", "▼ −0.01"},
	}
	for _, tt := range tests {
		if got := Shift(d(tt.from), d(tt.to)).String(); got != tt.want {
			t.Errorf("Shift(%s, %s) = %s, want %s", tt.from, tt.to, got, tt.want)
		}
	}
}

// Bands come from the displayed score: 1.995 shows 2.00 and is orange.
func TestBands(t *testing.T) {
	tests := []struct {
		score    string
		decimals int32
		shown    string
		band     int
		label    string
	}{
		{"0", 2, "0.00", 1, "Score band 0–1.99 (red)"},
		{"1.994", 2, "1.99", 1, "Score band 0–1.99 (red)"},
		{"1.995", 2, "2.00", 2, "Score band 2–3.99 (orange)"},
		{"3.999", 2, "4.00", 3, "Score band 4–4.99 (amber)"},
		{"5.075", 2, "5.08", 4, "Score band 5–5.99 (yellow)"},
		{"6", 2, "6.00", 5, "Score band 6–7.99 (lime)"},
		{"8.994", 2, "8.99", 6, "Score band 8–8.99 (green)"},
		{"8.995", 2, "9.00", 7, "Score band 9–10 (emerald)"},
		{"10", 2, "10.00", 7, "Score band 9–10 (emerald)"},
		{"1.95", 1, "2.0", 2, "Score band 2–3.99 (orange)"}, // v2 rounds to 1 decimal first
		{"1.94", 1, "1.9", 1, "Score band 0–1.99 (red)"},
	}
	for _, tt := range tests {
		s := Show(d(tt.score), tt.decimals)
		if s.Displayed != tt.shown || s.Band.Number != tt.band || s.Band.Label() != tt.label {
			t.Errorf("Show(%s, %d) = %s, band %d %q; want %s, band %d %q",
				tt.score, tt.decimals, s.Displayed, s.Band.Number, s.Band.Label(), tt.shown, tt.band, tt.label)
		}
		if s.Exact != d(tt.score).String() {
			t.Errorf("exact %s, want %s", s.Exact, tt.score)
		}
	}
}

func TestRank(t *testing.T) {
	in := []Entry{
		{"a", d("8"), d("8")},
		{"b", d("10"), d("10.05")},
		{"c", d("10"), d("10.5875")},
		{"d", d("5.075"), d("5.075")},
		{"e", d("8"), d("8")},       // same as a: shares its rank
		{"f", d("5.08"), d("5.08")}, // shows like d but is higher
	}
	want := []struct {
		id   string
		rank int
	}{{"c", 1}, {"b", 2}, {"a", 3}, {"e", 3}, {"f", 5}, {"d", 6}}
	got := Rank(in)
	for i, w := range want {
		if got[i].ID != w.id || got[i].Rank != w.rank {
			t.Fatalf("place %d: got %s rank %d, want %s rank %d", i, got[i].ID, got[i].Rank, w.id, w.rank)
		}
	}
}
