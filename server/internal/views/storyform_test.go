package views

import (
	"encoding/json"
	"slices"
	"strconv"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// The story form's rules (phase 36), on the made-up journey.

func TestSimilarNames(t *testing.T) {
	const name = "The Lamplighter's Errand"
	for _, tc := range []struct {
		typed string
		want  bool
	}{
		{"The Lamplighters Errand", true}, // the apostrophe
		{"Lamplighter's Errand", true},    // "The"
		{"The Lamp Errand", false},
		{"The Lamplighter's Errands", true}, // one letter more
		{"The Lamplighter's Errant", true},  // one letter changed
		{"The Lamplighter's Errand", false}, // the same: that blocks instead
		{"THE LAMPLIGHTER'S ERRAND", false},
		{"The Lamplighter's Holiday", false},
		{"", false},
	} {
		if got := SimilarNames(tc.typed, name); got != tc.want {
			t.Errorf("SimilarNames(%q) = %v, want %v", tc.typed, got, tc.want)
		}
	}
	if SimilarNames("Ash", "Asp") {
		t.Error("very short names are not alike for one letter")
	}
}

// formStory is a made-up story as the form opens it, one that has a link the
// form doesn't see.
func formStory(t *testing.T, w *World) (string, api.StoryFormValues) {
	t.Helper()
	for _, s := range w.d.Stories {
		if slices.ContainsFunc(w.d.Links[s.Work], func(l Link) bool { return l.Kind == "character" && !w.Listed(l.Entity) }) {
			v, _, ok := w.StoryForm(s.Work)
			if !ok {
				t.Fatal("no form")
			}
			return s.Work, v
		}
	}
	t.Fatal("no made-up story has a hidden person")
	return "", api.StoryFormValues{}
}

func TestTheFormShowsNothingHidden(t *testing.T) {
	w := Build(MadeUp(), testNow)
	all := []any{w.FormChoices()}
	for _, s := range w.d.Stories {
		v, _, ok := w.StoryForm(s.Work)
		if !ok {
			t.Fatal("no form")
		}
		all = append(all, v, w.FormCheck(s.Work, v))
	}
	b, err := json.Marshal(all)
	if err != nil {
		t.Fatal(err)
	}
	if hasCanary(string(b)) {
		t.Error("the story form shows a hidden value")
	}
}

func TestATypedNameThatIsHiddenIsReused(t *testing.T) {
	w := Build(MadeUp(), testNow)
	var hiddenPerson Entity
	for _, e := range w.d.Entities {
		if e.Kind == "character" && !w.Listed(e.ID) {
			hiddenPerson = e
			break
		}
	}
	got := w.resolve("character", "  "+hiddenPerson.Name+" ")
	if got.ID != hiddenPerson.ID || !got.Meet || got.Name != hiddenPerson.Name {
		t.Errorf("a hidden name: %+v", got)
	}
	if got := w.resolve("character", "Nobody Made Up"); got.ID != "" || got.Meet {
		t.Errorf("a new name: %+v", got)
	}
	// A hidden person's other names never match.
	for _, e := range w.d.Entities {
		if e.Kind != "character" || w.Listed(e.ID) {
			continue
		}
		for _, a := range e.Aliases {
			if got := w.resolve("character", a); got.ID == e.ID {
				t.Error("a hidden person was found by another name")
			}
		}
	}
}

func TestFormCheck(t *testing.T) {
	w := Build(MadeUp(), testNow)
	id, v := formStory(t, w)
	fields := func(c api.StoryFormCheck) []string {
		out := []string{}
		for _, p := range c.Problems {
			out = append(out, string(p.Field))
		}
		return out
	}
	if got := fields(w.FormCheck(id, v)); len(got) != 0 {
		t.Errorf("a stored story has problems: %v", got)
	}
	empty := api.StoryFormValues{Status: "upcoming"}
	if got := fields(w.FormCheck("", empty)); !slices.Equal(got, []string{"name", "arc"}) {
		t.Errorf("an empty form: %v", got)
	}
	bad := v
	bad.Pages, bad.Source, bad.Book = "ten", nil, &api.StoryFormRef{Name: "A Book Nobody Printed"}
	if got := fields(w.FormCheck(id, bad)); !slices.Equal(got, []string{"pages", "source"}) {
		t.Errorf("bad pages and a new book with no source: %v", got)
	}
	// The same name as another story blocks; the story's own doesn't.
	other := ""
	for _, s := range w.d.Stories {
		if s.Work != id {
			other = w.d.Works[s.Work].Title
			break
		}
	}
	bad = v
	bad.Name = other
	c := w.FormCheck(id, bad)
	if c.SameName == nil || !slices.Equal(fields(c), []string{"name"}) {
		t.Errorf("a taken name: %v", fields(c))
	}
}

func TestPagesUnderWhatIsLogged(t *testing.T) {
	w := Build(MadeUp(), testNow)
	for _, s := range w.d.Stories {
		logged := 0
		for _, x := range w.d.Sessions {
			if x.Work == s.Work {
				logged = max(logged, x.To)
			}
		}
		if logged < 2 {
			continue
		}
		v, _, _ := w.StoryForm(s.Work)
		v.Pages = strconv.Itoa(logged - 1)
		c := w.FormCheck(s.Work, v)
		if c.PagesWarning == nil || len(c.Problems) != 0 {
			t.Errorf("fewer pages than logged: warning %v, %d problems", c.PagesWarning, len(c.Problems))
		}
		return
	}
	t.Fatal("no made-up story has logged pages")
}

func TestFormConflicts(t *testing.T) {
	w := Build(MadeUp(), testNow)
	_, start := formStory(t, w)
	mine := start
	mine.Pages = "77"
	if rows := w.FormConflicts(start, mine, start); rows != nil {
		t.Errorf("nothing changed elsewhere: %v", rows)
	}
	theirs := start
	theirs.Pages = "77"
	if rows := w.FormConflicts(start, mine, theirs); rows != nil {
		t.Errorf("both made the same change: %v", rows)
	}
	theirs = start
	theirs.Status = "dropped"
	if start.Status == "dropped" {
		theirs.Status = "reading"
	}
	rows := w.FormConflicts(start, mine, theirs)
	got := []string{}
	for _, r := range rows {
		got = append(got, string(r.Field)+" "+strconv.FormatBool(r.Changed))
	}
	if !slices.Equal(got, []string{"status false", "pages true"}) {
		t.Errorf("the rows: %v", got)
	}
}
