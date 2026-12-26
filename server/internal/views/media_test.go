package views

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// withCovers gives every book and every story of the made-up journey a cover
// file of its own, so each has an ID that must or mustn't be sent.
func withCovers() (*World, []string) {
	d := MadeUp()
	var files []string
	for id, b := range d.Books {
		b.HasCover, b.CoverFile = true, "file-of-book-"+strings.ToLower(id)
		d.Books[id] = b
		files = append(files, b.CoverFile)
	}
	for i := range d.Stories {
		s := &d.Stories[i]
		s.HasOwnCover, s.CoverFile = true, "file-of-story-"+strings.ToLower(s.Work)
		files = append(files, s.CoverFile)
	}
	return Build(d, testNow), files
}

// TestAHiddenCoverIsNeverSentOrServed: a cover file the rule hides is in no
// answer, and the media service is told it isn't there (03, "Covers"; D8).
func TestAHiddenCoverIsNeverSentOrServed(t *testing.T) {
	w, files := withCovers()
	var answers []any
	answers = append(answers, w.Home(), w.SideContent())
	for _, s := range w.d.Stories {
		v, err := w.Story(s.Work)
		if err != nil {
			continue // a story that isn't listed
		}
		if v.Page.Cover.Kind != "coming" && (v.Page.Cover.Image != nil || v.Page.Cover.Shared != nil) {
			t.Errorf("story %s: a cover that isn't shown still says something about itself", s.Work)
		}
		answers = append(answers, v)
	}
	// Log reading's opening answer, on each story and volume it can open on.
	withCover := 0
	ids := []string{""}
	for _, s := range w.d.Stories {
		ids = append(ids, s.Work)
	}
	for _, id := range ids {
		v, err := w.LogView(id, "")
		if err != nil {
			continue
		}
		if c := v.Preview.Item.Cover; c != nil && c.Image != nil {
			withCover++
		}
		answers = append(answers, v)
	}
	if withCover == 0 {
		t.Error("Log reading draws no cover at all")
	}
	b, err := json.Marshal(answers)
	if err != nil {
		t.Fatal(err)
	}
	sent, hidden := 0, 0
	for _, f := range files {
		in := strings.Contains(string(b), "/"+f+"/") || strings.Contains(string(b), "/"+f+`"`)
		switch visible := w.FileVisible(f); {
		case in && !visible:
			t.Errorf("an answer sends %s, which may not be shown", f)
		case in:
			sent++
		case !visible:
			hidden++
		}
	}
	if sent == 0 || hidden == 0 {
		t.Fatalf("the check needs both kinds: %d sent, %d hidden", sent, hidden)
	}
}

// TestAnUnreachedVolumesCover: position Volume 6, so Volume 7's cover (the
// next one) shows and every later one doesn't (03, "Covers").
func TestAnUnreachedVolumesCover(t *testing.T) {
	w, _ := withCovers()
	for _, v := range w.d.Volumes {
		got := w.FileVisible(w.d.Books[v.Book].CoverFile)
		if want := v.Number <= 7; got != want && w.d.Books[v.Book].CameWith == 0 {
			t.Errorf("Volume %d's cover: visible %v, want %v", v.Number, got, want)
		}
	}
	if w.FileVisible("") || w.FileVisible("nothing-uses-this") {
		t.Error("a file nothing uses must not be there")
	}
}

// TestTheFormOffersOnlyBooksItMayName: a book no story of his uses, and a
// volume past the next one, are not in the form's list, and typing such a
// name answers like any new name while the save still reuses the book.
func TestTheFormOffersOnlyBooksItMayName(t *testing.T) {
	d := MadeUp()
	d.Books["unused"] = Book{ID: "unused", Name: "CANARY#901 A Made-up Unused Book"}
	w := Build(d, testNow)
	used := map[string]bool{}
	for _, s := range d.Stories {
		used[d.Works[s.Work].Book] = true
	}
	offered := map[string]bool{}
	for _, c := range w.FormChoices().Books {
		offered[c.Id] = true
	}
	for book := range used {
		if book != "" && !offered[book] {
			t.Errorf("the book of a story of his is not offered")
		}
	}
	for _, v := range d.Volumes {
		if v.Number > 7 && offered[v.Book] && !used[v.Book] {
			t.Errorf("Volume %d's book is offered", v.Number)
		}
	}
	if offered["unused"] {
		t.Fatal("a book nothing uses is offered")
	}
	ask := func(name string) string {
		values := api.StoryFormValues{Name: "A Made-up Title", Book: &api.StoryFormRef{Name: name}}
		b, err := json.Marshal(w.FormCheck("", values))
		if err != nil {
			t.Fatal(err)
		}
		return string(b)
	}
	if ask(d.Books["unused"].Name) != ask("A Name Nothing Has") {
		t.Error("a hidden book's name answers differently from a new one")
	}
}
