package library

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/reference"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// Made-up library folders. Every title, note and link in them carries the
// canary marker: nothing printed may ever hold one.
func cn(s string) string { return reference.Canary + "7 " + s }

type obj = map[string]any

// files is a made-up library folder before it is written. A test changes it.
type files struct {
	list, index obj
	links       string // empty: no drive-links.csv
}

func text(chapter int, words string) obj { return obj{"chapter": chapter, "text": words} }

func step(arc any, chapters int, file string, pages int) obj {
	return obj{"arc": arc, "chapters": chapters, "file": "arc-01/" + file, "sha256": strings.Repeat("a", 64), "pages": pages}
}

func madeUp() *files {
	story := func(n int, title string, arc any, app any, chapters []string, unlock []any) obj {
		kind := "short"
		if len(chapters) > 0 {
			kind = "chapters"
		}
		return obj{"story": n, "title": title, "arc": arc, "app_title": app, "kind": kind, "chapters": chapters, "unlock_arcs": unlock, "pieces": []int{n}, "rows": []string{"r"}}
	}
	entry := func(n int, translation string, starts []int, steps []obj, notes, credits []obj) obj {
		return obj{"story": n, "translation": translation, "estimate": false, "chapter_starts": starts, "steps": steps, "notes": notes, "credits": credits, "pages": 1}
	}
	return &files{
		list: obj{"made_by": "planning-chat", "format": 4, "rows": []obj{}, "stories": []obj{
			story(1, cn("Alder (Machine Translation)"), 1, "Snow on the Weir", nil, []any{1}),
			story(2, cn("The Long Walk [Fan translated]"), 2, nil, []string{cn("Morning"), cn("Noon"), cn("Night")}, []any{2, 2, 4}),
			story(3, cn("Nowhere"), nil, nil, nil, []any{}),
			story(4, cn("Far Off"), 7, nil, nil, []any{7}),
		}},
		index: obj{"made_by": "rezero-library", "format": 1, "stories": []obj{
			entry(1, "machine", []int{1}, []obj{step(1, 1, "story-0001.pdf", 51)}, []obj{text(1, cn("a note")), text(1, cn("another"))}, []obj{text(1, cn("by nobody"))}),
			entry(2, "edited machine", []int{1, 12, 30}, []obj{step(2, 2, "story-0002-1.pdf", 29), step(4, 3, "story-0002-2.pdf", 44)}, []obj{text(3, cn("late"))}, []obj{}),
			entry(3, "human", []int{1}, []obj{step(nil, 1, "story-0003.pdf", 9)}, []obj{}, []obj{}),
			entry(4, "human", []int{1}, []obj{step(7, 1, "story-0004.pdf", 12)}, []obj{}, []obj{}),
		}},
		links: "\ufefffile,id\r\nstory-0001.pdf,made-up-file-0001\r\nstory-0002-1.pdf,made-up-file-0002\r\nMy own.pdf,x\r\n",
	}
}

func (f *files) story(n int) obj { return f.list["stories"].([]obj)[n-1] }
func (f *files) entry(n int) obj { return f.index["stories"].([]obj)[n-1] }

