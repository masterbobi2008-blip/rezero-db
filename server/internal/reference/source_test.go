package reference

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func writeFile(t *testing.T, name, body string) string {
	t.Helper()
	p := filepath.Join(t.TempDir(), name)
	if err := os.WriteFile(p, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	return p
}

func TestAMasterListIsReadByColumnNameNotPosition(t *testing.T) {
	// A BOM, a comment, columns in another order, a column that is never
	// read (it holds the marker), blank lines and a "Volume 7" cell.
	p := writeFile(t, "characters.tsv", "\xef\xbb\xbf# made up\n"+
		"Notes\tFirst volume\tAliases\tName\n"+
		cn("never read")+"\t3\tMiri, Mira the Bold ; ,\tMira Vale\n"+
		"\n"+
		cn("never read")+"\tVolume 12\t\t"+cn("Later Person")+"\n"+
		cn("never read")+"\t\t\tNo Volume\n")
	rows, err := ReadMasterList(p, RoleCharacters, KindCharacter)
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 3 {
		t.Fatalf("%d rows", len(rows))
	}
	if r := rows[0]; r.Name != "Mira Vale" || r.FirstVolume != 3 || len(r.Aliases) != 3 || r.Kind != KindCharacter || r.File != RoleCharacters || r.Line != 3 {
		t.Errorf("row 0 = %+v", r)
	}
	if rows[1].FirstVolume != 12 || rows[1].Name != cn("Later Person") || rows[2].FirstVolume != 0 {
		t.Errorf("rows = %+v", rows[1:])
	}
	for _, r := range rows {
		if strings.Contains(strings.Join(r.Aliases, "|"), "never read") {
			t.Error("an unread column leaked into a row")
		}
	}
}

func TestAMasterListCsvWorksToo(t *testing.T) {
	p := writeFile(t, "locations.csv", "Name,Aliases,First volume\nAshgrove,\"The Grove, Ash\",2\n")
	rows, err := ReadMasterList(p, RoleLocations, KindLocation)
	if err != nil || len(rows) != 1 || len(rows[0].Aliases) != 2 || rows[0].FirstVolume != 2 {
		t.Fatalf("%v %+v", err, rows)
	}
}

func TestABadMasterListIsACodeAndWhere(t *testing.T) {
	cases := []struct {
		name, body, code string
		row              int
	}{
		{"no name column", "Title\tAliases\n" + cn("x") + "\t\n", "master.no_name_column", 1},
		{"a volume with no number", "Name\tFirst volume\nA Name\t" + cn("later") + "\n", "master.bad_volume", 2},
		{"empty file", "# only a comment\n", "master.empty_file", 0},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			_, err := ReadMasterList(writeFile(t, "x.tsv", c.body), RoleCharacters, KindCharacter)
			var e *Error
			if !errors.As(err, &e) || e.Code != c.code || e.Row != c.row {
				t.Fatalf("err = %v", err)
			}
			if strings.Contains(err.Error(), Canary) {
				t.Errorf("the error quotes a value: %q", err)
			}
		})
	}
	if _, err := ReadMasterList(filepath.Join(t.TempDir(), "missing.tsv"), RoleCharacters, KindCharacter); err == nil ||
		strings.Contains(err.Error(), "missing") {
		t.Errorf("a missing file: %v (the path must stay out of the error)", err)
	}
}

func TestResearchNamesAreReadFromTheirTwoSectionsOnly(t *testing.T) {
	p := writeFile(t, "research.json", `{
	  "entries": [{"name": "`+cn("An entry")+`", "id": 1}],
	  "characters": [
	    {"Name": "Mira Vale", "Aliases": "Miri; Mira the Bold", "FirstVolume": 2, "notes": "`+cn("never read")+`"},
	    {"name": "`+cn("Later Person")+`", "aliases": ["`+cn("Later Nick")+`"], "first_volume": "Volume 14"},
	    {"name": "Open"}
	  ],
	  "locations": [{"name": "Ashgrove", "firstVolume": 4}]
	}`)
	chars, locs, err := ReadResearchNames(p)
	if err != nil {
		t.Fatal(err)
	}
	if len(chars) != 3 || len(locs) != 1 {
		t.Fatalf("%d characters, %d locations", len(chars), len(locs))
	}
	if chars[0].FirstVolume != 2 || len(chars[0].Aliases) != 2 || chars[1].FirstVolume != 14 || chars[1].Aliases[0] != cn("Later Nick") || chars[2].FirstVolume != 0 {
		t.Errorf("characters = %+v", chars)
	}
	if locs[0].Kind != KindLocation || locs[0].FirstVolume != 4 || locs[0].File != RoleResearch {
		t.Errorf("locations = %+v", locs)
	}
}

