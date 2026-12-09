package rounding

import (
	"testing"

	"github.com/shopspring/decimal"
)

func TestRoundHalfAwayFromZero(t *testing.T) {
	tests := []struct {
		in     string
		places int32
		want   string
	}{
		{"5.075", 2, "5.08"},   // The Awkward Duo: a binary float would show 5.07
		{"0.125", 2, "0.13"},   // half to even would give 0.12
		{"-0.275", 2, "-0.28"}, // away from zero on the negative side too
		{"0.275", 2, "0.28"},
		{"-0.125", 2, "-0.13"},
		{"2.5", 0, "3"},
		{"-2.5", 0, "-3"},
		{"0.05", 1, "0.1"},
		{"-1.5", 1, "-1.5"},
		{"10.5875", 2, "10.59"}, // Bonds of Ice's uncapped score
		{"1.994999", 2, "1.99"},
		{"1.995", 2, "2.00"},
		{"-0.004", 2, "0.00"}, // never "-0.00"
		{"10", 2, "10.00"},
	}
	for _, tt := range tests {
		got := Fixed(MustParse(tt.in), tt.places)
		if got != tt.want {
			t.Errorf("Fixed(%s, %d) = %s, want %s", tt.in, tt.places, got, tt.want)
		}
	}
}

// The division precision is pinned: 28 digits after the point, like gen 1's
// C# decimal (D7, R1).
func TestDivKeeps28Digits(t *testing.T) {
	tests := []struct{ a, b, want string }{
		{"1", "3", "0.3333333333333333333333333333"},
		{"2", "3", "0.6666666666666666666666666667"},
		{"-2", "3", "-0.6666666666666666666666666667"},
		{"19.1", "4", "4.775"}, // The Awkward Duo's Yield
		{"10", "4", "2.5"},
	}
	for _, tt := range tests {
		got := Div(MustParse(tt.a), MustParse(tt.b))
		if !got.Equal(MustParse(tt.want)) {
			t.Errorf("Div(%s, %s) = %s, want %s", tt.a, tt.b, got, tt.want)
		}
	}
}

func TestClamp(t *testing.T) {
	zero, ten := decimal.Zero, MustParse("10")
	tests := []struct{ in, want string }{
		{"-1.5", "0"},
		{"0", "0"},
		{"5.075", "5.075"},
		{"10", "10"},
		{"10.5875", "10"},
	}
	for _, tt := range tests {
		if got := Clamp(MustParse(tt.in), zero, ten); !got.Equal(MustParse(tt.want)) {
			t.Errorf("Clamp(%s) = %s, want %s", tt.in, got, tt.want)
		}
	}
}

// Fuzz: rounding is symmetric (−x rounds to the mirror of x) and never moves
// a value by more than half of the last kept digit (D7, R3).
func FuzzRoundSymmetric(f *testing.F) {
	f.Add(int64(5075), int8(-3), int8(2))
	f.Add(int64(-275), int8(-3), int8(2))
	f.Add(int64(125), int8(-3), int8(2))
	f.Add(int64(25), int8(-1), int8(0))
	f.Add(int64(1), int8(-30), int8(28))
	f.Fuzz(func(t *testing.T, mantissa int64, exp, places int8) {
		d := decimal.New(mantissa, int32(exp%30))
		p := int32(places % 30)
		if p < 0 {
			p = -p
		}
		up, down := Round(d, p), Round(d.Neg(), p)
		if !up.Equal(down.Neg()) {
			t.Fatalf("Round(%s, %d) = %s but Round(-%s) = %s", d, p, up, d, down)
		}
		half := decimal.New(5, -p-1)
		if up.Sub(d).Abs().GreaterThan(half) {
			t.Fatalf("Round(%s, %d) = %s moved more than %s", d, p, up, half)
		}
	})
}
