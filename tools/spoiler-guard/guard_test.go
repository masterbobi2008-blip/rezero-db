package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// Every name in these tests and in testdata/ is made up.

func TestTokenizeSplitsWordsCaseAndDigits(t *testing.T) {
	got := tokenize("OrvinKettlecorn met orvin_kettlecorn\nin vol9, then Orvin-Kettlecorn")
	var words []string
	for _, tk := range got {
		words = append(words, tk.text)
	}
	want := "orvin kettlecorn met orvin kettlecorn in vol 9 then orvin kettlecorn"
	if strings.Join(words, " ") != want {
		t.Fatalf("got %q, want %q", strings.Join(words, " "), want)
	}
	if got[5].line != 2 {
		t.Fatalf("token %q should be on line 2, got %d", got[5].text, got[5].line)
	}
}

func TestPhraseNormalises(t *testing.T) {
	for _, in := range []string{"Pellam Voss", "  pellam   VOSS ", "Pellam-Voss", "PellamVoss"} {
		if got := phrase(in); got != "pellam voss" {
			t.Errorf("phrase(%q) = %q", in, got)
		}
	}
}

func loadTestRecords(t *testing.T) []record {
	t.Helper()
	a, err := readRecords("testdata/characters.json", []string{"characters"})
	if err != nil {
		t.Fatal(err)
	}
	b, err := readRecords("testdata/locations.csv", nil)
	if err != nil {
		t.Fatal(err)
	}
	return append(a, b...)
}

func TestHiddenPhrases(t *testing.T) {
	hidden, st := hiddenPhrases(loadTestRecords(t), 6, true)
	for _, p := range []string{"orvin kettlecorn", "pellam voss", "the grey ferryman", "hollowfen spire", "fen tower", "the spire", "doravelle nimm", canaryPhrase()} {
		if !hidden[p] {
			t.Errorf("%q should be hidden", p)
		}
	}
	// Met names stay visible, and a hidden alias that is also a met name ("tess") is dropped.
	for _, p := range []string{"tessaly brune", "tess", "the lantern girl", "saltmarsh reach", "the reach", "brune"} {
		if hidden[p] {
			t.Errorf("%q should not be hidden", p)
		}
	}
	if hidden["ix"] {
		t.Error("names shorter than 3 letters are not guarded")
	}
	if !hidden["wendrel amaranthine oakhollow sevry tamsin delacourt hurst marrow"] || st.tooLong != 1 || st.maxWords != maxWordsCap {
		t.Errorf("long names should be cut to %d words (tooLong %d, maxWords %d)", maxWordsCap, st.tooLong, st.maxWords)
	}
	if st.noVolume != 1 || st.droppedMet != 1 || st.droppedShort != 1 {
		t.Errorf("stats: %+v", st)
	}
	hiddenMet, _ := hiddenPhrases(loadTestRecords(t), 6, false)
	if hiddenMet["doravelle nimm"] {
		t.Error("with --no-volume met, rows without a volume are not hidden")
	}
}

func testList(t *testing.T) *hashList {
	t.Helper()
	hidden, st := hiddenPhrases(loadTestRecords(t), 6, true)
	salt := []byte("0123456789abcdef0123456789abcdef")
	var b strings.Builder
	b.WriteString("# test\nmaxwords " + string(rune('0'+st.maxWords)) + "\n")
	for p := range hidden {
		b.WriteString(hashPhrase(salt, p) + "\n")
	}
	hl, err := parseHashList(salt, b.String())
	if err != nil {
		t.Fatal(err)
	}
	return hl
}

func TestScanFindsHiddenNamesOnly(t *testing.T) {
	hl := testList(t)
	text := "Tessaly Brune is fine.\nThis line wraps before Pellam\nVoss.\nconst orvinKettlecorn = 1\nThe spire of a church is an ordinary phrase here.\n"
	hits := scanText(hl, nil, "f.md", "f.md", text)
	lines := map[int]bool{}
	for _, h := range hits {
		lines[h.line] = true
		if strings.Contains(h.id, "voss") || len(h.id) != 8 {
			t.Fatalf("a hit must carry only an 8-character ID, got %q", h.id)
		}
	}
	if lines[1] || !lines[2] || !lines[4] || !lines[5] || len(hits) != 3 {
		t.Fatalf("want hits on lines 2, 4 and 5 only, got %+v", hits)
	}
	// "the spire" is a false alarm in that file: allow its ID there only.
	id := matchID(hashPhrase(hl.salt, "the spire"))
	allow := []allowEntry{{id, "docs/*.md"}}
	if n := len(scanText(hl, allow, "docs/f.md", "docs/f.md", text)); n != 2 {
		t.Fatalf("with the allowlist want 2 hits, got %d", n)
	}
	if n := len(scanText(hl, allow, "api/f.go", "api/f.go", text)); n != 3 {
		t.Fatalf("the allowlist must not apply to other paths, got %d", n)
	}
}

