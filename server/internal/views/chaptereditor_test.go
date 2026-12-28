package views

import (
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
)

// The chapter editor on the made-up journey (phase 47): Volume 5 is read and
// has no start pages, Volume 7 is reached but not started, story 8 is read and
// has a prepared book, story 14 isn't reached and its titles are hidden.

func volumeEditor(t *testing.T, w *World, n int) (ChaptersOf, api.ChapterEditor) {
	t.Helper()
	e, err := w.VolumeChaptersOf(n)
	if err != nil {
		t.Fatalf("Volume %d: %v", n, err)
	}
	return e, e.Editor()
}

func storyEditor(t *testing.T, w *World, id string) (ChaptersOf, api.ChapterEditor) {
	t.Helper()
	e, err := w.StoryChaptersOf(id)
	if err != nil {
		t.Fatalf("%s: %v", id, err)
	}
	return e, e.Editor()
}

// asSent is the page's parts as it sends them back untouched.
func asSent(parts []api.ChapterEditorPart) []api.ChapterTyped {
	out := make([]api.ChapterTyped, len(parts))
	for i, p := range parts {
		out[i] = api.ChapterTyped(p)
	}
	return out
}

func text1(s string) *string { return &s }

func TestTheEditorOfAReadVolume(t *testing.T) {
	w := Build(MadeUp(), testNow)
	e, page := volumeEditor(t, w, 5)
	if page.Title != "Chapters of Volume 5" || page.Back != "Volume 5" || page.BookLink != "Change these on Volume 5" ||
		page.FirstTextPage != whole(fakedata.FirstTextPage(5)) || page.LastPage != "284" || page.Story != nil {
		t.Errorf("the page %+v", page)
	}
	if page.Check.Count != "0 of 5 start pages filled in" || page.Check.Short != "0 of 5" || !page.Check.CanSave || page.Check.ToFix != nil {
		t.Errorf("the check %+v", page.Check)
	}
	// A finished volume's chapters are all read, so every title shows.
	if len(page.Parts) != 5 || deref(page.Parts[0].Title) != "Lamps at the Gate" || page.Parts[1].Kind != "chapter" || deref(page.Parts[1].Number) != "1" || page.Parts[1].Start != "" {
		t.Fatalf("the parts %+v", page.Parts)
	}
	if n := page.Check.Next; n.At != 5 || deref(n.Part.Number) != "5" {
		t.Errorf("the next part %+v", n)
	}
	// Typed: lengths, bars and what leaving loses.
	parts := asSent(page.Parts)
	first := pageText(fakedata.FirstTextPage(5))
	parts[0].Start, parts[1].Start, parts[2].Start = first, "20", "60"
	c := e.Check(parts)
	if c.Count != "3 of 5 start pages filled in" || deref(c.Rows[1].Pages) != "40 pages" || c.Rows[1].Bar.String() != "1" || c.Rows[2].Pages != nil ||
		c.Leaving != "You typed 3 start pages. They will be lost." || !c.CanSave {
		t.Errorf("half typed %+v", c)
	}
	parts[2].Start, parts[4].Start = "11", "300"
	c = e.Check(parts)
	if c.CanSave || deref(c.ToFix) != "Fix 2 problems to save" ||
		deref(c.Rows[2].Problem) != "Chapter 2 starts on page 11, but Chapter 1 starts on page 20. Change one of them." ||
		deref(c.Rows[4].Problem) != "Chapter 4 starts on page 300, but the last page is 284. Type a smaller page." {
		t.Errorf("two problems %+v", c)
	}
	var refused *Refused
	if _, err := e.Plan(page.Version, parts, nil); !errors.As(err, &refused) || len(refused.Problems) != 2 || refused.Problems[0].Field != "parts[2].start" {
		t.Errorf("the save of two problems: %v", err)
	}
	// One line.
	line := first + ", 20 60\n100"
	got := e.Preview(api.ChapterPreview{Parts: asSent(page.Parts), Line: &line})
	if got.LineProblem != nil || !slices.Equal(*got.Starts, []string{first, "20", "60", "100", ""}) || got.Check.Count != "4 of 5 start pages filled in" {
		t.Errorf("the line %+v", got)
	}
	line = "1 2 3 4 5 6"
	got = e.Preview(api.ChapterPreview{Parts: asSent(page.Parts), Line: &line})
	if got.Starts != nil || deref(got.LineProblem) != "6 numbers for 5 parts. Take one out or add a part." || got.Check.Count != page.Check.Count {
		t.Errorf("too many %+v", got)
	}
}

