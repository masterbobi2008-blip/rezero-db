package views

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
)

// Fill from Focus (phase 37): the note's pieces, with made-up names.

func withFocusNames(d *Data) *Data {
	for _, e := range []Entity{
		{ID: "f-alder", Kind: "character", Name: "Alder"},
		{ID: "f-cassia", Kind: "character", Name: "Cassia", Aliases: []string{"the Old Keeper"}},
		{ID: "f-lantern", Kind: "character", Name: "Lantern"},
		{ID: "f-harbour", Kind: "location", Name: "Harbour Town"},
		{ID: "f-harbour-only", Kind: "location", Name: "Harbour"},
		{ID: "f-lantern-camp", Kind: "camp", Name: "Lantern"},
		{ID: "f-saffron", Kind: "camp", Name: "Saffron"},
		{ID: "f-tide", Kind: "camp", Name: "Tidewater camp"},
	} {
		e.Visibility = "met"
		d.Entities = append(d.Entities, e)
	}
	return d
}

func pieces(w *World, note string) []string {
	out := []string{}
	for _, p := range w.FocusPieces(note) {
		text := p.Text
		if p.Kind != nil {
			text += " = " + string(*p.Kind) + " " + *p.Name
		}
		out = append(out, text)
	}
	return out
}

func TestFocusPieces(t *testing.T) {
	w := Build(withFocusNames(MadeUp()), testNow)
	for _, tc := range []struct {
		note string
		want []string
	}{
		{"Cassia, Alder’s errand | Harbour Town", []string{
			"Cassia = person Cassia", "Alder’s = person Alder", "errand", "|", "Harbour Town = place Harbour Town",
		}},
		{"with the old keeper at the harbour.", []string{
			"with", "the old keeper = person Cassia", "at the", "harbour = place Harbour",
		}},
		{"Lantern camp and Lantern", []string{
			"Lantern camp = camp Lantern", "and", "Lantern = person Lantern",
		}},
		{"Saffron; Saffron camp; Tidewater; the Tidewater camp", []string{
			"Saffron = camp Saffron", "Saffron camp = camp Saffron", "Tidewater = camp Tidewater camp",
			"the", "Tidewater camp = camp Tidewater camp",
		}},
		{"Alder (Cassia) (+ Cassia, harbour town)", []string{
			"Alder = person Alder", "(Cassia)", "Cassia = person Cassia", "harbour town = place Harbour Town",
		}},
		{"Aldermen of nowhere", []string{"Aldermen of nowhere"}},
		{"  ", []string{}},
	} {
		if got := pieces(w, tc.note); !slices.Equal(got, tc.want) {
			t.Errorf("%q:\n got %q\nwant %q", tc.note, got, tc.want)
		}
	}
}

// A note that names everyone answers the same, to the byte, whether the names
// not met are in the database or not.
func TestFocusGivesNobodyAway(t *testing.T) {
	data := func() *Data {
		d := withFocusNames(MadeUp())
		d.Entities = append(d.Entities, Entity{ID: "f-hidden-camp", Kind: "camp", Name: "Unmet " + fakedata.Canary + "900", Visibility: "hidden"})
		return d
	}
	var names []string
	for _, e := range data().Entities {
		names = append(names, e.Name, "and "+e.Name+"'s "+e.Name+" camp")
		names = append(names, e.Aliases...)
	}
	note := strings.Join(names, ", ") + " | " + strings.Join(names, " ")

	with := data()
	without := data()
	removeHidden(without)
	if len(without.Entities) == len(with.Entities) {
		t.Fatal("the made-up data hides nobody")
	}
	answer := func(d *Data) string {
		b, err := json.Marshal(Build(d, testNow).FocusPieces(note))
		if err != nil {
			t.Fatal(err)
		}
		return string(b)
	}
	a, b := answer(with), answer(without)
	if a != b {
		t.Error("the pieces differ when the hidden names are there")
	}
	// A hidden name is in the answer only as the note's own words.
	for _, p := range Build(data(), testNow).FocusPieces(note) {
		if p.Kind != nil && hidden(*p.Name) {
			t.Error("a hidden name is a button")
		}
	}
}
