package golden

import (
	"fmt"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/scoring"
	"github.com/shopspring/decimal"
)

// The rows the named checks in 10-golden-checks.md refer to.
const (
	awkwardDuo   = "The Awkward Duo"
	bondsOfIce   = "Bonds of Ice"
	loneWolf     = "Lone Wolf of the Slums, Felt's Noisy Days"
	beforeAfter  = "The Oni Sisters of the Hidden Village: Before and After Pleiades"
	v3Decimals   = 2
	v2Decimals   = 1
	shiftDecimal = 2
)

// exactShifts are the two Shifts where exact decimals beat the sheet's
// floats (10-golden-checks.md): the expected value replaces the sheet's.
var exactShifts = map[string]struct{ want, sheet string }{
	loneWolf:    {"0.28", "0.27"},
	beforeAfter: {"-0.28", "-0.27"},
}

// v2Spelling maps a v3 row's title to the v2 tab's spelling where the two
// sheet tabs disagree (a typo in the v2 tab), so the Shift finds its v2 score.
var v2Spelling = map[string]string{
	"Emilia's Starry Sky Classroom": "Emilia's Starry Star Classroom",
}

type v3Row struct {
	name                           string
	character, world, reach, craft decimal.Decimal
	sheetScore                     decimal.Decimal
	sheetV2                        decimal.NullDecimal
	sheetShift                     decimal.NullDecimal
	sheetWorthIt                   string
	result                         scoring.Result
}

type v2Row struct {
	name                       string
	psychology, lore, delivery decimal.Decimal
	sheetScore                 decimal.Decimal
	result                     scoring.Result
}

func num(t table, i int, row map[string]string, col string) (decimal.Decimal, error) {
	v, err := decimal.NewFromString(row[col])
	if err != nil {
		return v, fmt.Errorf("%s row %d, %s: %q is not a number", t.name, i+1, col, row[col])
	}
	return v, nil
}

func optionalNum(t table, i int, row map[string]string, col string) (decimal.NullDecimal, error) {
	if row[col] == "" {
		return decimal.NullDecimal{}, nil
	}
	v, err := num(t, i, row, col)
	return decimal.NullDecimal{Decimal: v, Valid: err == nil}, err
}

func loadV3() ([]v3Row, error) {
	t, err := readTable("sidecontent-v3.tsv",
		"Name", "Character", "World", "Reach", "Craft", "SheetScore", "SheetV2Score", "SheetShift", "SheetWorthIt")
	if err != nil {
		return nil, err
	}
	out := make([]v3Row, 0, len(t.rows))
	for i, row := range t.rows {
		r := v3Row{name: row["Name"], sheetWorthIt: row["SheetWorthIt"]}
		for _, f := range []struct {
			to  *decimal.Decimal
			col string
		}{{&r.character, "Character"}, {&r.world, "World"}, {&r.reach, "Reach"}, {&r.craft, "Craft"}, {&r.sheetScore, "SheetScore"}} {
			if *f.to, err = num(t, i, row, f.col); err != nil {
				return nil, err
			}
		}
		if r.sheetV2, err = optionalNum(t, i, row, "SheetV2Score"); err != nil {
			return nil, err
		}
		if r.sheetShift, err = optionalNum(t, i, row, "SheetShift"); err != nil {
			return nil, err
		}
		r.result = scoring.V3(r.character, r.world, r.reach, r.craft)
		out = append(out, r)
	}
	return out, nil
}

func loadV2() ([]v2Row, error) {
	t, err := readTable("v2-archive.tsv", "Name", "Psychology", "Lore", "Delivery", "SheetScore")
	if err != nil {
		return nil, err
	}
	out := make([]v2Row, 0, len(t.rows))
	for i, row := range t.rows {
		r := v2Row{name: row["Name"]}
		for _, f := range []struct {
			to  *decimal.Decimal
			col string
		}{{&r.psychology, "Psychology"}, {&r.lore, "Lore"}, {&r.delivery, "Delivery"}, {&r.sheetScore, "SheetScore"}} {
			if *f.to, err = num(t, i, row, f.col); err != nil {
				return nil, err
			}
		}
		r.result = scoring.Sum(r.psychology, r.lore, r.delivery)
		out = append(out, r)
	}
	return out, nil
}

func fixed(d decimal.Decimal, places int32) string { return rounding.Fixed(d, places) }

// minus writes a negative number with a true minus sign, as the spec does.
func minus(s string) string { return strings.Replace(s, "-", "−", 1) }

