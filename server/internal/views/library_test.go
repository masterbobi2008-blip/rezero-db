package views

import (
	"encoding/json"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
)

// The story library (phase 39.2). The made-up one is fakedata's: at Volume 6
// Arcs 1 to 3 show and later ones don't.

func suggested(w *World, typed string) []string {
	out := []string{}
	for _, s := range w.LibrarySuggestions(typed).Suggestions {
		out = append(out, s.Title)
	}
	return out
}

func TestSuggestionsShowOnlyWhatMayShow(t *testing.T) {
	w := Build(MadeUp(), testNow)
	for _, c := range []struct {
		typed string
		want  []string
	}{
		{"lamp", []string{"The Lamplighter's Cat", "Lamps on the Weir"}}, // two hidden titles have the word too
		{"the lamplighter’s", []string{"The Lamplighter's Cat"}},
		{"CAT lamp", []string{"The Lamplighter's Cat"}},
		{"weir lamps", []string{"Lamps on the Weir"}},
		{"winter", []string{"The Winter Ledger"}},
		{"flood", nil},      // only a hidden title has it
		{"snow upon", nil},  // his story already, by link
		{"silver thi", nil}, // his story already, by name
		{"amp", nil},        // inside a word
		{"l", nil}, {"", nil}, {" - ", nil}, {"zzz", nil},
	} {
		if got := suggested(w, c.typed); !slices.Equal(got, append([]string{}, c.want...)) {
			t.Errorf("%q suggests %v, want %v", c.typed, got, c.want)
		}
	}
}

func TestSuggestionsStopAtFive(t *testing.T) {
	d := MadeUp()
	for i := range 9 {
		d.Library = append(d.Library, LibraryStory{Number: 9100 + i, ID: "x", Title: "Bells " + string(rune('A'+i)), Arc: 1})
	}
	if got := suggested(Build(d, testNow), "bells"); len(got) != 5 || got[0] != "Bells A" {
		t.Errorf("suggested %v", got)
	}
}

func TestASuggestionSaysItsPagesAndTranslation(t *testing.T) {
	w := Build(MadeUp(), testNow)
	first := func(typed string) api.LibrarySuggestion { return w.LibrarySuggestions(typed).Suggestions[0] }
	if s := first("cat"); s.Line != "Arc 2 · 24 pages" || s.Pages != "24" || s.About || s.Arc != "2" || s.Translation != nil {
		t.Errorf("a counted story: %+v", s)
	}
	if s := first("lamps on"); s.Line != "Arc 3 · about 31 pages" || !s.About || deref(s.Translation) != "Machine translation" {
		t.Errorf("an estimate: %+v", s)
	}
	if s := first("old mill"); deref(s.Translation) != "Edited machine translation" {
		t.Errorf("an edited machine translation: %+v", s)
	}
	// One that unlocks in steps has the reached step's pages only.
	if s := first("ledger"); s.Pages != "40" || s.Line != "Arc 2 · 40 pages" {
		t.Errorf("a story in steps: %+v", s)
	}
}

// pages.Library of a story by its index in the made-up journey.
func libraryPart(t *testing.T, w *World, id string) (api.StoryPage, *api.PageLibrary) {
	t.Helper()
	v, err := w.Story(id)
	if err != nil {
		t.Fatal(err)
	}
	return v.Page, v.Page.Library
}

func TestAStoryInTheAppGetsWhatIsUnlocked(t *testing.T) {
	w := Build(MadeUp(), testNow)
	page, l := libraryPart(t, w, "story-7")
	if l == nil || deref(l.Open) != "https://drive.google.com/file/d/made-up-drive-file-9007/view" || l.Translation != nil {
		t.Fatalf("the library part: %+v", l)
	}
	if len(l.Notes) != 1 || deref(l.Notes[0].Name) != "Chapter 1" || deref(l.Notes[0].Title) != "Thin Ice" || len(l.Notes[0].Notes) != 1 {
		t.Errorf("notes: %+v", l.Notes)
	}
	// Two chapters with the PDF's pages; the third isn't hinted at.
	parts := page.Chapters.Parts
	if len(parts) != 2 || deref(parts[0].Title) != "Thin Ice" || deref(parts[0].Pages) != "1–23" || deref(parts[1].Pages) != "24–51" ||
		page.Chapters.State != api.PageChaptersStateComplete {
		t.Errorf("chapters: %+v", page.Chapters)
	}
	// A short one: Open and the mark, no chapters.
	page, l = libraryPart(t, w, "story-12")
	if l == nil || l.Open == nil || deref(l.Translation) != "Machine translation" || page.Chapters != nil || len(l.Notes) != 0 {
		t.Errorf("a short story: %+v, chapters %v", l, page.Chapters)
	}
	// Any other story of his has nothing from it.
	if _, l = libraryPart(t, w, "story-3"); l != nil {
		t.Errorf("a story that isn't in the library: %+v", l)
	}
}

