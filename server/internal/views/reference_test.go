package views

import (
	"strings"
	"testing"
	"time"
)

// The views show a story's title and its book's name whatever the position,
// and write "Chapter", "Prologue"… themselves, so the loader counts them as
// shown: a research name that is the same text is no secret (phase 23).
func TestGuardNamesShowTheStoriesTitlesBooksAndOwnWords(t *testing.T) {
	d := MadeUp()
	w := Build(d, time.Date(2026, 12, 17, 12, 0, 0, 0, time.UTC))
	sets := w.GuardNames(nil, nil)
	shown := map[string]bool{}
	for _, g := range sets.Shown {
		shown[strings.ToLower(g.Text)] = true
	}
	if len(d.Stories) == 0 {
		t.Fatal("the made-up data has no stories")
	}
	for _, st := range d.Stories {
		wk := d.Works[st.Work]
		if !shown[strings.ToLower(wk.Title)] {
			t.Errorf("story %s's title is not in the shown names", st.Work)
		}
		if b := d.Books[wk.Book].Name; b != "" && !shown[strings.ToLower(b)] {
			t.Errorf("story %s's book is not in the shown names", st.Work)
		}
	}
	for _, word := range []string{"chapter", "prologue", "interlude", "epilogue"} {
		if !shown[word] {
			t.Errorf("%q is not in the shown names", word)
		}
	}
}
