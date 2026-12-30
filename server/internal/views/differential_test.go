package views

import (
	"encoding/json"
	"errors"
	"slices"
	"strconv"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
)

// The differential test (D8's stronger leak testing, phase 10), in memory:
// every answer at the made-up position must be byte for byte the same
// whether or not the things past it exist, and whatever text they hold. A
// count, an order, a position or a length that depends on a hidden row
// shows up as a difference, even with no hidden name in the answer. The
// same test runs on a real database through the HTTP handlers in
// server/app (CI's Database job).

// everyAnswer builds every view of a journey as JSON, by a stable key: Home,
// the list, every story (asked for by the IDs given, so the same stories
// are asked for in every world), every work's pages preview, and a few
// addresses that must be "not found".
func everyAnswer(t *testing.T, d *Data, stories, askAlso []string) map[string]string {
	t.Helper()
	w := Build(d, testNow)
	out := map[string]string{}
	put := func(key string, v any, err error) {
		t.Helper()
		if errors.Is(err, ErrNotFound) {
			out[key] = "not found"
			return
		}
		if err != nil {
			t.Fatalf("%s: %v", key, err)
		}
		b, err := json.Marshal(v)
		if err != nil {
			t.Fatalf("%s: %v", key, err)
		}
		out[key] = string(b)
	}
	put("home", w.Home(), nil)
	put("side content", w.SideContent(), nil)
	put("rankings", w.Rankings(), nil)
	// The Characters page (phase 54), and what each save would refuse.
	characters := w.Characters()
	put("characters", characters, nil)
	put("camps", w.Camps(), nil)
	put("rubric", w.Rubric(), nil)
	put("guide", w.Guide(), nil)
	put("settings", w.Settings(), nil)
	put("spines", w.Spines(), nil)
	put("sheet", w.Sheet(testNow), nil)   // what a push writes (phase 69)
	put("export", w.Export(testNow), nil) // "Download everything" (phase 73)
	// Pull (phase 72): new rows whose Focus names everyone there is, met or not, and
	// rows named like every library story.
	rows := []madeUpRow{arc3}
	for i, e := range fakedata.Generate().People {
		rows = append(rows, madeUpRow{0: "Row " + strconv.Itoa(i), 18: e.Name})
	}
	for _, l := range fakedata.Generate().Library {
		rows = append(rows, madeUpRow{0: l.Title})
	}
	pull := w.Pull(tab(rows...), PullMemory{}, anyFits)
	for i, o := range pull.Offers {
		put("pull "+strconv.Itoa(i), []any{o.PullOffer, o.Values.People, o.Values.Places, o.Values.Camp}, nil)
	}
	put("pull refused", pull.Refused, nil)
	for _, r := range w.d.Rubrics {
		page, err := w.RubricVersion(r.Code)
		put("rubric "+r.Code, page, err)
	}
	locations := w.Locations()
	put("locations", locations, nil)
	for _, e := range locations.Names {
		merge, err := w.NameMerge(locations.Names[0].Id, e.Id)
		var same *Refused
		if errors.As(err, &same) {
			err = nil
		}
		put("name merge of places "+e.Id, merge, err)
	}
	for _, e := range characters.Names {
		merge, err := w.NameMerge(e.Id, characters.Names[0].Id)
		var same *Refused
		if errors.As(err, &same) {
			err = nil
		}
		put("name merge "+e.Id, merge, err)
	}
	for _, id := range askAlso {
		_, err := w.NameMerge(id, characters.Names[0].Id)
		put("name merge "+id, nil, err)
		_, err = w.PlanRenameName(id, "", "A Made-up Name")
		put("rename "+id, nil, err)
		_, err = w.PlanHideName(id, "", false)
		put("show again "+id, nil, err)
	}
	// The volumes (phase 45): the shelf and every page, one past the last too.
	put("volumes", w.Volumes(), nil)
	for n := range 48 {
		v, err := w.Volume(n)
		put("volume "+strconv.Itoa(n), v, err)
	}
	put("journey", w.Journey(), nil)
	put("stats", w.Stats(), nil)
	// The chapter editor (phase 47): every volume's and story's, with its check.
	// What a save would write isn't an answer: it holds the titles it keeps.
	editor := func(key string, e ChaptersOf, err error) {
		if err != nil {
			put(key, nil, err)
			return
		}
		page := e.Editor()
		put(key, page, nil)
		typed := make([]api.ChapterTyped, len(page.Parts))
		for i, p := range page.Parts {
			empty := ""
			typed[i] = api.ChapterTyped{Id: p.Id, Kind: p.Kind, Number: p.Number, Title: &empty, Start: p.Start}
		}
		line := "1 20 30"
		put(key+" line", e.Preview(api.ChapterPreview{Parts: typed, Line: &line}), nil)
		track := false
		_, refused := e.Plan("an old version", typed, &track)
		var differ *ChaptersDiffer
		if errors.As(refused, &differ) {
			put(key+" changed elsewhere", differ, nil)
		}
	}
	for n := range 48 {
		e, err := w.VolumeChaptersOf(n)
		editor("chapters of volume "+strconv.Itoa(n), e, err)
	}
	for _, id := range append(slices.Clone(stories), askAlso...) {
		e, err := w.StoryChaptersOf(id)
		editor("chapters of story "+id, e, err)
	}
	// The Reading Queue (phase 43): the page, a tried pace, the search and what
	// each save would write or refuse.
	put("queue", w.Queue(nil), nil)
	put("queue pace", w.TryPace("20"), nil)
	for _, typed := range []string{"", "the", "Volume 8", "46"} {
		put("queue search "+typed, w.QueueSearch(typed), nil)
	}
	for _, e := range d.Queue {
		places, err := w.QueuePlaces(e.ID)
		put("queue places "+e.ID, places, err)
		said := func(what string, v any, err error) {
			if err != nil && !errors.Is(err, ErrNotFound) {
				v, err = err.Error(), nil
			}
			put("queue "+what+" "+e.ID, v, err)
		}
		pages, err := w.PlanQueuePages(e.ID, "", "9")
		said("pages", pages, err)
		undo, message, err := w.PlanQueueRemove(e.ID)
		said("remove", []any{undo, message}, err)
	}
	// The Daily Log (phase 28): the view and every month's first diary page.
	daily := w.DailyLog()
	put("daily log", daily, nil)
	for _, m := range daily.Calendar.Months {
		page, err := w.DiaryPage(m.Key, "", "")
		put("diary "+m.Key, page, err)
	}
	for _, id := range append(slices.Clone(stories), askAlso...) {
		v, err := w.Story(id)
		put("story "+id, v, err)
	}
	// The story form (phase 36): its lists, each story as the form opens it,
	// its check, and what a save from an empty form would be compared with.
	put("story form choices", w.FormChoices(), nil)
	for _, id := range append(slices.Clone(stories), askAlso...) {
		values, toConfirm, ok := w.StoryForm(id)
		if !ok {
			out["story form "+id] = "not found"
			continue
		}
		put("story form "+id, values, nil)
		put("story form to confirm "+id, toConfirm, nil)
		put("story check "+id, w.FormCheck(id, values), nil)
		put("story conflicts "+id, w.FormConflicts(api.StoryFormValues{}, api.StoryFormValues{Name: "Made-up"}, values), nil)
	}
	// The library (phase 39.2): every word of every title in the whole made-up
	// library, so a hidden story's own words are asked for in every world.
	for _, l := range fakedata.Generate().Library {
		for _, typed := range append(strings.Fields(l.Title), l.Title) {
			put("library "+typed, w.LibrarySuggestions(typed), nil)
		}
		id := "library-" + strconv.Itoa(l.Number)
		number, pages := w.pickedFromLibrary(&id, 24)
		if hidden(l.Title) && (number != 0 || pages) {
			t.Errorf("library story %d is hidden and could be picked", l.Number)
		}
	}
	works := []string{}
	for _, v := range d.Volumes {
		works = append(works, v.Work)
	}
	for _, id := range append(append(works, stories...), askAlso...) {
		from, to := 1, 40
		p, err := w.PagesPreview(api.PagesPreviewRequest{Work: id, PagesFrom: &from, PagesTo: &to})
		put("pages preview "+id, p, err)
	}
	return out
}