// write writes the folder; the index is made from this very list unless
// another is set.
func (f *files) write(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	list, err := json.Marshal(f.list)
	if err != nil {
		t.Fatal(err)
	}
	if _, set := f.index["list_sha256"]; !set {
		sum := sha256.Sum256(list)
		f.index["list_sha256"] = hex.EncodeToString(sum[:])
		defer delete(f.index, "list_sha256")
	}
	index, err := json.Marshal(f.index)
	if err != nil {
		t.Fatal(err)
	}
	put := func(name string, b []byte) {
		if err := os.MkdirAll(filepath.Dir(filepath.Join(dir, name)), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(dir, name), b, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	put("list.json", list)
	put("pdf-info/index.json", index)
	if f.links != "" {
		put("drive-links.csv", []byte(f.links))
	}
	return dir
}

func (f *files) read(t *testing.T) Source {
	t.Helper()
	src, err := Read(f.write(t))
	if err != nil {
		t.Fatal(err)
	}
	return src
}

func TestTheFilesAreReadIntoStories(t *testing.T) {
	src := madeUp().read(t)
	if len(src.Stories) != 4 {
		t.Fatalf("%d stories", len(src.Stories))
	}
	one := src.Stories[0]
	if one.Title != cn("Alder") || one.Arc != 1 || one.Translation != "machine" || one.AppTitle != "Snow on the Weir" || one.Chapters != nil {
		t.Errorf("a short story: %+v", one)
	}
	if want := (PDF{Arc: 1, Pages: 51, File: "story-0001.pdf", SHA256: strings.Repeat("a", 64)}); !reflect.DeepEqual(one.PDFs, []PDF{want}) {
		t.Errorf("its PDF: %+v", one.PDFs)
	}
	if len(one.Texts) != 3 || one.Texts[1].Position != 2 || one.Texts[2].Kind != "credit" || one.Texts[2].Position != 1 {
		t.Errorf("its notes: %+v", one.Texts)
	}
	two := src.Stories[1]
	if two.Title != cn("The Long Walk") || two.Translation != "edited" || len(two.PDFs) != 2 ||
		!reflect.DeepEqual(two.PDFs[0].Starts, []int{1, 12}) || !reflect.DeepEqual(two.PDFs[1].Starts, []int{1, 12, 30}) || two.PDFs[1].Arc != 4 {
		t.Errorf("a story in steps: %+v", two)
	}
	if src.Stories[2].Arc != 0 {
		t.Error("a story with no arc got one")
	}
	if src.Links.Missing || src.Links.Rows != 2 || src.Links.IDs["story-0002-1.pdf"] != "made-up-file-0002" {
		t.Errorf("the links: %+v", src.Links)
	}
}

func TestLinksAreOptionalAndADoubtfulOneIsLeftOut(t *testing.T) {
	f := madeUp()
	f.links = ""
	if src := f.read(t); !src.Links.Missing || len(src.Links.IDs) != 0 {
		t.Errorf("without the file: %+v", src.Links)
	}
	f.links = "file,id\nstory-0001.pdf,made-up-file-0001\nstory-0001.pdf,made-up-file-0009\nstory-0004.pdf,made-up-file-0004\nstory-0004.pdf,made-up-file-0004\n"
	src := f.read(t)
	if _, kept := src.Links.IDs["story-0001.pdf"]; kept || src.Links.Twice != 1 || src.Links.IDs["story-0004.pdf"] == "" {
		t.Errorf("a name listed twice: %+v", src.Links)
	}
}

// TestEveryProblemIsACodeNeverAValue: each bad file stops the run with its
// code and the story's number, and nothing from the file in the error.
func TestEveryProblemIsACodeNeverAValue(t *testing.T) {
	for _, c := range []struct {
		want   string
		change func(f *files)
	}{
		{"list.not_as_expected file=list", func(f *files) { f.list["stories"] = cn("no list") }},
		{"list.another_format file=list", func(f *files) { f.list["format"] = 5 }},
		{"list.bad_number file=list row=1", func(f *files) { f.story(2)["story"] = 1 }},
		{"list.bad_arc file=list row=2", func(f *files) { f.story(2)["arc"] = 0 }},
		{"list.no_title file=list row=2", func(f *files) { f.story(2)["title"] = " " }},
		{"list.no_title file=list row=1", func(f *files) { f.story(1)["app_title"] = "" }},
		{"list.bad_chapters file=list row=2", func(f *files) { f.story(2)["unlock_arcs"] = []any{2} }},
		{"list.bad_chapters file=list row=2", func(f *files) { f.story(2)["kind"] = "short" }},
		{"index.not_as_expected file=index", func(f *files) { f.index["made_by"] = cn("someone") }},
		{"index.another_format file=index", func(f *files) { f.index["format"] = 2 }},
		{"index.another_list file=index", func(f *files) { f.index["list_sha256"] = cn("another") }},
		{"index.story_missing file=index row=4", func(f *files) { f.entry(4)["story"] = 40 }},
		{"index.bad_translation file=index row=1", func(f *files) { f.entry(1)["translation"] = cn("odd") }},
		{"index.steps_differ file=index row=2", func(f *files) { f.entry(2)["steps"] = f.entry(2)["steps"].([]obj)[:1] }},
		{"index.steps_differ file=index row=2", func(f *files) { f.entry(2)["steps"].([]obj)[0]["chapters"] = 1 }},
		{"index.bad_pages file=index row=1", func(f *files) { f.entry(1)["steps"].([]obj)[0]["pages"] = 0 }},
		{"index.bad_text file=index row=2", func(f *files) { f.entry(2)["notes"] = []obj{text(9, cn("x"))} }},
		{"links.not_as_expected file=links", func(f *files) { f.links = cn("title") + ",id\n" }},
		{"links.bad_id file=links row=2", func(f *files) { f.links = "file,id\nstory-0001.pdf," + cn("x") + "\n" }},
	} {
		f := madeUp()
		c.change(f)
		_, err := Read(f.write(t))
		var e *reference.Error
		if !errors.As(err, &e) || e.Error() != c.want {
			t.Errorf("got %v, want %s", err, c.want)
		}
	}
	for want, name := range map[string]string{"list.missing file=list": "list.json", "index.missing file=index": "pdf-info/index.json"} {
		dir := madeUp().write(t)
		if err := os.Remove(filepath.Join(dir, name)); err != nil {
			t.Fatal(err)
		}
		if _, err := Read(dir); err == nil || err.Error() != want {
			t.Errorf("got %v, want %s", err, want)
		}
	}
}

// after is a database that holds a plan's rows, in memory.
func after(have Have, p Plan) Have {
	out := Have{Stories: map[int]store.ListLibraryStoriesRow{}, Chapters: map[int][]store.CoreLibraryChapter{}, PDFs: map[int]map[int]store.ListLibraryPDFsRow{}, Texts: map[textKey]string{}}
	for k, v := range have.Stories {
		out.Stories[k] = v
	}
	for k, v := range have.Chapters {
		out.Chapters[k] = append([]store.CoreLibraryChapter{}, v...)
	}
	for k, v := range have.PDFs {
		out.PDFs[k] = map[int]store.ListLibraryPDFsRow{}
		for a, r := range v {
			out.PDFs[k][a] = r
		}
	}
	for k, v := range have.Texts {
		out.Texts[k] = v
	}
	for _, s := range p.Stories {
		out.Stories[s.Number] = store.ListLibraryStoriesRow{Number: int32(s.Number), Title: s.Title, Arc: arcOrNil(s.Arc), Translation: s.Translation, AppTitle: textOrNil(s.AppTitle)}
	}
	for _, c := range p.Chapters {
		out.Chapters[c.Story] = append(out.Chapters[c.Story], store.CoreLibraryChapter{Story: int32(c.Story), Position: int32(c.Position), Title: c.Title, UnlockArc: arcOrNil(c.Arc)})
	}
	for _, x := range p.PDFs {
		if out.PDFs[x.Story] == nil {
			out.PDFs[x.Story] = map[int]store.ListLibraryPDFsRow{}
		}
		var starts []int32
		for _, n := range x.Starts {
			starts = append(starts, int32(n))
		}
		out.PDFs[x.Story][x.Arc] = store.ListLibraryPDFsRow{Story: int32(x.Story), StepArc: arcOrNil(x.Arc), Chapters: int32(x.Chapters), Pages: int32(x.Pages), Estimate: x.Estimate, Starts: starts, Sha256: textOrNil(x.SHA256), DriveID: textOrNil(x.DriveID)}
	}
	for _, x := range p.Texts {
		out.Texts[textKey{x.Story, x.Chapter, x.Position, x.Kind}] = x.Text.Text
	}
	return out
}

func TestTheFirstImportAddsEverythingAndTheSecondNothing(t *testing.T) {
	src := madeUp().read(t)
	p := Compute(Have{}, src)
	if len(p.Stories) != 4 || len(p.Chapters) != 3 || len(p.PDFs) != 5 || len(p.Texts) != 4 {
		t.Fatalf("added %d, %d, %d, %d", len(p.Stories), len(p.Chapters), len(p.PDFs), len(p.Texts))
	}
	if c := p.Counts; c.InApp != 1 || c.Linked != 2 || c.Notes != 3 || c.Credits != 1 {
		t.Errorf("counts: %+v", c)
	}
	if again := Compute(after(Have{}, p), src); again.Added() != 0 || again.Counts.Known != 4 {
		t.Errorf("a second import adds %d", again.Added())
	}
}

func TestANewerListAddsWhatIsNewAndLeavesTheRest(t *testing.T) {
	f := madeUp()
	have := after(Have{}, Compute(Have{}, f.read(t)))

	// A chapter more in the last arc, a new story, a new title, a counted page
	// more, a reworded note, links for some, and none for what had one.
	f.story(2)["chapters"] = append(f.story(2)["chapters"].([]string), cn("Dawn"))
	f.story(2)["unlock_arcs"] = []any{2, 2, 4, 4}
	f.entry(2)["chapter_starts"] = []int{1, 12, 30, 45}
	f.entry(2)["steps"].([]obj)[1] = step(4, 4, "story-0002-2.pdf", 60)
	f.story(1)["title"] = cn("Alder again")
	f.entry(4)["steps"].([]obj)[0]["pages"] = 13
	f.entry(1)["notes"] = []obj{text(1, cn("reworded")), text(1, cn("another")), text(1, cn("a third"))}
	f.list["stories"] = append(f.list["stories"].([]obj), obj{"story": 5, "title": cn("New"), "arc": 3, "app_title": nil, "kind": "short", "chapters": []string{}, "unlock_arcs": []any{3}})
	f.index["stories"] = append(f.index["stories"].([]obj), obj{"story": 5, "translation": "human", "steps": []obj{step(3, 1, "story-0005.pdf", 8)}})
	f.links = "file,id\nstory-0004.pdf,made-up-file-0004\n"
	src := f.read(t)
	p := Compute(have, src)

	if len(p.Stories) != 1 || len(p.Chapters) != 1 || p.Chapters[0].Position != 4 || len(p.Texts) != 1 {
		t.Errorf("added %d stories, %+v, %d texts", len(p.Stories), p.Chapters, len(p.Texts))
	}
	// The grown step, story 4's (pages and a link) and the new one's. Story 1's
	// and 2's links stay, though this file list leaves them out.
	if len(p.PDFs) != 3 || p.Counts.Pages != 2 || p.Counts.Linked != 3 {
		t.Errorf("PDF rows: %+v, counts %+v", p.PDFs, p.Counts)
	}
	if p.Counts.Renamed != 1 || p.Counts.Reworded != 1 || p.Counts.Moved != 0 {
		t.Errorf("differences: %+v", p.Counts)
	}
	now := after(have, p)
	if now.Stories[1].Title != cn("Alder") {
		t.Error("a title that was there changed")
	}
	if again := Compute(now, src); again.Added() != 0 {
		t.Errorf("a second run adds %d", again.Added())
	}
}

func TestAStoryWhoseArcOrChaptersMovedIsLeftAlone(t *testing.T) {
	for name, change := range map[string]func(f *files){
		"another arc":      func(f *files) { f.story(4)["arc"], f.entry(4)["steps"] = 3, []obj{step(3, 1, "story-0004.pdf", 99)} },
		"a chapter put in": func(f *files) { f.story(2)["chapters"] = []string{cn("Morning"), cn("Put in"), cn("Night")} },
		"another unlock arc": func(f *files) {
			f.story(2)["unlock_arcs"] = []any{2, 4, 4}
			f.entry(2)["steps"].([]obj)[0]["chapters"] = 1
		},
		"a chapter gone": func(f *files) {
			f.story(2)["chapters"], f.story(2)["unlock_arcs"] = []string{cn("Morning")}, []any{2}
			f.entry(2)["steps"] = []obj{step(2, 1, "story-0002-1.pdf", 11)}
			f.entry(2)["notes"] = []obj{}
		},
	} {
		f := madeUp()
		have := after(Have{}, Compute(Have{}, f.read(t)))
		change(f)
		if p := Compute(have, f.read(t)); p.Added() != 0 || p.Counts.Moved != 1 || p.Counts.Linked != 2 {
			t.Errorf("%s: added %d, counts %+v", name, p.Added(), p.Counts)
		}
	}
}

func TestTheReportHoldsCountsOnly(t *testing.T) {
	src := madeUp().read(t)
	for _, check := range []bool{true, false} {
		r := Result{Check: check, Plan: Compute(Have{}, src), Links: src.Links}
		all := strings.Join(r.Lines(), "\n")
		if strings.Contains(all, reference.Canary) || strings.Contains(all, "made-up") || strings.Contains(all, "Weir") {
			t.Error("the report quotes the files")
		}
		if !strings.Contains(all, "4 stories, 3 chapters, 5 PDFs (0 estimates), 3 notes, 1 credits") {
			t.Errorf("the counts: %s", all)
		}
	}
}

func TestALabelIsCutAsTheToolCutsIt(t *testing.T) {
	for in, want := range map[string]string{
		"A Walk (Machine Translation)":    "A Walk",
		"A Walk [Fan Translated] (MTL)":   "A Walk",
		"A Walk (Part 1)":                 "A Walk (Part 1)",
		"(MTL)":                           "(MTL)",
		"A Walk (translated by a person)": "A Walk",
	} {
		if got := withoutLabel(in); got != want {
			t.Errorf("%q became %q, want %q", in, got, want)
		}
	}
}

// TestTheToolsOwnFolderIsRead reads a folder the library tool made (`library
// fake OUTDIR --library`, then `library pdf`), named by LIBRARY_FOLDER: run by
// hand when either side of the format changes. Never the real folder.
func TestTheToolsOwnFolderIsRead(t *testing.T) {
	dir := os.Getenv("LIBRARY_FOLDER")
	if dir == "" {
		t.Skip("no made-up folder (LIBRARY_FOLDER)")
	}
	src, err := Read(dir)
	if err != nil {
		t.Fatal(err)
	}
	p := Compute(Have{}, src)
	if len(src.Stories) != 8 || p.Counts.InApp != 2 || len(p.PDFs) != 10 {
		t.Errorf("%s", fmt.Sprintf("%d stories, %d in the app, %d PDFs", len(src.Stories), p.Counts.InApp, len(p.PDFs)))
	}
}
