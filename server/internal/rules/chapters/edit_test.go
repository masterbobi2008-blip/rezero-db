package chapters

import (
	"slices"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/shopspring/decimal"
)

// sixParts is a book like the prototype's: a prologue, four chapters and an
// epilogue. -1 is a page not typed.
func sixParts(starts ...int) []Typed {
	parts := []Typed{{Part: Part{Kind: Prologue}}, {Part: Part{Kind: Chapter, Number: 1}}, {Part: Part{Kind: Chapter, Number: 2}},
		{Part: Part{Kind: Chapter, Number: 3}}, {Part: Part{Kind: Chapter, Number: 4}}, {Part: Part{Kind: Epilogue}}}
	for i, s := range starts {
		if s >= 0 {
			parts[i].Start, parts[i].Filled = s, true
		}
	}
	return parts
}

func TestCheckSaysOneSentencePerRow(t *testing.T) {
	book := journey.Work{ID: "v", Kind: journey.Mainline, LastPage: 256, FirstTextPage: 1}
	late := book
	late.FirstTextPage = 13
	cases := []struct {
		name  string
		book  journey.Work
		parts []Typed
		want  map[int]string
	}{
		{"nothing typed", book, sixParts(), nil},
		{"four typed", book, sixParts(1, 13, 65, 119), nil},
		{"all typed", book, sixParts(1, 13, 65, 119, 177, 243), nil},
		{"before the part before it, and past the end", book, sixParts(1, 13, 11, 119, 177, 266), map[int]string{
			2: "Chapter 2 starts on page 11, but Chapter 1 starts on page 13. Change one of them.",
			5: "The Epilogue starts on page 266, but the last page is 256. Type a smaller page.",
		}},
		{"the same page twice", book, sixParts(1, 13, 13), map[int]string{2: "Chapter 1 and Chapter 2 both start on page 13. Change one of them."}},
		{"the same page as the prologue", book, sixParts(1, 1), map[int]string{1: "The Prologue and Chapter 1 both start on page 1. Change one of them."}},
		{"before the prologue, a gap between", late, sixParts(20, -1, 15), map[int]string{
			0: "The Prologue is the first part, so it starts on page 13, where the text starts. Type 13.",
			2: "Chapter 2 starts on page 15, but the Prologue starts on page 20. Change one of them.",
		}},
		{"before the text", late, sixParts(5), map[int]string{0: "The Prologue starts on page 5, but the text starts on page 13. Type 13 or more."}},
		{"page 0", book, sixParts(0), map[int]string{0: "The Prologue starts on page 0, but the text starts on page 1. Type 1 or more."}},
		{"starts too late", book, sixParts(2), map[int]string{0: "The Prologue is the first part, so it starts on page 1, where the text starts. Type 1."}},
		{"no last page", journey.Work{}, sixParts(1, 9000), nil},
		{"two epilogues have numbers, not articles", book, []Typed{{Part: Part{Kind: Epilogue, Start: 3}, Filled: true}, {Part: Part{Kind: Epilogue, Start: 2}, Filled: true}}, map[int]string{
			0: "Epilogue 1 is the first part, so it starts on page 1, where the text starts. Type 1.",
			1: "Epilogue 2 starts on page 2, but Epilogue 1 starts on page 3. Change one of them.",
		}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			rows := Check(c.book, c.parts)
			for i, r := range rows {
				if r.Problem != c.want[i] {
					t.Errorf("row %d says %q, want %q", i, r.Problem, c.want[i])
				}
			}
			if Problematic(rows) != len(c.want) || CanSave(rows) != (len(c.want) == 0) {
				t.Errorf("%d problems, can save %v", Problematic(rows), CanSave(rows))
			}
		})
	}
}