func TestAMapThatExistsIsNeverChanged(t *testing.T) {
	for _, track := range []bool{true, false} {
		d := MadeUp()
		d.Maps["story-7"] = Map{Track: track, Parts: []Part{{Kind: "chapter", Number: 1, Title: "His own", Start: 1}}}
		page, _ := libraryPart(t, Build(d, testNow), "story-7")
		if track && (len(page.Chapters.Parts) != 1 || deref(page.Chapters.Parts[0].Title) != "His own") {
			t.Errorf("his map was replaced: %+v", page.Chapters)
		}
		if !track && page.Chapters != nil {
			t.Error("a map with Track chapters off shows")
		}
	}
}

func TestStartPagesNeedThePDFsPageCount(t *testing.T) {
	d := MadeUp()
	work := d.Works["story-7"]
	work.Pages++ // his old count is one page off
	d.Works["story-7"] = work
	page, _ := libraryPart(t, Build(d, testNow), "story-7")
	if len(page.Chapters.Parts) != 2 {
		t.Fatalf("chapters: %+v", page.Chapters)
	}
	for _, p := range page.Chapters.Parts {
		if p.Pages != nil || p.NeedsStart || p.Problem != nil {
			t.Errorf("a chapter without its pages: %+v", p)
		}
	}
}

func TestLibraryChapterTitlesFollowTheAppsRule(t *testing.T) {
	// Story 13 is upcoming, after a volume not finished: its chapters show by
	// number only, whatever unlocked them, and so do its notes' headings.
	d := MadeUp()
	secret := fakedata.Canary + "99 a title"
	d.Library = append(d.Library, LibraryStory{
		Number: 9099, ID: "library-9099", Title: "x", AppTitle: d.Works["story-13"].Title, Arc: 1,
		Chapters: []LibraryChapter{{"Chapter 1: " + secret, 1}, {secret, 1}},
		Texts:    []LibraryText{{Chapter: 2, Text: "A made-up note."}},
	})
	w := Build(d, testNow)
	page, l := libraryPart(t, w, "story-13")
	b, _ := json.Marshal(page)
	if hidden(string(b)) {
		t.Fatal("a chapter title he may not see yet is on the page")
	}
	if len(page.Chapters.Parts) != 2 || page.Chapters.Parts[1].Name != "Chapter 2" || len(l.Notes) != 1 || deref(l.Notes[0].Name) != "Chapter 2" {
		t.Errorf("chapters %+v, notes %+v", page.Chapters, l.Notes)
	}
	found := false
	for _, g := range w.GuardNames(nil, nil).Hidden {
		found = found || strings.Contains(g.Text, secret)
	}
	if !found {
		t.Error("the title isn't in the guard's hidden names")
	}
}

func TestAShortStoryInTheAppOpensWhateverItsArc(t *testing.T) {
	d := MadeUp()
	add := func(story string, chapters []LibraryChapter) {
		d.Library = append(d.Library, LibraryStory{
			Number: 9090 + len(d.Library), Title: "x", AppTitle: d.Works[story].Title, Arc: 7, Chapters: chapters,
			PDFs:  []LibraryPDF{{Arc: 7, Chapters: len(chapters), Pages: 10, DriveID: "made-up-drive-file-late"}},
			Texts: []LibraryText{{Chapter: 1, Text: "A made-up note."}},
		})
	}
	add("story-13", nil)                               // upcoming, not come to yet
	add("story-3", nil)                                // read
	add("story-4", []LibraryChapter{{"Chapter 1", 7}}) // read, but its chapters are locked
	w := Build(d, testNow)
	if _, l := libraryPart(t, w, "story-13"); l == nil || l.Open == nil || len(l.Notes) != 0 {
		t.Errorf("an upcoming story of a later arc: %+v (want Open and no notes)", l)
	}
	if _, l := libraryPart(t, w, "story-3"); l == nil || l.Open == nil || len(l.Notes) != 1 {
		t.Errorf("a story he read: %+v", l)
	}
	if page, l := libraryPart(t, w, "story-4"); l != nil || page.Chapters != nil {
		t.Errorf("a story whose chapters are locked: %+v", l)
	}
}

