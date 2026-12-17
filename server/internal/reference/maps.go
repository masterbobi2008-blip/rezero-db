package reference

import (
	"encoding/json"
	"os"
	"strconv"
	"strings"
)

// The research file of chapter maps (rezero-chapter-maps.json, shape shown by
// the guard's `inspect`, 17 Dec 2026): {"books": [{"key", "name", "items":
// [{"kind", "number", "label", "title"…}]…}]}. Each book is one chapter map;
// its key is the research key ("volume-7", "entry-220"…). Every other field
// (entry IDs, confidence, sources, Japanese titles, page numbers…) is never
// read.

// MapNotes counts what the reader left out of the chapter maps, as gen 1's
// import did ("afterwords left out", phase 29), so the report can show it.
type MapNotes struct {
	Parts          int // parts in the file
	LeftOut        int // afterwords: not a part kind, not loaded
	NumbersDropped int // a number on a part that isn't a chapter
	LabelsDropped  int // a label on a part that isn't an Other
}

// MapsRead is everything ReadResearchMaps found.
type MapsRead struct {
	Maps  []ResearchMap
	Notes MapNotes
	// Kinds counts the file's parts by kind (structural words: prologue,
	// chapter…), left-out ones included, for the report.
	Kinds map[string]int
	// GuardTexts is every map name and every part's title and label, the left
	// out ones too: the spoiler guard must know them all, loaded or not. It
	// goes into the names file only, never into the database or a report.
	GuardTexts []string
}

type mapsFile struct {
	Books []json.RawMessage `json:"books"`
}

type mapBook struct {
	Key   string            `json:"key"`
	Name  *string           `json:"name"`
	Items []json.RawMessage `json:"items"`
}

type mapItem struct {
	Kind   string  `json:"kind"`
	Number *int    `json:"number"`
	Label  *string `json:"label"`
	Title  *string `json:"title"`
}

func orEmpty(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

// ReadResearchMaps reads the chapter-map research file. A map's number in a
// problem is its place in the file (1 is the first book); a part's is in the
// column ("items.3.kind").
func ReadResearchMaps(path string) (MapsRead, error) {
	out := MapsRead{Kinds: map[string]int{}}
	data, err := os.ReadFile(path)
	if err != nil {
		return out, fail("research.unreadable", RoleMaps, 0, "")
	}
	var f mapsFile
	if json.Unmarshal(data, &f) != nil || f.Books == nil {
		return out, fail("research.bad_json", RoleMaps, 0, "")
	}
	for i, raw := range f.Books {
		n := i + 1
		var b mapBook
		if json.Unmarshal(raw, &b) != nil {
			return out, fail("research.bad_map", RoleMaps, n, "")
		}
		m := ResearchMap{File: RoleMaps, Line: n, Key: b.Key, Name: orEmpty(b.Name)}
		if strings.TrimSpace(m.Name) != "" {
			out.GuardTexts = append(out.GuardTexts, m.Name)
		} else {
			m.Name = ""
		}
		for j, rawItem := range b.Items {
			col := "items." + strconv.Itoa(j)
			var it mapItem
			if json.Unmarshal(rawItem, &it) != nil {
				return out, fail("research.bad_part", RoleMaps, n, col)
			}
			out.Notes.Parts++
			title, label := orEmpty(it.Title), orEmpty(it.Label)
			for _, t := range []string{title, label} {
				if strings.TrimSpace(t) != "" {
					out.GuardTexts = append(out.GuardTexts, t)
				}
			}
			kind := strings.ToLower(strings.TrimSpace(it.Kind))
			switch kind {
			case "prologue", "chapter", "interlude", "epilogue", "other":
				// The file writes an afterword as an Other part labelled with the
				// word (17 Dec 2026: 38 of them, one per differing map); gen 1's
				// import left those out, so the loader does too. Only the word
				// is compared: nothing else of the label is looked at.
				if kind == "other" && (isAfterword(label) || isAfterword(title)) {
					out.Kinds["afterword"]++
					out.Notes.LeftOut++
					continue
				}
				out.Kinds[kind]++
			case "afterword", "afterwords":
				out.Kinds["afterword"]++
				out.Notes.LeftOut++
				continue
			default:
				return out, fail("research.bad_part_kind", RoleMaps, n, col+".kind")
			}
			part := ResearchPart{Kind: kind}
			if strings.TrimSpace(title) != "" {
				part.Title = title
			}
			if it.Number != nil {
				if kind == "chapter" {
					part.Number = it.Number
				} else {
					out.Notes.NumbersDropped++
				}
			}
			if strings.TrimSpace(label) != "" {
				if kind == "other" {
					part.Label = label
				} else {
					out.Notes.LabelsDropped++
				}
			}
			m.Parts = append(m.Parts, part)
		}
		out.Maps = append(out.Maps, m)
	}
	return out, nil
}

// isAfterword says whether a label or title starts with the word "afterword".
func isAfterword(t string) bool {
	return strings.HasPrefix(strings.ToLower(strings.TrimSpace(t)), "afterword")
}