func TestCheckMeasuresTheBars(t *testing.T) {
	book := journey.Work{LastPage: 256, FirstTextPage: 1}
	sizes := func(rows []Row) (out []int) {
		for _, r := range rows {
			out = append(out, r.Size)
		}
		return out
	}
	rows := Check(book, sixParts(1, 13, 65, 119))
	if got := sizes(rows); !slices.Equal(got, []int{12, 52, 54, 0, 0, 0}) {
		t.Errorf("half typed: %v", got)
	}
	if !rows[2].Bar.Equal(decimal.NewFromInt(1)) || rows[1].Bar.String() != "0.963" || !rows[3].Bar.IsZero() {
		t.Errorf("the bars: %v %v %v", rows[2].Bar, rows[1].Bar, rows[3].Bar)
	}
	if got := sizes(Check(book, sixParts(1, 13, 65, 119, 177, 243))); !slices.Equal(got, []int{12, 52, 54, 58, 66, 14}) {
		t.Errorf("all typed: %v", got)
	}
	// A row with a problem has no bar, and neither has the one before it.
	if got := sizes(Check(book, sixParts(1, 13, 11, 119, 177, 266))); !slices.Equal(got, []int{12, 0, 0, 58, 0, 0}) {
		t.Errorf("two problems: %v", got)
	}
	// Without a last page, the last part's length isn't known.
	if got := sizes(Check(journey.Work{}, sixParts(1, 13, 65, 119, 177, 243))); got[5] != 0 {
		t.Errorf("no last page: %v", got)
	}
}

func TestSplitLine(t *testing.T) {
	cases := []struct {
		line, problem string
		want          []string
	}{
		{"1 13 65 119 177 243", "", []string{"1", "13", "65", "119", "177", "243"}},
		{"1,13;65\n119 . 177-243 pages", "", []string{"1", "13", "65", "119", "177", "243"}},
		{" 1 13 ", "", []string{"1", "13", "", "", "", ""}},
		{"", "", []string{"", "", "", "", "", ""}},
		{"0 013", "", []string{"0", "13", "", "", "", ""}},
		{"1 2 3 4 5 6 7", "7 numbers for 6 parts. Take one out or add a part.", nil},
		{"1 2 3 4 5 6 7 8", "8 numbers for 6 parts. Take 2 out or add 2 parts.", nil},
		{"113119", "One number is too long for a page. Put a space between the numbers.", nil},
	}
	for _, c := range cases {
		got, problem := SplitLine(c.line, 6)
		if problem != c.problem || !slices.Equal(got, c.want) {
			t.Errorf("%q gives %v %q", c.line, got, problem)
		}
	}
	if _, problem := SplitLine("1 2", 1); problem != "2 numbers for 1 part. Take one out or add a part." {
		t.Errorf("one part: %q", problem)
	}
}

func TestNextPart(t *testing.T) {
	ch := func(n int) Part { return Part{Kind: Chapter, Number: n} }
	cases := []struct {
		name       string
		parts      []Part
		at, number int
	}{
		{"none yet", nil, 0, 1},
		{"before the epilogue", []Part{{Kind: Prologue}, ch(1), ch(2), {Kind: Epilogue}}, 3, 3},
		{"after the last chapter", []Part{ch(1), ch(2), {Kind: Interlude}}, 2, 3},
		{"no chapter", []Part{{Kind: Prologue}, {Kind: Epilogue}}, 1, 1},
		{"a chapter moved", []Part{ch(3), ch(1)}, 2, 4},
	}
	for _, c := range cases {
		at, next := NextPart(c.parts)
		if at != c.at || next.Number != c.number || next.Kind != Chapter {
			t.Errorf("%s: %d %+v", c.name, at, next)
		}
	}
}

// The editor and the stored map must agree: what the editor lets through,
// Build has no problem with, and the other way round.
func FuzzTheEditorAgreesWithTheMap(f *testing.F) {
	f.Add(256, 1, 1, 13, 65, 119)
	f.Add(256, 13, 13, 11, 300, 13)
	f.Add(0, 0, 5, 5, 0, 1)
	f.Fuzz(func(t *testing.T, last, first, a, b, c, d int) {
		book := journey.Work{LastPage: max(last, 0), FirstTextPage: max(first, 0)}
		var typed []Typed
		var plain []Part
		for i, s := range []int{a, b, c, d} {
			p := Part{Kind: Chapter, Number: i + 1, Start: max(s, 0)}
			typed, plain = append(typed, Typed{Part: p, Filled: s > 0}), append(plain, p)
		}
		rows, m := Check(book, typed), Build(book, plain)
		if CanSave(rows) != (len(m.Problems) == 0) {
			t.Fatalf("the editor lets it through: %v; the map: %+v", CanSave(rows), m.Problems)
		}
		for i, r := range rows {
			if r.Size < 0 || r.Bar.GreaterThan(decimal.NewFromInt(1)) || (r.Size > 0 && r.Size != m.Parts[i].Size()) {
				t.Fatalf("row %d: %+v, the map says %+v", i, r, m.Parts[i])
			}
		}
	})
}