func TestCanaryIsBlocked(t *testing.T) {
	hl := testList(t)
	if len(scanText(hl, nil, "x", "x", "A note about "+canaryPhrase()+".")) != 1 {
		t.Fatal("the canary must be blocked")
	}
}

func TestParseHashListRejectsJunk(t *testing.T) {
	salt := []byte("0123456789abcdef")
	for _, bad := range []string{"", "maxwords 2\n", "maxwords 2\nnot-a-hash\n", "abcdef0123456789\n"} {
		if _, err := parseHashList(salt, bad); err == nil {
			t.Errorf("expected an error for %q", bad)
		}
	}
}

func TestSectionsAndComments(t *testing.T) {
	all, err := readRecords("testdata/characters.json", nil)
	if err != nil {
		t.Fatal(err)
	}
	only, err := readRecords("testdata/characters.json", []string{"characters"})
	if err != nil {
		t.Fatal(err)
	}
	if len(all) != len(only)+1 {
		t.Fatalf("sections should leave the entries out: %d vs %d records", len(all), len(only))
	}
	hidden, _ := hiddenPhrases(only, 6, true)
	if hidden["a lantern at dusk"] {
		t.Error("an entry title outside the chosen sections must not be hidden")
	}
	tsv, err := readRecords("testdata/places.tsv", nil)
	if err != nil || len(tsv) != 1 || tsv[0].volume != 15 {
		t.Fatalf("the comment line should be skipped and the header read: %+v %v", tsv, err)
	}
}

// TestDirFilesFindsEveryFile: scan --dir (phase 11, the web app's build)
// reaches files in subfolders, and the canary in one of them is blocked.
func TestDirFilesFindsEveryFile(t *testing.T) {
	dir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(dir, "assets", "deep"), 0o755); err != nil {
		t.Fatal(err)
	}
	files := map[string]string{
		"index.html":           "<p>An ordinary page.</p>",
		"assets/app.js":        "let a = 1;",
		"assets/deep/chunk.js": "const note = '" + canaryPhrase() + "';",
	}
	for p, body := range files {
		if err := os.WriteFile(filepath.Join(dir, filepath.FromSlash(p)), []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	got, err := dirFiles(dir)
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"assets/app.js", "assets/deep/chunk.js", "index.html"}
	if strings.Join(got, ",") != strings.Join(want, ",") {
		t.Fatalf("files %v, want %v", got, want)
	}
	hl := testList(t)
	hits := 0
	for _, p := range got {
		hits += len(scanText(hl, nil, p, p, files[p]))
	}
	if hits != 1 {
		t.Errorf("%d matches; want the canary's one", hits)
	}
}

func TestNamesFileJoinsTheHiddenSetAndShownNamesAreMet(t *testing.T) {
	names := &namesFile{
		Version: namesFileVersion, Position: 6,
		Hidden: []string{"Larkspur Wend", "The Glass Orchard", "Orvin Kettlecorn", "Ab", "Fen Tower"},
		// Larkspur Wend is met through a side story; "Fen Tower" is also shown;
		// a title that is visible stays unguarded.
		Shown: []string{"larkspur WEND", "Fen Tower", "A Visible Title"},
	}
	hidden, st := hiddenPhrasesWith(loadTestRecords(t), 6, true, names)
	for _, p := range []string{"the glass orchard", "orvin kettlecorn", canaryPhrase()} {
		if !hidden[p] {
			t.Errorf("%q should be hidden", p)
		}
	}
	for _, p := range []string{"larkspur wend", "fen tower", "ab", "a visible title"} {
		if hidden[p] {
			t.Errorf("%q should not be hidden", p)
		}
	}
	if st.namesHidden != 5 || st.namesShown != 3 {
		t.Errorf("stats: %+v", st)
	}
	// Without a names file the answer is what it always was.
	plain, _ := hiddenPhrases(loadTestRecords(t), 6, true)
	if plain["the glass orchard"] || !plain["fen tower"] {
		t.Error("hiddenPhrases changed")
	}
}

func TestNamesFileIsCheckedBeforeItIsUsed(t *testing.T) {
	dir := t.TempDir()
	write := func(name, body string) string {
		p := filepath.Join(dir, name)
		if err := os.WriteFile(p, []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
		return p
	}
	good := write("good.json", `{"version":1,"position":6,"hidden":["a b"],"shown":[]}`)
	if n, err := readNamesFile(good, 6); err != nil || len(n.Hidden) != 1 {
		t.Fatalf("a good file: %v", err)
	}
	for name, p := range map[string]string{
		"another position": good,
		"junk":             write("junk.json", `{`),
		"future version":   write("v2.json", `{"version":2,"position":6}`),
		"missing":          filepath.Join(dir, "nope.json"),
	} {
		position := 6
		if name == "another position" {
			position = 7
		}
		_, err := readNamesFile(p, position)
		if err == nil {
			t.Errorf("%s: accepted", name)
			continue
		}
		if strings.Contains(err.Error(), "a b") || strings.Contains(err.Error(), dir) {
			t.Errorf("%s: the error quotes a name or a path: %q", name, err)
		}
	}
}
