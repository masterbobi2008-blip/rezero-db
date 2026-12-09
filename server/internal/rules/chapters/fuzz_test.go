package chapters

import (
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/shopspring/decimal"
)

// tolerance allows for each share being cut at 28 digits: a day split
// three ways adds up to 0.999…9, not 1.
var tolerance = decimal.New(1, -24)

// A complete map always covers the book's text pages with no gap or
// overlap, and the parts' day shares always add up to the book's reading
// days (03): the day split by pages loses and invents nothing.
func FuzzParts(f *testing.F) {
	f.Add(uint8(4), uint8(200), []byte{10, 25, 22, 8}, []byte{1, 16, 2, 25, 4, 16})
	f.Add(uint8(0), uint8(1), []byte{}, []byte{})
	f.Add(uint8(12), uint8(90), []byte{1, 1, 1, 1, 1}, []byte{0, 255, 0, 3, 7, 1})
	f.Fuzz(func(t *testing.T, textByte, extra uint8, sizes, logBytes []byte) {
		first := int(textByte%20) + 1
		var parts []Part
		pos := first
		for i, s := range sizes {
			if i >= 30 {
				break
			}
			parts = append(parts, Part{Kind: Chapter, Number: i + 1, Start: pos})
			pos += int(s%40) + 1
		}
		last := pos - 1 + int(extra%5) // the last part may run a few pages longer
		if len(parts) == 0 {
			return
		}
		book := journey.Work{ID: "b", Kind: journey.SideContent, LastPage: last, FirstTextPage: first}
		m := Build(book, parts)
		if m.State != Complete {
			t.Fatalf("parts in order from the first text page: %s %+v", m.State, m.Problems)
		}
		covered := 0
		for i, p := range m.Parts {
			if i > 0 && p.Start != m.Parts[i-1].End+1 {
				t.Fatalf("part %d starts on %d, after %d", i, p.Start, m.Parts[i-1].End)
			}
			covered += p.Size()
		}
		if covered != last-first+1 {
			t.Fatalf("parts cover %d pages, the text has %d", covered, last-first+1)
		}

		// A log of sessions inside the book: each pair of bytes is a day and
		// a span; some sessions are re-reads, which never count.
		var log []journey.Session
		readDays := map[int]bool{}
		for i := 0; i+1 < len(logBytes); i += 2 {
			day := int(logBytes[i]%30) + 1
			from := first + int(logBytes[i+1])%(last-first+1)
			to := min(from+int(logBytes[i])%25, last)
			kind := journey.SideContent
			if logBytes[i+1]%7 == 0 {
				kind = journey.ReRead
			} else {
				readDays[day] = true
			}
			log = append(log, journey.Session{Date: on(day), Work: "b", Kind: kind, From: from, To: to})
		}
		total := decimal.Zero
		for i, r := range m.Read(start, log) {
			total = total.Add(r.DayShare)
			if r.PagesDone < 0 || r.PagesDone > m.Parts[i].Size() {
				t.Fatalf("part %d: %d pages done of %d", i, r.PagesDone, m.Parts[i].Size())
			}
		}
		if diff := total.Sub(decimal.NewFromInt(int64(len(readDays)))).Abs(); diff.GreaterThan(tolerance) {
			t.Fatalf("shares add up to %s over %d reading days", total, len(readDays))
		}
	})
}