// hidden says whether a value is one the made-up data hides.
func hidden(s string) bool { return strings.Contains(s, fakedata.Canary) }

// removeHidden takes away what the reveal rules hide, as
// fakedata.RemoveHidden does in a database: hidden people, places and camps
// with their aliases, links and any story's camp; hidden chapter titles;
// arc and period names past the position.
func removeHidden(d *Data) {
	gone := map[string]bool{}
	kept := d.Entities[:0]
	for _, e := range d.Entities {
		if hidden(e.Name) {
			gone[e.ID] = true
			continue
		}
		e.Aliases = slices.DeleteFunc(e.Aliases, hidden)
		kept = append(kept, e)
	}
	d.Entities = kept
	for work, links := range d.Links {
		d.Links[work] = slices.DeleteFunc(links, func(l Link) bool { return gone[l.Entity] })
	}
	for i, s := range d.Stories {
		if gone[s.Camp] {
			d.Stories[i].Camp = ""
		}
	}
	for work, m := range d.Maps {
		for i, p := range m.Parts {
			if hidden(p.Title) {
				m.Parts[i].Title = ""
			}
		}
		d.Maps[work] = m
	}
	d.Parked = slices.DeleteFunc(d.Parked, func(m ParkedMap) bool { return hidden(m.Name) })
	for _, m := range d.Parked {
		for i, p := range m.Parts {
			if hidden(p.Title) {
				m.Parts[i].Title = ""
			}
		}
	}
	for i, a := range d.Arcs {
		if hidden(a.Name) {
			d.Arcs[i].Name = ""
		}
	}
	for id, p := range d.Periods {
		if hidden(p.Name) {
			p.Name = ""
			d.Periods[id] = p
		}
	}
	for i, v := range d.Volumes {
		if hidden(v.Notes) {
			d.Volumes[i].Notes = ""
		}
	}
	for id, b := range d.Books {
		if hidden(b.Edition) {
			b.Edition = ""
			d.Books[id] = b
		}
	}
	d.Library = slices.DeleteFunc(d.Library, func(l LibraryStory) bool { return hidden(l.Title) })
	for i := range d.Library {
		l := &d.Library[i]
		l.Chapters = slices.DeleteFunc(l.Chapters, func(c LibraryChapter) bool { return hidden(c.Title) })
		l.PDFs = slices.DeleteFunc(l.PDFs, func(p LibraryPDF) bool { return hidden(p.DriveID) })
		l.Texts = slices.DeleteFunc(l.Texts, func(x LibraryText) bool { return hidden(x.Text) })
	}
}