func scoringSections() ([]Section, error) {
	v3, err := loadV3()
	if err != nil {
		return nil, err
	}
	v2, err := loadV2()
	if err != nil {
		return nil, err
	}
	v2ByName := make(map[string]v2Row, len(v2))
	for _, r := range v2 {
		v2ByName[r.name] = r
	}
	findV2 := func(v3name string) (v2Row, bool) {
		if alt, ok := v2Spelling[v3name]; ok {
			v3name = alt
		}
		r, ok := v2ByName[v3name]
		return r, ok
	}
	v3ByName := make(map[string]v3Row, len(v3))
	for _, r := range v3 {
		v3ByName[r.name] = r
	}

	named := Section{
		Title:  "Scoring: the named checks",
		Source: "docs/spec/10-golden-checks.md and 03-rules-and-maths.md",
	}
	add := func(name, expected, actual, note string) {
		named.Checks = append(named.Checks, Check{Name: name, Expected: expected, Actual: actual, Note: note, OK: expected == actual})
	}
	missing := func(name, expected, row string) {
		named.Checks = append(named.Checks, Check{Name: name, Expected: expected, Actual: "row not found", Note: row})
	}

	// The Awkward Duo: the float test.
	if r, ok := v3ByName[awkwardDuo]; ok {
		top, mid, low := scoring.TopMidLow(r.character, r.world, r.reach)
		add("The Awkward Duo: Top, Mid, Low", "2.6 · 2.5 · 1.1", top.String()+" · "+mid.String()+" · "+low.String(), "")
		add("The Awkward Duo: Yield", "4.775", r.result.Yield.Decimal.String(), "")
		add("The Awkward Duo: exact score → shown", "5.075 → 5.08",
			r.result.Score.String()+" → "+fixed(r.result.Score, v3Decimals), "a binary float would show 5.07")
	} else {
		missing("The Awkward Duo", "5.075 → 5.08", awkwardDuo)
	}

	// Rounding and division.
	add("Rounding: 0.125 shows 0.13", "0.13", fixed(rounding.MustParse("0.125"), 2), "rounding half to even would give 0.12")
	add("Rounding: −0.275 shows −0.28", "−0.28", minus(fixed(rounding.MustParse("-0.275"), 2)), "half away from zero on both sides")
	add("Division keeps 28 digits: 2 ÷ 3", "0.6666666666666666666666666667",
		rounding.Div(decimal.NewFromInt(2), decimal.NewFromInt(3)).String(), "like gen 1's C# decimal")

	// Held at 10.00, and ties.
	if r, ok := v3ByName[bondsOfIce]; ok {
		add("Bonds of Ice: score · uncapped", "10.00 · 10.59 uncapped",
			fixed(r.result.Score, v3Decimals)+" · "+fixed(r.result.Uncapped, v3Decimals)+" uncapped", "")
	} else {
		missing("Bonds of Ice", "10.00 · 10.59 uncapped", bondsOfIce)
	}
	entries := make([]scoring.Entry, len(v3))
	held := 0
	for i, r := range v3 {
		entries[i] = scoring.Entry{ID: r.name, Score: r.result.Score, Uncapped: r.result.Uncapped}
		if fixed(r.result.Score, v3Decimals) == "10.00" {
			held++
		}
	}
	ranked := scoring.Rank(entries)
	var top []string
	for _, e := range ranked[:min(held, len(ranked))] {
		top = append(top, fixed(e.Uncapped, v3Decimals))
	}
	add("Held at 10.00", "6 entries", fmt.Sprintf("%d entries", held), "")
	add("Rankings order the six by uncapped", "10.59, 10.56, 10.43, 10.14, 10.11, 10.05", strings.Join(top, ", "),
		"uncapped from 10.05 to 10.59, highest first")
	ranks := make([]string, 0, held)
	for _, e := range ranked[:min(held, len(ranked))] {
		ranks = append(ranks, fmt.Sprint(e.Rank))
	}
	add("…and give them ranks 1 to 6", "1, 2, 3, 4, 5, 6", strings.Join(ranks, ", "), "no two share score and uncapped")

	// Shift: exact maths beats the sheet on two rows.
	for _, name := range []string{loneWolf, beforeAfter} {
		want := exactShifts[name]
		label := "Shift beats the sheet: " + name
		r, ok3 := v3ByName[name]
		o, ok2 := findV2(name)
		if !ok3 || !ok2 {
			missing(label, minus(want.want), name)
			continue
		}
		s := scoring.Shift(r.result.Score, o.result.Score)
		add(label, scoring.Signed(rounding.MustParse(want.want), shiftDecimal), scoring.Signed(s.Value, shiftDecimal),
			fmt.Sprintf("%s − %s = %s; the sheet's floats said %s", r.result.Score, o.result.Score,
				minus(r.result.Score.Sub(o.result.Score).String()), minus(want.sheet)))
	}

	// v2 clamp: a total of −1.5 shows 0.0.
	var clamped []string
	for _, r := range v2 {
		if r.result.Uncapped.IsNegative() {
			clamped = append(clamped, minus(r.result.Uncapped.String())+" → "+fixed(r.result.Score, v2Decimals))
		}
	}
	add("v2 clamp: a total of −1.5 shows 0.0", "−1.5 → 0.0", strings.Join(clamped, "; "), "")

	// Rows without a v2 score have no Shift; every other Shift equals the sheet's.
	noV2, sheetNoV2, equal, withShift := 0, 0, 0, 0
	for _, r := range v3 {
		if !r.sheetV2.Valid {
			sheetNoV2++
		}
		o, ok := findV2(r.name)
		if !ok {
			noV2++
			continue
		}
		if _, exact := exactShifts[r.name]; exact || !r.sheetShift.Valid {
			continue
		}
		withShift++
		if scoring.Shift(r.result.Score, o.result.Score).Value.Equal(r.sheetShift.Decimal) {
			equal++
		}
	}
	add("Rows without a v2 score have no Shift", fmt.Sprintf("%d without v2, no Shift", sheetNoV2),
		fmt.Sprintf("%d without v2, no Shift", noV2), "")
	add("Every other Shift equals the sheet's", fmt.Sprintf("%d of %d", withShift, withShift),
		fmt.Sprintf("%d of %d", equal, withShift), "")

	// Worth it.
	yes, no := 0, 0
	for _, r := range v3 {
		switch r.result.WorthIt {
		case scoring.WorthItYes:
			yes++
		case scoring.WorthItNo:
			no++
		}
	}
	add("Worth it", "102 Yes, 0 No", fmt.Sprintf("%d Yes, %d No", yes, no), "")

	// Bands come from the displayed score (03).
	b := scoring.Show(rounding.MustParse("1.995"), v3Decimals)
	add("Band of 1.995 (v3)", "2.00 · Score band 2–3.99 (orange)", b.Displayed+" · "+b.Band.Label(),
		"picked from the displayed score, never coloured as 1.99")
	b = scoring.Show(rounding.MustParse("1.95"), v2Decimals)
	add("Band of 1.95 (v2)", "2.0 · Score band 2–3.99 (orange)", b.Displayed+" · "+b.Band.Label(), "v2 rounds to 1 decimal first")

	return []Section{named, v3Section(v3, findV2), v2Section(v2)}, nil
}

