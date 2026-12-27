// Package library is the story library's importer (phase 39.2, D18 L1): it
// adds what phases 38.2 and 38.3 made on the laptop (the list of side
// stories, their counted pages, chapters, notes and credits) and the Google
// Drive links to the database's own library tables.
//
// It sees every title of the series, and Bobi runs it in his own window, so
// it follows the reference loader's rules and uses its tools: every line goes
// through reference.Printer, an error is a *reference.Error (a code, the
// file's role and a story's number, never a value), and ops.job_run holds
// counts only.
package library

import (
	"crypto/sha256"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/reference"
)

// The files' roles in an error, and the formats this importer reads.
const (
	roleList  = "list"
	roleIndex = "index"
	roleLinks = "links"

	listFormat  = 4
	indexFormat = 1
	madeBy      = "rezero-library"
)

// Source is everything read from the files.
type Source struct {
	Stories []Story
	Links   Links
}

// Links is the Drive's file list: a PDF's name and its ID.
type Links struct {
	Missing bool // there is no such file yet: no story gets an Open link
	IDs     map[string]string
	Rows    int
	Twice   int // names listed twice with two IDs: which one is right can't be told, so neither is used
}

// Story is one story of the list, with what the index says of it.
type Story struct {
	Number      int
	Title       string // without its translation label
	Arc         int    // 0 for none
	Translation string // the database's word: human, edited, machine
	AppTitle    string
	Chapters    []Chapter
	PDFs        []PDF
	Texts       []Text
}

// Chapter is a chapter's title and the arc that unlocks it (0 for none).
type Chapter struct {
	Title string
	Arc   int
}

// PDF is one step's PDF: every chapter up to it.
type PDF struct {
	Arc, Chapters, Pages int
	Estimate             bool
	Starts               []int
	File, SHA256         string // empty for an estimate: no PDF was made
}

// Text is a translator's note or credit. Position counts from 1 within its
// kind and chapter.
type Text struct {
	Kind              string // note or credit
	Chapter, Position int
	Text              string
}

func fail(code, file string, story int) *reference.Error {
	return &reference.Error{Code: code, File: file, Row: story}
}

func readFile(name, role string) ([]byte, error) {
	b, err := os.ReadFile(name)
	switch {
	case errors.Is(err, fs.ErrNotExist):
		return nil, fail(role+".missing", role, 0)
	case err != nil:
		return nil, fail(role+".unreadable", role, 0)
	}
	return b, nil
}

type listFile struct {
	MadeBy  string `json:"made_by"`
	Format  int    `json:"format"`
	Stories []struct {
		Story      int      `json:"story"`
		Title      string   `json:"title"`
		Arc        *int     `json:"arc"`
		AppTitle   *string  `json:"app_title"`
		Kind       string   `json:"kind"`
		Chapters   []string `json:"chapters"`
		UnlockArcs []*int   `json:"unlock_arcs"`
	} `json:"stories"`
}

type indexText struct {
	Chapter int    `json:"chapter"`
	Text    string `json:"text"`
}

type indexFile struct {
	MadeBy     string `json:"made_by"`
	Format     int    `json:"format"`
	ListSHA256 string `json:"list_sha256"`
	Stories    []struct {
		Story       int    `json:"story"`
		Translation string `json:"translation"`
		Estimate    bool   `json:"estimate"`
		Starts      []int  `json:"chapter_starts"`
		Steps       []struct {
			Arc      *int    `json:"arc"`
			Chapters int     `json:"chapters"`
			File     *string `json:"file"`
			SHA256   string  `json:"sha256"`
			Pages    int     `json:"pages"`
		} `json:"steps"`
		Notes   []indexText `json:"notes"`
		Credits []indexText `json:"credits"`
	} `json:"stories"`
}

var translations = map[string]string{"human": "human", "edited machine": "edited", "machine": "machine"}