func TestABadResearchFileIsACodeAndWhere(t *testing.T) {
	cases := []struct {
		name, body, code string
	}{
		{"not json", `{`, "research.bad_json"},
		{"no section", `{"characters": []}`, "research.no_section"},
		{"section not a list", `{"characters": {"a": 1}, "locations": []}`, "research.bad_section"},
		{"name not text", `{"characters": [{"name": 5}], "locations": []}`, "research.bad_name"},
		{"volume not a number", `{"characters": [{"name": "x", "volume": "` + cn("later") + `"}], "locations": []}`, "master.bad_volume"},
		{"a fractional volume", `{"characters": [{"name": "x", "volume": 2.5}], "locations": []}`, "master.bad_volume"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			_, _, err := ReadResearchNames(writeFile(t, "r.json", c.body))
			var e *Error
			if !errors.As(err, &e) || e.Code != c.code {
				t.Fatalf("err = %v, want %s", err, c.code)
			}
			if strings.Contains(err.Error(), Canary) {
				t.Errorf("the error quotes a value: %q", err)
			}
		})
	}
}

func TestChapterMapsAreReadLikeGen1Imported(t *testing.T) {
	p := writeFile(t, "maps.json", `{
	  "generatedOn": "made up",
	  "noChapters": [1, 2],
	  "books": [
	    {"key": "Volume-2", "name": "`+cn("Book Two")+`", "entryId": null, "confidence": "high", "sources": ["`+cn("never read")+`"],
	     "items": [
	       {"kind": "Prologue", "number": 1, "title": "`+cn("Opening")+`", "titleJapanese": "`+cn("never read")+`", "startPage": null},
	       {"kind": "chapter", "number": 1, "title": "`+cn("First")+`", "label": "`+cn("stray label")+`"},
	       {"kind": "chapter", "title": null},
	       {"kind": "other", "label": "`+cn("Odd Part")+`", "title": "`+cn("Odd title")+`"},
	       {"kind": "Afterword", "title": "`+cn("Left Out")+`"},
	       {"kind": "other", "label": "Afterword", "title": "`+cn("Left Out Too")+`"}
	     ]},
	    {"key": "entry-9", "name": "", "items": []}
	  ]
	}`)
	got, err := ReadResearchMaps(p)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Maps) != 2 || got.Maps[0].Key != "Volume-2" || got.Maps[0].Line != 1 || got.Maps[1].Name != "" {
		t.Fatalf("maps = %+v", got.Maps)
	}
	parts := got.Maps[0].Parts
	if len(parts) != 4 || parts[0].Kind != "prologue" || parts[0].Number != nil {
		t.Fatalf("parts = %+v", parts)
	}
	if parts[1].Number == nil || *parts[1].Number != 1 || parts[1].Label != "" || parts[2].Title != "" {
		t.Errorf("chapter parts = %+v", parts[1:3])
	}
	if parts[3].Kind != "other" || parts[3].Label != cn("Odd Part") {
		t.Errorf("other part = %+v", parts[3])
	}
	want := MapNotes{Parts: 6, LeftOut: 2, NumbersDropped: 1, LabelsDropped: 1}
	if got.Notes != want {
		t.Errorf("notes = %+v, want %+v", got.Notes, want)
	}
	// The guard knows every text, the left-out afterword's too, and nothing
	// from a field the reader never looks at.
	all := strings.Join(got.GuardTexts, "|")
	for _, w := range []string{"Book Two", "Opening", "First", "Odd Part", "Odd title", "Left Out", "Left Out Too", "stray label"} {
		if !strings.Contains(all, w) {
			t.Errorf("the guard texts miss %q", w)
		}
	}
	if strings.Contains(all, "never read") {
		t.Error("an unread field reached the guard texts")
	}
	// The plan accepts what the reader makes.
	if _, err := Compute(baseState(), nil, nil, got.Maps); err != nil {
		t.Errorf("Compute: %v", err)
	}
}

func TestABadChapterMapFileIsACodeAndWhere(t *testing.T) {
	cases := []struct {
		name, body, code, column string
		row                      int
	}{
		{"not json", `{`, "research.bad_json", "", 0},
		{"no books", `{"other": []}`, "research.bad_json", "", 0},
		{"a book that isn't an object", `{"books": [5]}`, "research.bad_map", "", 1},
		{"a part that isn't an object", `{"books": [{"key": "a", "items": ["x"]}]}`, "research.bad_part", "items.0", 1},
		{"an unknown kind", `{"books": [{"key": "a", "items": []}, {"key": "b", "items": [{"kind": "prologue"}, {"kind": "` + cn("odd") + `"}]}]}`, "research.bad_part_kind", "items.1.kind", 2},
		{"a fractional number", `{"books": [{"key": "a", "items": [{"kind": "chapter", "number": 1.5}]}]}`, "research.bad_part", "items.0", 1},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			_, err := ReadResearchMaps(writeFile(t, "m.json", c.body))
			var e *Error
			if !errors.As(err, &e) || e.Code != c.code || e.Row != c.row || e.Column != c.column {
				t.Fatalf("err = %v, want %s row %d column %q", err, c.code, c.row, c.column)
			}
			if strings.Contains(err.Error(), Canary) {
				t.Errorf("the error quotes a value: %q", err)
			}
		})
	}
	if _, err := ReadResearchMaps(filepath.Join(t.TempDir(), "gone.json")); err == nil || strings.Contains(err.Error(), "gone") {
		t.Errorf("a missing file: %v", err)
	}
}
