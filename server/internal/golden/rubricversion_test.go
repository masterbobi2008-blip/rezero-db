package golden

import (
	"cmp"
	"slices"
	"strings"
	"testing"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

// The page of v2 on gen 1's ratings (phase 63): every Shift worked out a second
// way, straight from the rows of v2-archive.tsv and sidecontent-v3.tsv, and the
// three groups with every story in the order of its Shift.
func TestThePageOfV2IsTheArchive(t *testing.T) {
	w, rows := rubricWorld(t)
	v, err := w.RubricVersion("V2") // the case of the address doesn't matter
	if err != nil {
		t.Fatal(err)
	}
	if v.Title != "The Observer's Refined Index" || v.Line != "v2, Archived" || v.Shape != api.RubricVersionViewShapeGroups || v.Next != nil || v.Rated != "" {
		t.Errorf("%q, %q, %s, %v, %q", v.Title, v.Line, v.Shape, v.Next, v.Rated)
	}
	old, err := loadV2()
	if err != nil {
		t.Fatal(err)
	}
	type want struct {
		name, mine, now, shift string
		size                   decimal.Decimal
	}
	groups := map[api.RubricChangeWay][]want{}
	for _, r := range rows {
		name := r.name
		if s, ok := v2Spelling[name]; ok {
			name = s
		}
		at := slices.IndexFunc(old, func(o v2Row) bool { return o.name == name })
		if at < 0 {
			continue
		}
		shift := rounding.Round(r.result.Score.Sub(old[at].result.Score), 2)
		way, text := api.RubricChangeWayStayed, "="
		switch shift.Sign() {
		case 1:
			way, text = api.RubricChangeWayUp, "▲ "+fixed(shift, 2)
		case -1:
			way, text = api.RubricChangeWayDown, "▼ "+fixed(shift.Neg(), 2)
		}
		groups[way] = append(groups[way], want{r.name, fixed(old[at].sheetScore, 1), fixed(r.result.Score, 2), text, shift.Abs()})
	}
	all := 0
	for _, g := range v.Groups {
		expected := groups[g.Way]
		all += len(g.Stories)
		slices.SortFunc(expected, func(a, b want) int {
			return cmp.Or(b.size.Cmp(a.size), cmp.Compare(strings.ToLower(a.name), strings.ToLower(b.name)))
		})
		if len(expected) != len(g.Stories) || g.Count != fixed(decimal.NewFromInt(int64(len(expected))), 0) {
			t.Fatalf("%s: %s, %d stories, the files say %d", g.Way, g.Count, len(g.Stories), len(expected))
		}
		for i, s := range g.Stories {
			x := expected[i]
			if s.Title != x.name || s.Mine != x.mine || s.Score.Shown != x.now || s.Shift != x.shift {
				t.Errorf("%s %d: %s %s %s %s, the files say %s %s %s %s", g.Way, i, s.Title, s.Mine, s.Score.Shown, s.Shift, x.name, x.mine, x.now, x.shift)
			}
		}
	}
	// One story of the archive was never rated with v3, so the files hold no Shift for it.
	if all != len(old)-1 || len(v.Without) != 0 {
		t.Errorf("%d with a Shift and %d without, of %d", all, len(v.Without), len(old))
	}
	if v.First == nil || *v.First != api.RubricChangeWayUp {
		t.Errorf("opens on %v", v.First)
	}
}