// label is a title's translation label, the same as the library tool's rule
// (tools/library/src/rezero_library/layout.py, without_label).
var label = regexp.MustCompile(`(?i)\s*[(\[][^()\[\]]*\b(?:translations?|translated|mtl|comic alive)\b[^()\[\]]*[)\]]\s*$`)

func withoutLabel(title string) string {
	for {
		shorter := strings.TrimSpace(label.ReplaceAllString(title, ""))
		if shorter == "" || shorter == title {
			return title
		}
		title = shorter
	}
}

func arcOf(n *int) (int, bool) {
	if n == nil {
		return 0, true
	}
	return *n, *n > 0 && *n < 100
}

// Read reads the library folder: list.json, pdf-info/index.json and
// drive-links.csv, which may be missing. The index must be made from this very
// list, or the pages and steps would be another list's.
func Read(folder string) (Source, error) {
	var src Source
	raw, err := readFile(filepath.Join(folder, "list.json"), roleList)
	if err != nil {
		return src, err
	}
	var list listFile
	if json.Unmarshal(raw, &list) != nil {
		return src, fail("list.not_as_expected", roleList, 0)
	}
	if list.Format != listFormat {
		return src, fail("list.another_format", roleList, 0)
	}
	rawIndex, err := readFile(filepath.Join(folder, "pdf-info", "index.json"), roleIndex)
	if err != nil {
		return src, err
	}
	var index indexFile
	if json.Unmarshal(rawIndex, &index) != nil || index.MadeBy != madeBy {
		return src, fail("index.not_as_expected", roleIndex, 0)
	}
	if index.Format != indexFormat {
		return src, fail("index.another_format", roleIndex, 0)
	}
	sum := sha256.Sum256(raw)
	if index.ListSHA256 != hex.EncodeToString(sum[:]) {
		return src, fail("index.another_list", roleIndex, 0) // run `library pdf` again
	}
	at := map[int]int{}
	for i, s := range index.Stories {
		at[s.Story] = i
	}

	seen := map[int]bool{}
	for _, s := range list.Stories {
		bad := func(code string) (Source, error) { return Source{}, fail(code, roleList, max(s.Story, 0)) }
		if s.Story < 1 || seen[s.Story] {
			return bad("list.bad_number")
		}
		seen[s.Story] = true
		out := Story{Number: s.Story, Title: withoutLabel(strings.TrimSpace(s.Title))}
		if s.AppTitle != nil {
			out.AppTitle = strings.TrimSpace(*s.AppTitle)
		}
		var ok bool
		if out.Arc, ok = arcOf(s.Arc); !ok {
			return bad("list.bad_arc")
		}
		if out.Title == "" || (s.AppTitle != nil && out.AppTitle == "") {
			return bad("list.no_title")
		}
		if (s.Kind == "chapters") != (len(s.Chapters) > 0) || (s.Kind != "chapters" && s.Kind != "short") ||
			(s.Kind == "chapters" && len(s.UnlockArcs) != len(s.Chapters)) {
			return bad("list.bad_chapters")
		}
		for i, title := range s.Chapters {
			arc, ok := arcOf(s.UnlockArcs[i])
			title = withoutLabel(strings.TrimSpace(title))
			if !ok || title == "" {
				return bad("list.bad_chapters")
			}
			out.Chapters = append(out.Chapters, Chapter{Title: title, Arc: arc})
		}

		i, known := at[s.Story]
		if !known {
			return Source{}, fail("index.story_missing", roleIndex, s.Story)
		}
		x := index.Stories[i]
		wrong := func(code string) (Source, error) { return Source{}, fail(code, roleIndex, s.Story) }
		if out.Translation = translations[x.Translation]; out.Translation == "" {
			return wrong("index.bad_translation")
		}
		want := steps(out)
		if len(x.Steps) != len(want) {
			return wrong("index.steps_differ")
		}
		for j, st := range x.Steps {
			arc, ok := arcOf(st.Arc)
			p := PDF{Arc: arc, Pages: st.Pages, Estimate: x.Estimate}
			// The tool counts a short story as one step of one chapter.
			if len(out.Chapters) > 0 {
				p.Chapters = st.Chapters
			}
			if !ok || arc != want[j].Arc || p.Chapters != want[j].Chapters {
				return wrong("index.steps_differ")
			}
			if st.Pages < 1 {
				return wrong("index.bad_pages")
			}
			if st.File != nil {
				p.File, p.SHA256 = path.Base(filepath.ToSlash(*st.File)), st.SHA256
			}
			if !x.Estimate && p.Chapters > 0 && len(x.Starts) >= p.Chapters {
				p.Starts = x.Starts[:p.Chapters]
			}
			out.PDFs = append(out.PDFs, p)
		}
		for _, k := range []struct {
			kind string
			list []indexText
		}{{"note", x.Notes}, {"credit", x.Credits}} {
			position := map[int]int{}
			for _, t := range k.list {
				words := strings.TrimSpace(t.Text)
				if words == "" || t.Chapter < 1 || t.Chapter > max(len(out.Chapters), 1) || strings.ContainsRune(words, 0) {
					return wrong("index.bad_text")
				}
				position[t.Chapter]++
				out.Texts = append(out.Texts, Text{Kind: k.kind, Chapter: t.Chapter, Position: position[t.Chapter], Text: words})
			}
		}
		src.Stories = append(src.Stories, out)
	}
	src.Links, err = readLinks(filepath.Join(folder, "drive-links.csv"))
	return src, err
}