func TestANoteThatNamesSomeoneUnmetIsLeftOut(t *testing.T) {
	d := MadeUp()
	d.Entities = append(d.Entities, Entity{ID: "late", Kind: "character", Name: "Ysolde Marr", Aliases: []string{"The Grey Hand"}, FirstVolume: 30, Visibility: "auto"})
	for i := range d.Library {
		if d.Library[i].Number == 9007 {
			d.Library[i].Texts = []LibraryText{
				{Chapter: 1, Text: "As YSOLDE  Marr says later."}, {Chapter: 1, Text: "The grey hand's work."},
				{Chapter: 2, Credit: true, Text: "Translated by a made-up translator"}, {Chapter: 1, Text: "Plain."},
			}
		}
	}
	_, l := libraryPart(t, Build(d, testNow), "story-7")
	if len(l.Notes) != 2 || !slices.Equal(l.Notes[0].Notes, []string{"Plain."}) || len(l.Notes[1].Credits) != 1 {
		t.Errorf("notes: %+v", l.Notes)
	}
}

func TestPickingAStoryKeepsItsNumberAndPages(t *testing.T) {
	w := Build(MadeUp(), testNow)
	pick := func(id string, pages string) FormPlan {
		arc := "2"
		return w.FormPlan("", api.StoryFormValues{Name: "The Winter Ledger", Arc: &arc, Status: "upcoming", Pages: pages, Library: &id}, nil)
	}
	if p := pick("library-9004", "40"); p.Library != 9004 || !p.LibraryPages {
		t.Errorf("picked with its pages: %d %v", p.Library, p.LibraryPages)
	}
	if p := pick("library-9004", "41"); p.Library != 9004 || p.LibraryPages {
		t.Errorf("picked with his own number: %d %v", p.Library, p.LibraryPages)
	}
	// A hidden one, one he has, and one that doesn't exist: all as good as none.
	for _, id := range []string{"library-9005", "library-9006", "library-9007", "library-1", ""} {
		if p := pick(id, "40"); p.Library != 0 || p.LibraryPages {
			t.Errorf("%q was picked: %d", id, p.Library)
		}
	}
	// A new name keeps the link a story had by its old one.
	if p := w.FormPlan("story-7", api.StoryFormValues{Name: "Renamed"}, map[api.StoryFormField]bool{"name": true}); p.Library != 9007 {
		t.Errorf("a renamed story lost its link: %d", p.Library)
	}
}

func TestAPickedStorysPagesGrowWhenItsNextChaptersUnlock(t *testing.T) {
	at := func(position int, own bool) (*World, api.StoryPage) {
		d := MadeUp()
		d.Works["picked"] = Work{ID: "picked", Kind: "side_story", Title: "My own name for it", Pages: 40, FirstTextPage: 1}
		d.Stories = append(d.Stories, Story{Work: "picked", Status: "upcoming", BannerArc: 2, Confirmed: true, Library: 9004, LibraryPages: !own})
		for n := 7; n <= position; n++ { // read on
			pages := max(d.Volumes[n-1].Pages, 200)
			d.Volumes[n-1].Pages = pages
			d.Sessions = append(d.Sessions, Session{ID: "more", Date: d.Sessions[len(d.Sessions)-1].Date, Work: d.Volumes[n-1].Work, From: 1, To: pages})
		}
		w := Build(d, testNow)
		page, _ := libraryPart(t, w, "picked")
		return w, page
	}
	facts := func(p api.StoryPage) string {
		for _, f := range p.Facts {
			if f.Label == "Pages" {
				return f.Value
			}
		}
		return ""
	}
	w, page := at(6, false)
	if facts(page) != "40" || len(page.Chapters.Parts) != 2 || !strings.HasSuffix(*page.Library.Open, "9004/view") {
		t.Errorf("at Volume 6: %s pages, %d chapters", facts(page), len(page.Chapters.Parts))
	}
	if got := suggested(w, "winter"); len(got) != 0 {
		t.Errorf("a picked story is still suggested: %v", got)
	}
	w, page = at(15, false)
	if w.position != 15 {
		t.Fatalf("position %d", w.position)
	}
	if facts(page) != "66" || len(page.Chapters.Parts) != 3 || deref(page.Chapters.Parts[2].Pages) != "41–66" {
		t.Errorf("after Arc 4: %s pages, %+v", facts(page), page.Chapters.Parts)
	}
	_, page = at(15, true)
	if facts(page) != "40" || len(page.Chapters.Parts) != 3 || page.Chapters.Parts[0].Pages != nil {
		t.Errorf("his own number: %s pages, %+v", facts(page), page.Chapters.Parts)
	}
}