func TestOnlyAStartedVolumeHasAnEditor(t *testing.T) {
	w := Build(MadeUp(), testNow)
	for _, n := range []int{0, 7, 8, 9, 46, 999} {
		if _, err := w.VolumeChaptersOf(n); !errors.Is(err, ErrNotFound) {
			t.Errorf("Volume %d has an editor: %v", n, err)
		}
	}
	if v := volumeOf(t, w, 7); v.Chapters != nil {
		t.Error("Volume 7's page offers an editor before its first session")
	}
	if v := volumeOf(t, w, 5); !v.Chapters.CanEdit || v.Chapters.EditPages {
		t.Error("Volume 5 can be filled in, and has no page to edit yet")
	}
	d := MadeUp()
	d.Maps[workID(d, 5)].Parts[0].Start = 1
	if v := volumeOf(t, Build(d, testNow), 5); !v.Chapters.EditPages {
		t.Error("a saved start page doesn't bring Edit pages")
	}
	for _, id := range []string{"", "nope", "entity-1"} {
		if _, err := w.StoryChaptersOf(id); !errors.Is(err, ErrNotFound) {
			t.Errorf("%q has an editor", id)
		}
	}
}

func workID(d *Data, volume int) string {
	for _, v := range d.Volumes {
		if v.Number == volume {
			return v.Work
		}
	}
	return ""
}

// A volume being read shows a chapter's title only once that chapter is
// started (Bobi's answer 1), and a save keeps the ones it didn't send.
func TestAVolumeBeingReadKeepsItsTitles(t *testing.T) {
	d := MadeUp()
	seven := workID(d, 7)
	last := d.Sessions[len(d.Sessions)-1]
	d.Sessions = append(d.Sessions, Session{ID: "s-7", Date: last.Date.AddDays(1), Work: seven, From: 1, To: 70})
	w := Build(d, testNow)
	e, page := volumeEditor(t, w, 7)
	shown := []string{}
	for _, p := range page.Parts {
		shown = append(shown, deref(p.Title))
	}
	if !slices.Equal(shown, []string{"The Long Road", "Ashes and Ink", "", "", ""}) {
		t.Errorf("the titles %q", shown)
	}
	parts := asSent(page.Parts)
	parts[2].Title = text1("")             // left empty: what it hides stays
	parts[1].Title = text1("")             // cleared: it was shown
	parts[3].Title = text1(" A New Name ") // typed over what he can't see
	parts[4].Start = "250"
	plan, err := e.Plan(page.Version, parts, nil)
	if err != nil {
		t.Fatal(err)
	}
	kept := []string{}
	for _, p := range plan.Parts {
		kept = append(kept, p.New.Title)
	}
	if !slices.Equal(kept, []string{"The Long Road", "", "A Door in the Hill", "A New Name", "Morning Again"}) {
		t.Errorf("the save keeps %q", kept)
	}
	if !plan.Writes() || plan.Aside() != 0 || plan.Parts[4].New.Start != 250 || len(plan.Removed) != 0 {
		t.Errorf("the plan %+v", plan)
	}
}

func TestAHiddenTitleLeavesNoWord(t *testing.T) {
	w := Build(MadeUp(), testNow)
	e, page := storyEditor(t, w, "story-14")
	if page.Title != "Chapters of The Kite Tournament" || page.Back != "Story" || page.Story == nil || !page.Story.Track {
		t.Errorf("the page %+v", page)
	}
	for _, p := range page.Parts {
		if p.Title != nil || p.Id == nil {
			t.Errorf("a hidden title: %+v", p)
		}
	}
	parts := asSent(page.Parts)
	parts[1].Title = text1("")
	parts[0], parts[1] = parts[1], parts[0]
	parts[0].Start, parts[1].Start, parts[2].Start = "", "", ""
	track := true
	plan, err := e.Plan(page.Version, parts[:2], &track)
	if err != nil {
		t.Fatal(err)
	}
	stored := w.d.Maps["story-14"].Parts
	if plan.Parts[0].New.Title != stored[1].Title || plan.Parts[1].New.Title != stored[0].Title || !slices.Equal(plan.Removed, []string{stored[2].ID}) || plan.Aside() == 0 {
		t.Errorf("the plan %+v", plan)
	}
	var differ *ChaptersDiffer
	if _, err := e.Plan("another version", parts, &track); !errors.As(err, &differ) {
		t.Fatalf("a late save: %v", err)
	}
	if b, _ := json.Marshal(differ); strings.Contains(string(b), fakedata.Canary) || differ.Version != page.Version {
		t.Errorf("the differences %s", b)
	}
}