// steps are the arcs a story unlocks in, each with how many chapters are open
// once it is done; a short story has one step of its own arc.
func steps(s Story) []PDF {
	if len(s.Chapters) == 0 {
		return []PDF{{Arc: s.Arc}}
	}
	var out []PDF
	for i, c := range s.Chapters {
		if n := len(out); n > 0 && out[n-1].Arc == c.Arc {
			out[n-1].Chapters = i + 1
		} else {
			out = append(out, PDF{Arc: c.Arc, Chapters: i + 1})
		}
	}
	return out
}

var (
	pdfName = regexp.MustCompile(`^story-\d{4,}(-\d+)?\.pdf$`)
	fileID  = regexp.MustCompile(`^[A-Za-z0-9_-]{10,200}$`)
)

// readLinks reads the Drive's file list. Other files of the folder are passed
// over; a name with two different IDs gets no link, so Open never opens the
// wrong copy.
func readLinks(name string) (Links, error) {
	links := Links{IDs: map[string]string{}}
	raw, err := os.ReadFile(name)
	if errors.Is(err, fs.ErrNotExist) {
		links.Missing = true
		return links, nil
	}
	if err != nil {
		return links, fail("links.unreadable", roleLinks, 0)
	}
	r := csv.NewReader(strings.NewReader(strings.TrimPrefix(string(raw), "\ufeff")))
	r.FieldsPerRecord = -1
	rows, err := r.ReadAll()
	if err != nil || len(rows) == 0 || len(rows[0]) != 2 || rows[0][0] != "file" || rows[0][1] != "id" {
		return links, fail("links.not_as_expected", roleLinks, 0)
	}
	twice := map[string]bool{}
	for i, row := range rows[1:] {
		if len(row) != 2 {
			return links, fail("links.not_as_expected", roleLinks, i+2)
		}
		file, id := strings.TrimSpace(row[0]), strings.TrimSpace(row[1])
		if !pdfName.MatchString(file) {
			continue
		}
		if !fileID.MatchString(id) {
			return links, fail("links.bad_id", roleLinks, i+2)
		}
		links.Rows++
		if old, seen := links.IDs[file]; seen && old != id {
			twice[file] = true
		}
		links.IDs[file] = id
	}
	for file := range twice {
		delete(links.IDs, file)
	}
	links.Twice = len(twice)
	return links, nil
}