// v3Section checks every row of sidecontent-v3.tsv: the score with 2
// decimals, Worth it, and the Shift from v2.
func v3Section(rows []v3Row, findV2 func(string) (v2Row, bool)) Section {
	s := Section{
		Title:  fmt.Sprintf("v3 scores: every row (%d)", len(rows)),
		Source: "sidecontent-v3.tsv: score · Worth it · Shift from v2",
	}
	for _, r := range rows {
		shown := fixed(r.result.Score, v3Decimals)
		ok := rounding.MustParse(shown).Equal(r.sheetScore) && string(r.result.WorthIt) == r.sheetWorthIt
		expShift, actShift, note := "no Shift", "no Shift", ""

		if r.sheetShift.Valid {
			want := r.sheetShift.Decimal
			if e, exact := exactShifts[r.name]; exact {
				want = rounding.MustParse(e.want)
				note = "the sheet said " + minus(e.sheet) + "; exact maths wins"
			}
			expShift = scoring.Signed(want, shiftDecimal)
			if o, found := findV2(r.name); found {
				v := scoring.Shift(r.result.Score, o.result.Score).Value
				actShift = scoring.Signed(v, shiftDecimal)
				ok = ok && v.Equal(want)
				// The v2 score this row found must be the one the sheet used.
				if r.sheetV2.Valid && !rounding.Round(o.result.Score, v2Decimals).Equal(r.sheetV2.Decimal) {
					ok = false
					note = "matched the wrong v2 row"
				}
			} else {
				ok = false
				note = "no v2 row with this title"
			}
		} else if _, found := findV2(r.name); found {
			actShift, ok = "has a Shift", false
		}

		s.Checks = append(s.Checks, Check{
			Name:     r.name,
			Expected: fixed(r.sheetScore, v3Decimals) + " · " + r.sheetWorthIt + " · " + expShift,
			Actual:   shown + " · " + string(r.result.WorthIt) + " · " + actShift,
			Note:     note,
			OK:       ok,
		})
	}
	return s
}

// v2Section checks every row of v2-archive.tsv: the score with 1 decimal.
func v2Section(rows []v2Row) Section {
	s := Section{
		Title:  fmt.Sprintf("v2 scores: every row (%d)", len(rows)),
		Source: "v2-archive.tsv: Psychology + Lore + Delivery, clamped to 0–10, 1 decimal",
	}
	for _, r := range rows {
		shown := fixed(r.result.Score, v2Decimals)
		s.Checks = append(s.Checks, Check{
			Name:     r.name,
			Expected: fixed(r.sheetScore, v2Decimals),
			Actual:   shown,
			OK:       rounding.MustParse(shown).Equal(r.sheetScore),
		})
	}
	return s
}
