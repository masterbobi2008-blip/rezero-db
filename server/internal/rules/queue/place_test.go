package queue

import (
	"slices"
	"testing"

	"github.com/shopspring/decimal"
)

func vol(n int) Item      { return Item{Kind: Volume, Volume: n} }
func tale(id string) Item { it := Item{Kind: Story}; it.Work.ID = id; return it }

func TestAnItemBelongsToTheVolumeBeforeIt(t *testing.T) {
	cases := []struct {
		name    string
		items   []Item
		started int
		want    []int
	}{
		{"after its volume", []Item{vol(6), tale("a"), vol(7), tale("b"), tale("c")}, 6, []int{6, 6, 7, 7, 7}},
		{"before the first volume", []Item{tale("a"), vol(7), tale("b")}, 6, []int{6, 7, 7}},
		{"before Volume 1", []Item{tale("a"), vol(1)}, 0, []int{0, 1}},
		{"no volume in the queue", []Item{tale("a"), tale("b")}, 6, []int{6, 6}},
		{"empty", nil, 6, []int{}},
	}
	for _, c := range cases {
		if got := Belongs(c.items, c.started); !slices.Equal(got, c.want) {
			t.Errorf("%s: %v, want %v", c.name, got, c.want)
		}
	}
}

func TestTheEndOfAVolumesPart(t *testing.T) {
	q := []Item{tale("x"), vol(5), tale("a"), vol(7), tale("b")}
	for volume, want := range map[int]int{5: 3, 7: 5, 6: 3, 8: 5, 2: 1} {
		if got := EndOf(q, volume); got != want {
			t.Errorf("Volume %d: %d, want %d", volume, got, want)
		}
	}
	if got := EndOf(nil, 6); got != 0 {
		t.Errorf("an empty queue: %d", got)
	}
}

func TestAKeyBetweenTwoOthers(t *testing.T) {
	d := func(s string) decimal.NullDecimal {
		if s == "" {
			return decimal.NullDecimal{}
		}
		return decimal.NewNullDecimal(decimal.RequireFromString(s))
	}
	for _, c := range [][3]string{
		{"", "", "1"}, {"46", "", "47"}, {"46.5", "", "47"}, {"", "10", "9"}, {"", "9.5", "9"},
		{"10", "20", "15"}, {"1", "2", "1.5"}, {"1", "1.5", "1.2"}, {"1.2", "1.3", "1.25"}, {"0.999", "1", "0.9995"},
	} {
		if got := Between(d(c[0]), d(c[1])); !got.Equal(decimal.RequireFromString(c[2])) {
			t.Errorf("between %q and %q: %s, want %s", c[0], c[1], got, c[2])
		}
	}
	// Sixty inserts in the same gap still fit, each strictly inside.
	lo, hi := decimal.RequireFromString("1"), decimal.RequireFromString("2")
	for range 60 {
		k := Between(decimal.NewNullDecimal(lo), decimal.NewNullDecimal(hi))
		if !k.GreaterThan(lo) || !k.LessThan(hi) {
			t.Fatalf("%s isn't between %s and %s", k, lo, hi)
		}
		hi = k
	}
}
