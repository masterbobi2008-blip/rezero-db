package main

import (
	"crypto/rand"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

// record is one row of a master list: every name it goes by and its first
// volume (0 when the row has none).
type record struct {
	names  []string
	volume int
}

// maxWordsCap limits how long a guarded phrase can be.
const maxWordsCap = 8

type buildStats struct {
	records, hiddenRows, metRows, noVolume  int
	hiddenPhrases, droppedShort, droppedMet int
	tooLong, maxWords                       int
	namesHidden, namesShown                 int // from a --names file
}

// normKey reduces a field name to lowercase letters and digits: "First Volume",
// "first_volume" and "firstVolume" all become "firstvolume".
func normKey(k string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(k) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func isNameKey(k string) bool {
	k = normKey(k)
	return strings.Contains(k, "name") || strings.Contains(k, "alias")
}
func isAliasKey(k string) bool { return strings.Contains(normKey(k), "alias") }
func isVolumeKey(k string) bool {
	k = normKey(k)
	return strings.Contains(k, "volume") && !isNameKey(k)
}

var firstInt = regexp.MustCompile(`\d+`)

// parseVolume reads the first whole number of a value ("7", 7, "Volume 7").
func parseVolume(v any) int {
	switch x := v.(type) {
	case float64:
		return int(x)
	case string:
		if m := firstInt.FindString(x); m != "" {
			n, _ := strconv.Atoi(m)
			return n
		}
	}
	return 0
}

// namesFrom collects the names in one field. Alias fields are split on commas
// and semicolons (gen 1 kept aliases comma-separated).
func namesFrom(key string, v any) []string {
	var raw []string
	switch x := v.(type) {
	case string:
		raw = []string{x}
	case []any:
		for _, e := range x {
			if s, ok := e.(string); ok {
				raw = append(raw, s)
			}
		}
	}
	var out []string
	for _, s := range raw {
		if isAliasKey(key) {
			out = append(out, strings.FieldsFunc(s, func(r rune) bool { return r == ',' || r == ';' })...)
		} else {
			out = append(out, s)
		}
	}
	return out
}

// recordFromFields builds a record from a row's fields, preferring a
// "first…volume" field when there are several volume fields.
func recordFromFields(fields map[string]any) (record, bool) {
	var r record
	volKey := ""
	for k := range fields {
		if isVolumeKey(k) && (volKey == "" || strings.Contains(normKey(k), "first")) {
			volKey = k
		}
	}
	if volKey != "" {
		r.volume = parseVolume(fields[volKey])
	}
	keys := make([]string, 0, len(fields))
	for k := range fields {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		if isNameKey(k) {
			r.names = append(r.names, namesFrom(k, fields[k])...)
		}
	}
	return r, len(r.names) > 0
}

// jsonRecords walks any JSON shape and makes a record of every object that has
// a name field. Nested objects become their own records.
func jsonRecords(v any, out *[]record) {
	switch x := v.(type) {
	case map[string]any:
		if r, ok := recordFromFields(x); ok {
			*out = append(*out, r)
		}
		for _, child := range x {
			jsonRecords(child, out)
		}
	case []any:
		for _, child := range x {
			jsonRecords(child, out)
		}
	}
}

// readRecords reads one master list. In a JSON file whose top level is an
// object, sections (when given) limits the reading to those top-level keys,
// so lists of titles that are already visible (side-story entries) stay out.
func readRecords(file string, sections []string) ([]record, error) {
	data, err := os.ReadFile(file)
	if err != nil {
		return nil, err
	}
	var out []record
	switch strings.ToLower(filepath.Ext(file)) {
	case ".json":
		var v any
		if err := json.Unmarshal(data, &v); err != nil {
			return nil, fmt.Errorf("%s: not valid JSON", filepath.Base(file))
		}
		top, isObject := v.(map[string]any)
		if len(sections) == 0 || !isObject {
			jsonRecords(v, &out)
			break
		}
		for _, s := range sections {
			if child, ok := top[s]; ok {
				jsonRecords(child, &out)
			} else {
				fmt.Printf("  %s: no section %q\n", filepath.Base(file), s)
			}
		}
	case ".csv", ".tsv":
		rd := csv.NewReader(strings.NewReader(strings.TrimPrefix(string(data), "\xef\xbb\xbf")))
		if strings.EqualFold(filepath.Ext(file), ".tsv") {
			rd.Comma = '\t'
			rd.LazyQuotes = true
		}
		rd.Comment = '#'
		rd.FieldsPerRecord = -1
		rows, err := rd.ReadAll()
		if err != nil || len(rows) == 0 {
			return nil, fmt.Errorf("%s: can't read the table", filepath.Base(file))
		}
		header := rows[0]
		for _, row := range rows[1:] {
			fields := map[string]any{}
			for i, cell := range row {
				if i < len(header) && strings.TrimSpace(cell) != "" {
					fields[header[i]] = cell
				}
			}
			if r, ok := recordFromFields(fields); ok {
				out = append(out, r)
			}
		}
	default:
		return nil, fmt.Errorf("%s: only .json, .csv and .tsv files can be read", filepath.Base(file))
	}
	return out, nil
}

// hiddenPhrases decides which phrases to guard: every name of a row whose
// first volume is after the position (or unknown, when noVolumeHidden), minus
// any phrase that is also the name of a met row. The canary is always added.
func hiddenPhrases(recs []record, position int, noVolumeHidden bool) (map[string]bool, buildStats) {
	return hiddenPhrasesWith(recs, position, noVolumeHidden, nil)
}

// hiddenPhrasesWith is hiddenPhrases plus the names the app's reveal rules
// hide and show (a names file, phase 23): its hidden names are guarded, its
// shown names count as met, so a name met through a side story, or a chapter
// title that is already visible, is never guarded.
func hiddenPhrasesWith(recs []record, position int, noVolumeHidden bool, names *namesFile) (map[string]bool, buildStats) {
	var st buildStats
	hidden, met := map[string]bool{}, map[string]bool{}
	for _, r := range recs {
		st.records++
		if r.volume == 0 {
			st.noVolume++
		}
		isHidden := r.volume > position || (r.volume == 0 && noVolumeHidden)
		if isHidden {
			st.hiddenRows++
		} else {
			st.metRows++
		}
		for _, n := range r.names {
			p := phrase(n)
			if p == "" {
				continue
			}
			if isHidden {
				hidden[p] = true
			} else {
				met[p] = true
			}
		}
	}
	if names != nil {
		for _, n := range names.Hidden {
			if p := phrase(n); p != "" {
				hidden[p] = true
				st.namesHidden++
			}
		}
		for _, n := range names.Shown {
			if p := phrase(n); p != "" {
				met[p] = true
				st.namesShown++
			}
		}
	}
	for p := range hidden {
		switch {
		case met[p]:
			st.droppedMet++
			delete(hidden, p)
		case letterCount(p) < 3:
			st.droppedShort++
			delete(hidden, p)
		}
	}
	hidden[canaryPhrase()] = true
	final := map[string]bool{}
	for p := range hidden {
		words := strings.Fields(p)
		if len(words) > maxWordsCap { // the scan never joins more words than this
			st.tooLong++
			words = words[:maxWordsCap]
		}
		if len(words) > st.maxWords {
			st.maxWords = len(words)
		}
		final[strings.Join(words, " ")] = true
	}
	st.hiddenPhrases = len(final) - 1 // without the canary
	return final, st
}

func runBuild(args []string) error {
	fs := flag.NewFlagSet("build", flag.ContinueOnError)
	position := fs.Int("position", 0, "the last volume Bobi has finished (1-46)")
	noVolume := fs.String("no-volume", "hidden", "rows without a first volume count as: hidden or met")
	sectionList := fs.String("sections", "", "JSON files: read only these top-level keys (comma-separated)")
	namesPath := fs.String("names", "", "a names file made by the reference loader's guard-names command")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if *position < 1 || *position > 46 {
		return errors.New("give --position, the last finished volume (1-46)")
	}
	if *noVolume != "hidden" && *noVolume != "met" {
		return errors.New("--no-volume must be hidden or met")
	}
	if fs.NArg() == 0 && *namesPath == "" {
		return errors.New("give the master list files to read, or a --names file")
	}
	root, err := repoRoot()
	if err != nil {
		return err
	}

	var sections []string
	if *sectionList != "" {
		sections = strings.Split(*sectionList, ",")
	}
	var recs []record
	for _, f := range fs.Args() {
		r, err := readRecords(f, sections)
		if err != nil {
			return err
		}
		fmt.Printf("  %s: %d rows with names\n", filepath.Base(f), len(r))
		recs = append(recs, r...)
	}
	var names *namesFile
	if *namesPath != "" {
		n, err := readNamesFile(*namesPath, *position)
		if err != nil {
			return err
		}
		names = n
	}
	hidden, st := hiddenPhrasesWith(recs, *position, *noVolume == "hidden", names)

	dir := filepath.Join(root, "data", "guard")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	saltPath := filepath.Join(dir, "salt")
	saltText, err := os.ReadFile(saltPath)
	if os.IsNotExist(err) { // the salt is made once and kept: allow.txt IDs depend on it
		b := make([]byte, 32)
		if _, err := rand.Read(b); err != nil {
			return err
		}
		saltText = []byte(hex.EncodeToString(b) + "\n")
		if err := os.WriteFile(saltPath, saltText, 0o600); err != nil {
			return err
		}
		fmt.Println("  made a new salt in data/guard/salt")
	} else if err != nil {
		return err
	}
	salt, err := parseSalt(string(saltText))
	if err != nil {
		return err
	}

	hashes := make([]string, 0, len(hidden))
	for p := range hidden {
		hashes = append(hashes, hashPhrase(salt, p))
	}
	sort.Strings(hashes)
	var b strings.Builder
	fmt.Fprintf(&b, "# spoiler-guard hashed list v1 (position: Volume %d finished)\nmaxwords %d\n", *position, st.maxWords)
	for _, h := range hashes {
		b.WriteString(h + "\n")
	}
	if err := os.WriteFile(filepath.Join(dir, "hidden.txt"), []byte(b.String()), 0o600); err != nil {
		return err
	}

	fmt.Printf("spoiler-guard build: %d rows read; %d hidden (after Volume %d), %d met; %d rows had no first volume (counted as %s).\n",
		st.records, st.hiddenRows, *position, st.metRows, st.noVolume, *noVolume)
	fmt.Printf("  %d hidden phrases guarded (plus the test canary), up to %d words; %d left out as also met, %d as shorter than 3 letters", st.hiddenPhrases, st.maxWords, st.droppedMet, st.droppedShort)
	if st.tooLong > 0 {
		fmt.Printf(", %d longer than %d words (only their first %d words are matched)", st.tooLong, maxWordsCap, maxWordsCap)
	}
	fmt.Println(".")
	if names != nil {
		fmt.Printf("  names file: %d hidden and %d shown phrases merged in.\n", st.namesHidden, st.namesShown)
	}
	fmt.Printf("  Written to data/guard/hidden.txt (%d bytes).\n", b.Len())
	return nil
}
