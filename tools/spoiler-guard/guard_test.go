package main

import (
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