// TestTheLibraryCountsNowhere: every answer but the linked stories' own is
// the same without the library, stats and golden facts included, and the
// loaded data isn't changed.
func TestTheLibraryCountsNowhere(t *testing.T) {
	d := MadeUp()
	with := Build(d, testNow)
	if !reflect.DeepEqual(d, MadeUp()) {
		t.Fatal("Build changed the data it was given")
	}
	bare := MadeUp()
	bare.Library = nil
	without := Build(bare, testNow)
	for name, pair := range map[string][2]any{
		"home":         {with.Home(), without.Home()},
		"side content": {with.SideContent(), without.SideContent()},
		"rankings":     {with.Rankings(), without.Rankings()},
		"choices":      {with.FormChoices(), without.FormChoices()},
		"facts":        {with.AppFacts(), without.AppFacts()},
	} {
		if !reflect.DeepEqual(pair[0], pair[1]) {
			t.Errorf("%s differs with the library", name)
		}
	}
	for _, s := range d.Stories {
		a, err := with.Story(s.Work)
		if err != nil {
			t.Fatal(err)
		}
		b, err := without.Story(s.Work)
		if err != nil {
			t.Fatal(err)
		}
		if s.Work == "story-7" || s.Work == "story-12" { // the two linked ones: only the additions differ
			a.Page.Library = nil
			if s.Work == "story-7" {
				a.Page.Chapters, a.Page.Reading, b.Page.Reading = nil, api.PageReading{}, api.PageReading{}
				a.Chapters = nil
				for i := range a.Reading.Sessions {
					a.Reading.Sessions[i].Chapters = nil
				}
			}
		}
		if !reflect.DeepEqual(a, b) {
			t.Errorf("%s differs with the library", s.Work)
		}
	}
	if got := without.LibrarySuggestions("lamp").Suggestions; got == nil || len(got) != 0 {
		t.Errorf("suggestions without a library: %v", got)
	}
}

func TestTheLibrarysHiddenWordsAreGuarded(t *testing.T) {
	w := Build(MadeUp(), testNow)
	sets := w.GuardNames(nil, nil)
	count := map[string]int{}
	for _, g := range append(slices.Clone(sets.Hidden), sets.Texts...) {
		if strings.HasPrefix(g.Class, "library") {
			count[g.Class]++
			if !hidden(g.Text) {
				t.Errorf("a %s that may show is on the hidden list", g.Class)
			}
		}
	}
	want := map[string]int{"library": 2, "library chapter": 3, "library note": 2, "library credit": 1, "library file": 5}
	if !reflect.DeepEqual(count, want) {
		t.Errorf("hidden: %v, want %v", count, want)
	}
	for _, g := range sets.Shown {
		if hidden(g.Text) {
			t.Errorf("a hidden %s is on the shown list", g.Class)
		}
	}
	answers, err := w.EveryView()
	if err != nil {
		t.Fatal(err)
	}
	n := 0
	for _, a := range answers {
		if a.Route == "POST /previews/library" {
			n++
		}
		if hidden(string(a.JSON)) {
			t.Errorf("a hidden value in %s", a.Route)
		}
	}
	if n < 4 {
		t.Errorf("%d different library answers searched", n)
	}
}

func TestChapterTitlesAreReadForWhatTheyAre(t *testing.T) {
	var list []LibraryChapter
	for _, title := range []string{"Prologue", "Chapter 1: A Door", "chapter 2 – The Hill", "Chapter 3", "A Song", "Interlude: Rain", "Chapter 7. Home", "Chapter 7.5: Between", "Chapterhouse", "Epilogue - After"} {
		list = append(list, LibraryChapter{Title: title})
	}
	want := []Part{
		{Kind: "prologue"}, {Kind: "chapter", Number: 1, Title: "A Door"}, {Kind: "chapter", Number: 2, Title: "The Hill"},
		{Kind: "chapter", Number: 3}, {Kind: "chapter", Number: 4, Title: "A Song"}, {Kind: "interlude", Title: "Rain"},
		{Kind: "chapter", Number: 7, Title: "Home"}, {Kind: "chapter", Number: 8, Title: "Chapter 7.5: Between"},
		{Kind: "chapter", Number: 9, Title: "Chapterhouse"}, {Kind: "epilogue", Title: "After"},
	}
	if got := libraryParts(list); !reflect.DeepEqual(got, want) {
		t.Errorf("parts:\n%+v\nwant\n%+v", got, want)
	}
}

func TestOnlyADriveIDMakesALink(t *testing.T) {
	for _, id := range []string{"", "short", "a/../../evil-address", "https://example.com/x", "has a space in it", fakedata.Canary + "12345678"} {
		if openLink(LibraryPDF{DriveID: id}) != nil {
			t.Errorf("%q made a link", id)
		}
	}
}