// rewriteHidden gives every hidden value another text: longer, sorting
// before every shown name, still with its canary.
func rewriteHidden(d *Data) {
	re := func(s string) string {
		if !hidden(s) {
			return s
		}
		return "AAA " + strings.Repeat("x", len(s)) + " " + s + " rewritten at length"
	}
	for i, e := range d.Entities {
		d.Entities[i].Name = re(e.Name)
		for j, a := range e.Aliases {
			d.Entities[i].Aliases[j] = re(a)
		}
	}
	for _, m := range d.Maps {
		for i, p := range m.Parts {
			m.Parts[i].Title = re(p.Title)
		}
	}
	for i, m := range d.Parked {
		d.Parked[i].Name = re(m.Name)
		for j, p := range m.Parts {
			m.Parts[j].Title = re(p.Title)
		}
	}
	for i, a := range d.Arcs {
		d.Arcs[i].Name = re(a.Name)
	}
	for id, p := range d.Periods {
		p.Name = re(p.Name)
		d.Periods[id] = p
	}
	for _, l := range d.Library {
		for i, p := range l.PDFs {
			if hidden(p.DriveID) {
				l.PDFs[i].Pages += 77
			}
			l.PDFs[i].DriveID = re(p.DriveID)
		}
		for i, c := range l.Chapters {
			l.Chapters[i].Title = re(c.Title)
		}
		for i, x := range l.Texts {
			l.Texts[i].Text = re(x.Text)
		}
	}
	for i, l := range d.Library {
		d.Library[i].Title = re(l.Title)
	}
}

// TestTheSameAnswersWithoutWhatIsHidden is the differential test on the
// in-memory journey.
func TestTheSameAnswersWithoutWhatIsHidden(t *testing.T) {
	full := MadeUp()
	var stories, hiddenIDs []string
	for _, row := range Build(full, testNow).SideContent().Stories {
		stories = append(stories, row.Id)
	}
	for _, e := range full.Entities {
		if hidden(e.Name) {
			hiddenIDs = append(hiddenIDs, e.ID) // asked for as a story and a work: "not found" either way
		}
	}
	if len(stories) != 16 || len(hiddenIDs) != 10 {
		t.Fatalf("%d stories and %d hidden names in the made-up journey; want 16 and 10", len(stories), len(hiddenIDs))
	}
	with := everyAnswer(t, full, stories, hiddenIDs)

	without := MadeUp()
	removeHidden(without)
	for _, e := range without.Entities {
		if hidden(e.Name) || slices.ContainsFunc(e.Aliases, hidden) {
			t.Fatal("removeHidden left a hidden name")
		}
	}

	rewritten := MadeUp()
	rewriteHidden(rewritten)

	for name, other := range map[string]*Data{"without the hidden rows": without, "with every hidden value rewritten": rewritten} {
		got := everyAnswer(t, other, stories, hiddenIDs)
		if len(got) != len(with) {
			t.Fatalf("%s: %d answers, want %d", name, len(got), len(with))
		}
		differ := 0
		for key, a := range with {
			if got[key] != a {
				differ++
				t.Errorf("%s: %q differs (a hidden row changes what's shown)", name, key)
			}
		}
		t.Logf("%s: %d of %d answers byte for byte the same", name, len(with)-differ, len(with))
	}
}
