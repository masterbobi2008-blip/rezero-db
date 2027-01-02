package views

import (
	"encoding/json"
	"errors"
	"slices"
	"strconv"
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
	answers = append(answers, w.Home(), w.SideContent(), w.Rankings())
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

// TestChangingAVolumesCover: every volume whose cover shows can get another one,
// and a later one answers the same whether it has a cover or not (phase 76).
func TestChangingAVolumesCover(t *testing.T) {
	with, _ := withCovers()
	without := Build(MadeUp(), testNow)
	six := with.d.Volumes[slices.IndexFunc(with.d.Volumes, func(v Volume) bool { return v.Number == 6 })].Book
	old := with.d.Books[six].CoverFile
	for _, c := range []struct {
		w               *World
		file, old, says string
		before          bool
	}{
		{with, "another", old, "Cover changed", true},
		{with, "", old, "Cover removed", true},
		{with, old, old, "Cover set", false}, // the same one again
		{without, "another", "", "Cover set", true},
		{without, "", "", "Cover removed", false},
	} {
		p, err := c.w.PlanVolumeCover(6, c.file)
		if err != nil || p.Book != six || p.Old != c.old || p.New != c.file || p.Message != c.says {
			t.Errorf("%q: %+v, %v", c.file, p, err)
		}
		if b := p.Before(); (b != nil) != c.before || b != nil && orEmpty(b.File) != c.old {
			t.Errorf("%q: Undo would send %+v", c.file, b)
		}
	}
	for _, w := range []*World{with, without} {
		if _, err := w.PlanVolumeCover(7, "another"); err != nil {
			t.Errorf("Volume 7, whose cover shows: %v", err)
		}
		var no *Refused
		if _, err := w.PlanVolumeCover(8, "another"); !errors.As(err, &no) || no.Problems[0].Message != "You can set its cover once you get there." {
			t.Errorf("Volume 8: %v", err)
		}
		if _, err := w.PlanVolumeCover(999, ""); !errors.Is(err, ErrNotFound) {
			t.Errorf("no such volume: %v", err)
		}
	}
	d := MadeUp()
	d.Settings.ShowAllCovers = true
	if _, err := Build(d, testNow).PlanVolumeCover(8, "another"); err != nil {
		t.Errorf("with every cover shown: %v", err)
	}
}

// TestSpinesFollowTheCoverRule: position Volume 6. A spine of Volumes 1 to 7
// may be shown and a later one may not, unless "Show all covers" is on; and
// Settings never shows a later one either way, only that one is stored.
func TestSpinesFollowTheCoverRule(t *testing.T) {
	d := MadeUp()
	for i := range d.Volumes {
		if n := d.Volumes[i].Number; n != 2 {
			d.Volumes[i].SpineFile = "file-of-spine-" + strconv.Itoa(n)
		}
	}
	for _, all := range []bool{false, true} {
		d.Settings.ShowAllCovers = all
		w := Build(d, testNow)
		later := 0
		for _, slot := range w.Spines().Volumes {
			n := slot.Number
			file := "file-of-spine-" + strconv.Itoa(n)
			reached := n <= 7
			if !reached {
				later++
			}
			if slot.Stored != (n != 2) || (slot.Image != nil) != (reached && n != 2) {
				t.Errorf("all %v, Volume %d in Settings: stored %v, image %v", all, n, slot.Stored, slot.Image != nil)
			}
			if got, want := w.FileVisible(file), n != 2 && (reached || all); got != want {
				t.Errorf("all %v, Volume %d's spine: visible %v, want %v", all, n, got, want)
			}
		}
		if later == 0 {
			t.Fatal("the check needs a volume not reached")
		}
		shelf := w.Home().Shelf
		onShelf := shelf.Recent
		if shelf.Reading != nil {
			onShelf = append(onShelf, *shelf.Reading)
		}
		if len(onShelf) < 2 {
			t.Fatal("the check needs spines on the shelf")
		}
		for _, s := range onShelf {
			want := "/api/v1/media/files/file-of-spine-" + strconv.Itoa(s.Number) + "/thumb"
			if s.Number == 2 || s.Number == 0 { // none stored; a side story, whose spine is always drawn
				want = ""
			}
			if got := orEmpty(s.Image); got != want {
				t.Errorf("Volume %d on the shelf: %q, want %q", s.Number, got, want)
			}
		}
	}
}

// TestAnEXSpineFollowsItsCover: position Volume 6. The spine of an EX volume may
// be sent exactly when its book's cover may: not for a book waiting after a later
// volume, unless "Show all covers" is on, and never for a book without a story or
// one that is no EX volume.
func TestAnEXSpineFollowsItsCover(t *testing.T) {
	for _, c := range []struct {
		name          string
		status        string
		placement     int
		source        string
		unused        bool
		shown, forAll bool
	}{
		{"being read", "reading", 9, "type-EX volume", false, true, true},
		{"after a finished volume", "upcoming", 6, "type-EX volume", false, true, true},
		{"after a later volume", "upcoming", 9, "type-EX volume", false, false, true},
		{"no EX volume", "reading", 6, "type-Tanpenshuu", false, false, false},
		{"a book without a story", "reading", 6, "type-EX volume", true, false, false},
	} {
		for _, all := range []bool{false, true} {
			d := MadeUp()
			d.Settings.ShowAllCovers = all
			d.EXSpines = map[int]string{4: "ex-four"}
			d.Books["the-book"] = Book{ID: "the-book", Name: "Made-up EX 4", SourceType: c.source, HasCover: true, CoverFile: "its-cover"}
			for i := range d.Stories {
				if s := &d.Stories[i]; s.Work == "story-10" {
					s.Status, s.Placement, s.SourceType = c.status, c.placement, c.source
				}
			}
			if !c.unused {
				work := d.Works["story-10"]
				work.Book = "the-book"
				d.Works["story-10"] = work
			}
			w := Build(d, testNow)
			want := c.shown || all && c.forAll
			if got := w.FileVisible("ex-four"); got != want {
				t.Errorf("%s, all %v: visible %v, want %v", c.name, all, got, want)
			}
			if c.source == "type-EX volume" && !c.unused && w.FileVisible("its-cover") != want {
				t.Errorf("%s, all %v: the spine and the cover don't agree", c.name, all)
			}
			if w.FileVisible("") {
				t.Error("no file is visible")
			}
		}
	}
}

func orEmpty(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

// TestTheFormOffersOnlyBooksItMayName: a book no story of his uses, a main
// volume's too, is not in the form's list, and typing such a name answers
// like any new name.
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
	for book := range offered {
		if !used[book] {
			t.Errorf("a book no story of his uses is offered")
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