func TestAStoryTakesItsPreparedBook(t *testing.T) {
	w := Build(MadeUp(), testNow)
	e, page := storyEditor(t, w, "story-8")
	if page.Story == nil || page.Story.Track || len(page.Story.Books) != 2 {
		t.Fatalf("the story's part %+v", page.Story)
	}
	mine, other := page.Story.Books[0], page.Story.Books[1]
	if mine.Name != "The Ferryman's Wager" || !mine.Matches || !mine.Used || mine.Words != "Prologue and 3 chapters" || mine.Said != "Parts from The Ferryman's Wager" {
		t.Errorf("his own book %+v", mine)
	}
	if other.Name != "Sample Short Story Collection 1" || !other.Matches || other.Used || other.Parts[0].Id != nil {
		t.Errorf("the book it stands in %+v", other)
	}
	b, _ := json.Marshal(page)
	for _, hidden := range append(fakedata.PreparedTitles(), fakedata.Canary) {
		if strings.Contains(string(b), hidden) {
			t.Errorf("a prepared book shows %q: %s", hidden, b)
		}
	}
	// Its parts are already in the list, without a word about their titles.
	if len(page.Parts) != 4 || page.Parts[0].Id == nil || page.Parts[0].Title != nil {
		t.Errorf("the parts %+v", page.Parts)
	}
	track := true
	parts := asSent(page.Parts)
	parts[0].Start = "1"
	plan, err := e.Plan(page.Version, parts, &track)
	if err != nil {
		t.Fatal(err)
	}
	if plan.Map != "" || !plan.Writes() || plan.Parts[1].ID != "" || plan.Parts[1].New.Title != fakedata.PreparedTitles()[1] {
		t.Errorf("the plan %+v", plan)
	}
	// A story in the other book gets that one first.
	at := slices.IndexFunc(w.d.Stories, func(s Story) bool {
		return w.d.Books[w.d.Works[s.Work].Book].Name == other.Name && len(w.d.Maps[s.Work].Parts) == 0
	})
	_, theirs := storyEditor(t, w, w.d.Stories[at].Work)
	if len(theirs.Story.Books) != 2 || !theirs.Story.Books[0].Matches || theirs.Story.Books[0].Name != other.Name {
		t.Errorf("a story in the other book: %+v", theirs.Story.Books)
	}
	// A book can hold stories he doesn't know, so its titles stay out of this one.
	if len(theirs.Parts) != 5 || theirs.Parts[0].Id != nil || theirs.Story.Books[0].Parts[0].Id != nil {
		t.Errorf("the other book's parts %+v", theirs.Parts)
	}
	// Nothing to save when nothing is there and nothing is turned on.
	off := false
	if plan, err := e.Plan(page.Version, nil, &off); err != nil || plan.Writes() {
		t.Errorf("an empty save writes: %+v %v", plan, err)
	}
}

func TestChangedElsewhere(t *testing.T) {
	d := MadeUp()
	five := workID(d, 5)
	w := Build(d, testNow)
	_, page := volumeEditor(t, w, 5)
	parts := asSent(page.Parts)
	parts[1].Start = "20"
	parts = append(parts[:4], api.ChapterTyped{Kind: "epilogue", Start: "200"}) // Chapter 4 out, an epilogue in

	later := MadeUp()
	m := later.Maps[five]
	m.Parts[1].Start, m.Parts[1].Version = 21, 2
	e, now := volumeEditor(t, Build(later, testNow), 5)
	if now.Version == page.Version {
		t.Fatal("the version didn't change")
	}
	_, err := e.Plan(page.Version, parts, nil)
	var differ *ChaptersDiffer
	if !errors.As(err, &differ) || differ.Version != now.Version {
		t.Fatalf("a late save: %v", err)
	}
	want := []api.ChapterDifference{
		{Part: "Chapter 1", Yours: "Page 20", Other: "Page 21"},
		{Part: "Chapter 4", Yours: "Not in the list", Other: "Empty"},
		{Part: "Epilogue", Yours: "Page 200", Other: "Not in the list"},
	}
	if !slices.Equal(differ.Rows, want) {
		t.Errorf("the rows %+v", differ.Rows)
	}
	// Kept: the same parts from the version now.
	if _, err := e.Plan(now.Version, parts, nil); err != nil {
		t.Errorf("keeping his: %v", err)
	}
	// The same change made on both devices is no conflict.
	if _, err := e.Plan(page.Version, asSent(now.Parts), nil); err != nil {
		t.Errorf("the same change twice: %v", err)
	}
	// A part twice in the list.
	twice := asSent(now.Parts)
	twice[1].Id = twice[0].Id
	var refused *Refused
	if _, err := e.Plan(now.Version, twice, nil); !errors.As(err, &refused) {
		t.Errorf("a part twice: %v", err)
	}
}

// A story whose chapters are the library's has no editor (Bobi's answer 3).
func TestALibraryStoryHasNoEditor(t *testing.T) {
	w := Build(MadeUp(), testNow)
	found := false
	for _, s := range w.d.Stories {
		if !w.d.Maps[s.Work].FromLibrary {
			continue
		}
		found = true
		if _, err := w.StoryChaptersOf(s.Work); !errors.Is(err, ErrNotFound) {
			t.Errorf("%s has an editor", s.Work)
		}
		v, err := w.Story(s.Work)
		if err != nil || v.Page.Chapters == nil || v.Page.Chapters.CanEdit || v.Page.Chapters.EditPages {
			t.Errorf("%s offers an editor: %v", s.Work, err)
		}
	}
	if !found {
		t.Skip("no story has the library's chapters in the made-up data")
	}
}
