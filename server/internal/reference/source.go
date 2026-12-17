package reference

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"errors"
	"io"
	"os"
	"regexp"
	"strconv"
	"strings"
	"unicode"
)

// The files' roles, as errors and the report name them (never a path).
const (
	RoleCharacters = "characters"
	RoleLocations  = "locations"
	RoleResearch   = "research"
	RoleMaps       = "research.maps"
)

// Column names are recognised after reducing them to lower-case letters and
// digits, so "First Volume", "first_volume" and "FirstVolume" are the same.
// Every other column is never looked at (the tests plant a marker in them).
func key(s string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(s) {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func isNameColumn(k string) bool  { return k == "name" }
func isAliasColumn(k string) bool { return strings.Contains(k, "alias") }
func isVolumeColumn(k string) bool {
	return k == "firstvolume" || k == "volume" || (strings.Contains(k, "first") && strings.Contains(k, "volume") && !strings.Contains(k, "name"))
}

// aVolume is all a first-volume cell may say: a number, or "Volume 7" (also
// "Vol. 7"). Anything else stops the run rather than being guessed at: a
// stray digit in a note must never become a first volume.
var aVolume = regexp.MustCompile(`(?i)^(?:vol(?:ume)?\.?\s*)?(\d{1,2})$`)

// volumeOf reads a first volume from a cell: empty is none, otherwise the
// number ("7") or "Volume 7". Anything else is a problem, reported by where
// it is, never by what it says.
func volumeOf(cell, role string, row int) (int, error) {
	cell = strings.TrimSpace(cell)
	if cell == "" {
		return 0, nil
	}
	m := aVolume.FindStringSubmatch(cell)
	if m == nil {
		return 0, fail("master.bad_volume", role, row, "first_volume")
	}
	n, _ := strconv.Atoi(m[1])
	return n, nil
}

// splitAliases splits a cell of aliases on commas and semicolons (gen 1 kept
// aliases as comma-separated text).
func splitAliases(cell string) []string {
	var out []string
	for _, a := range strings.FieldsFunc(cell, func(r rune) bool { return r == ',' || r == ';' }) {
		out = append(out, strings.TrimSpace(a))
	}
	return out
}

// ReadMasterList reads one master list (a TSV, or a CSV): a header row, then
// one row per name with a Name, Aliases and First volume column. Lines
// starting with # are comments.
func ReadMasterList(path, role, kind string) ([]MasterRow, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fail("master.unreadable", role, 0, "")
	}
	data = bytes.TrimPrefix(data, []byte("\xef\xbb\xbf"))
	rd := csv.NewReader(bytes.NewReader(data))
	if strings.EqualFold(pathExt(path), ".tsv") {
		rd.Comma = '\t'
	}
	rd.LazyQuotes = true
	rd.Comment = '#'
	rd.FieldsPerRecord = -1

	var nameCol, volumeCol = -1, -1
	var aliasCols []int
	var out []MasterRow
	header := true
	for {
		rec, err := rd.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			line, _ := rd.FieldPos(0)
			return nil, fail("master.unreadable", role, line, "")
		}
		line, _ := rd.FieldPos(0)
		if header {
			header = false
			for i, h := range rec {
				switch k := key(h); {
				case isNameColumn(k) && nameCol < 0:
					nameCol = i
				case isAliasColumn(k):
					aliasCols = append(aliasCols, i)
				case isVolumeColumn(k) && volumeCol < 0:
					volumeCol = i
				}
			}
			if nameCol < 0 {
				return nil, fail("master.no_name_column", role, line, "")
			}
			continue
		}
		cell := func(i int) string {
			if i >= 0 && i < len(rec) {
				return rec[i]
			}
			return ""
		}
		name := strings.TrimSpace(cell(nameCol))
		if name == "" && allBlank(rec) {
			continue
		}
		r := MasterRow{Kind: kind, File: role, Line: line, Name: name}
		for _, c := range aliasCols {
			r.Aliases = append(r.Aliases, splitAliases(cell(c))...)
		}
		if r.FirstVolume, err = volumeOf(cell(volumeCol), role, line); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	if header {
		return nil, fail("master.empty_file", role, 0, "")
	}
	return out, nil
}

func allBlank(rec []string) bool {
	for _, c := range rec {
		if strings.TrimSpace(c) != "" {
			return false
		}
	}
	return true
}

func pathExt(p string) string {
	if i := strings.LastIndexByte(p, '.'); i >= 0 {
		return p[i:]
	}
	return ""
}

// ReadResearchNames reads the research file's character and location
// sections: JSON with a top-level "characters" and "locations", each a list
// of objects with a name, aliases and a first volume. The other sections
// (entries and the like) are never read.
func ReadResearchNames(path string) (characters, locations []MasterRow, err error) {
	data, rerr := os.ReadFile(path)
	if rerr != nil {
		return nil, nil, fail("research.unreadable", RoleResearch, 0, "")
	}
	var top map[string]json.RawMessage
	if json.Unmarshal(data, &top) != nil {
		return nil, nil, fail("research.bad_json", RoleResearch, 0, "")
	}
	for _, s := range []struct {
		section string
		kind    string
		into    *[]MasterRow
	}{
		{"characters", KindCharacter, &characters},
		{"locations", KindLocation, &locations},
	} {
		raw, ok := top[s.section]
		if !ok {
			return nil, nil, fail("research.no_section", RoleResearch, 0, s.section)
		}
		var items []map[string]json.RawMessage
		if json.Unmarshal(raw, &items) != nil {
			return nil, nil, fail("research.bad_section", RoleResearch, 0, s.section)
		}
		for i, item := range items {
			row, err := researchRow(item, s.kind, i+1, s.section)
			if err != nil {
				return nil, nil, err
			}
			*s.into = append(*s.into, row)
		}
	}
	return characters, locations, nil
}

// researchRow reads one object. Its number is its place in the section
// (1 is the first), since a JSON file has no lines.
func researchRow(item map[string]json.RawMessage, kind string, n int, section string) (MasterRow, error) {
	r := MasterRow{Kind: kind, File: RoleResearch, Line: n}
	for k, raw := range item {
		switch nk := key(k); {
		case isNameColumn(nk):
			if json.Unmarshal(raw, &r.Name) != nil {
				return r, fail("research.bad_name", RoleResearch, n, section+".name")
			}
		case isAliasColumn(nk):
			as, err := aliasesOf(raw)
			if err != nil {
				return r, fail("research.bad_aliases", RoleResearch, n, section+".aliases")
			}
			r.Aliases = append(r.Aliases, as...)
		case isVolumeColumn(nk):
			v, err := volumeFromJSON(raw)
			if err != nil {
				return r, fail("master.bad_volume", RoleResearch, n, section+".first_volume")
			}
			r.FirstVolume = v
		}
	}
	return r, nil
}

// aliasesOf reads aliases written as text ("a, b") or as a list of texts.
func aliasesOf(raw json.RawMessage) ([]string, error) {
	var text string
	if json.Unmarshal(raw, &text) == nil {
		return splitAliases(text), nil
	}
	var list []string
	if err := json.Unmarshal(raw, &list); err != nil {
		if string(bytes.TrimSpace(raw)) == "null" {
			return nil, nil
		}
		return nil, err
	}
	var out []string
	for _, a := range list {
		out = append(out, strings.TrimSpace(a))
	}
	return out, nil
}

// volumeFromJSON reads a volume written as a number or as text ("Volume 7").
func volumeFromJSON(raw json.RawMessage) (int, error) {
	var n float64
	if json.Unmarshal(raw, &n) == nil {
		if n != float64(int(n)) || n < 0 {
			return 0, errors.New("not a whole number")
		}
		return int(n), nil
	}
	var text string
	if json.Unmarshal(raw, &text) == nil {
		return volumeOf(text, "", 0)
	}
	if string(bytes.TrimSpace(raw)) == "null" {
		return 0, nil
	}
	return 0, errors.New("not a volume")
}
