package reference

import (
	"bytes"
	"errors"
	"strings"
	"testing"
)

// Every name here is made up. A value that would be hidden at Volume 6 (first
// volume 7 or later) carries the canary marker, so any output that quotes a
// value shows it.

func cn(n string) string { return Canary + "1 " + n }

func row(kind, name string, volume int, aliases ...string) MasterRow {
	return MasterRow{Kind: kind, File: "characters", Line: 2, Name: name, Aliases: aliases, FirstVolume: volume}
}

func baseState() State {
	return State{
		Entities: []HaveEntity{
			{ID: "e1", Kind: KindCharacter, Name: "Mira Vale", FirstVolume: 1, Aliases: []string{"Mira"}},
			{ID: "e2", Kind: KindCharacter, Name: "Tobias Reed"}, // no first volume
			{ID: "e3", Kind: KindLocation, Name: "Ashgrove", FirstVolume: 2},
			{ID: "e4", Kind: KindCharacter, Name: "Deleted Dana", FirstVolume: 3}, // deleted rows are in the state too
		},
		Maps:        []HaveMap{{Key: "volume-1", PartCount: 3}},
		VolumeWork:  map[int]string{1: "w1", 2: "w2", 3: "w3"},
		MappedWorks: map[string]bool{"w1": true},
	}
}

// apply puts a plan's rows into a state, as the database would.
func apply(s State, p Plan) State {
	for i, e := range p.Entities {
		s.Entities = append(s.Entities, HaveEntity{
			ID: "n" + string(rune('a'+i)), Kind: e.Kind, Name: e.Name, FirstVolume: e.FirstVolume, Aliases: e.Aliases,
		})
	}
	for _, m := range p.Maps {
		s.Maps = append(s.Maps, HaveMap{Key: m.Key, PartCount: len(m.Parts)})
		if m.WorkID != "" {
			s.MappedWorks[m.WorkID] = true
		}
	}
	return s
}

func TestAMissingNameIsAddedWithItsAliasesAndVolume(t *testing.T) {
	p, err := Compute(baseState(), []MasterRow{
		row(KindCharacter, cn("Later Person"), 9, cn("Later Nick"), "Mira"), // "Mira" is another name's alias
	}, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(p.Entities) != 1 || p.Entities[0].FirstVolume != 9 || len(p.Entities[0].Aliases) != 1 {
		t.Fatalf("plan = %+v", p.Entities)
	}
	c := p.Counts.Characters
	if c.Before != 3 || c.Read != 1 || c.Added != 1 || c.AddedWithVolume != 1 || c.AliasesAdded != 1 || c.AliasesDropped != 1 {
		t.Errorf("counts = %+v", c)
	}
}

func TestANameThatIsThereIsNeverAddedOrChanged(t *testing.T) {
	// Present by name (case and spaces ignored), by alias, and as a deleted row.
	p, err := Compute(baseState(), []MasterRow{
		row(KindCharacter, "  MIRA   vale ", 1),
		row(KindCharacter, "mira", 1), // an alias of Mira Vale
		row(KindCharacter, "Deleted Dana", 3),
		row(KindLocation, "ashgrove", 2),
	}, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(p.Entities) != 0 || p.Added() != 0 {
		t.Fatalf("added %+v", p.Entities)
	}
	if p.Counts.Characters.Present != 3 || p.Counts.Locations.Present != 1 {
		t.Errorf("counts = %+v", p.Counts)
	}
}

func TestDifferencesAreOnlyCounted(t *testing.T) {
	p, err := Compute(baseState(), []MasterRow{
		row(KindCharacter, "Tobias Reed", 4, "Tobi"),   // the database has no first volume; one alias is missing
		row(KindCharacter, "Mira Vale", 5),             // first volume differs
		row(KindCharacter, "Mira Vale", 1, "New Nick"), // a repeat of a name that is there: present again
	}, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	c := p.Counts.Characters
	if c.FirstVolumeMissing != 1 || c.FirstVolumeDiffers != 1 || c.AliasesMissing != 2 {
		t.Errorf("counts = %+v", c)
	}
	if p.Added() != 0 {
		t.Errorf("a difference was turned into a row: %+v", p)
	}
}

func TestARepeatInTheListIsAddedOnce(t *testing.T) {
	p, err := Compute(baseState(), []MasterRow{
		row(KindCharacter, cn("Twice"), 8),
		row(KindCharacter, " "+strings.ToUpper(cn("Twice")), 9),
		row(KindCharacter, cn("Other"), 8, cn("Twice")), // its alias is the first row's name
	}, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	c := p.Counts.Characters
	if len(p.Entities) != 2 || c.Added != 2 || c.Repeats != 1 || c.AliasesDropped != 1 {
		t.Errorf("entities %d, counts = %+v", len(p.Entities), c)
	}
	if p.Entities[0].FirstVolume != 8 {
		t.Error("the first row didn't win")
	}
}

func TestAKindIsMatchedAmongItsOwn(t *testing.T) {
	// A place may share a character's name (names are unique per kind).
	p, err := Compute(baseState(), []MasterRow{row(KindLocation, "Mira Vale", 2)}, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(p.Entities) != 1 || p.Entities[0].Kind != KindLocation {
		t.Errorf("plan = %+v", p.Entities)
	}
}

func TestASecondRunAddsNothing(t *testing.T) {
	rows := []MasterRow{
		row(KindCharacter, cn("One"), 9, cn("Nick one")),
		row(KindLocation, cn("Place"), 12),
		row(KindCharacter, "Mira Vale", 1),
	}
	maps := []ResearchMap{
		{File: "research.maps", Line: 1, Key: "volume-2", Parts: []ResearchPart{{Kind: "prologue"}}},
		{File: "research.maps", Line: 2, Key: "entry-900", Name: cn("Parked"), Parts: []ResearchPart{{Kind: "chapter", Number: ptr(1), Title: cn("T")}}},
	}
	s := baseState()
	first, err := Compute(s, rows, nil, maps)
	if err != nil {
		t.Fatal(err)
	}
	if first.Added() == 0 {
		t.Fatal("the first run added nothing")
	}
	second, err := Compute(apply(s, first), rows, nil, maps)
	if err != nil {
		t.Fatal(err)
	}
	if second.Added() != 0 {
		t.Errorf("the second run added %d rows", second.Added())
	}
}

func TestEveryProblemIsACodeAndWhereNeverTheValue(t *testing.T) {
	bad := []struct {
		name string
		rows []MasterRow
		maps []ResearchMap
		code string
	}{
		{"empty name", []MasterRow{row(KindCharacter, "   ", 3)}, nil, "master.empty_name"},
		{"volume too high", []MasterRow{row(KindCharacter, cn("X"), 47)}, nil, "master.bad_volume"},
		{"volume negative", []MasterRow{row(KindCharacter, cn("X"), -1)}, nil, "master.bad_volume"},
		{"kind", []MasterRow{{Kind: cn("camp"), File: "characters", Line: 5, Name: cn("X")}}, nil, "master.bad_kind"},
		{"empty key", nil, []ResearchMap{{File: "research.maps", Line: 3, Key: " "}}, "research.empty_key"},
		{"repeat key", nil, []ResearchMap{{Line: 1, Key: cn("k")}, {Line: 2, Key: strings.ToUpper(cn("k"))}}, "research.repeat_key"},
		{"part kind", nil, []ResearchMap{{Key: cn("k"), Parts: []ResearchPart{{Kind: cn("odd")}}}}, "research.bad_part_kind"},
		{"number on a prologue", nil, []ResearchMap{{Key: cn("k"), Parts: []ResearchPart{{Kind: "prologue", Number: ptr(1)}}}}, "research.bad_number"},
		{"label on a chapter", nil, []ResearchMap{{Key: cn("k"), Parts: []ResearchPart{{Kind: "chapter", Label: cn("l")}}}}, "research.bad_label"},
	}
	for _, b := range bad {
		t.Run(b.name, func(t *testing.T) {
			_, err := Compute(baseState(), b.rows, nil, b.maps)
			var e *Error
			if !errors.As(err, &e) {
				t.Fatalf("want an *Error, got %v", err)
			}
			if e.Code != b.code {
				t.Errorf("code = %s, want %s", e.Code, b.code)
			}
			if strings.Contains(err.Error(), Canary) {
				t.Errorf("the error quotes a value: %q", err.Error())
			}
		})
	}
}

func TestAMapIsAttachedToItsVolumeOnceElseParked(t *testing.T) {
	maps := []ResearchMap{
		{Line: 1, Key: "Volume-2", Parts: []ResearchPart{{Kind: "prologue"}, {Kind: "chapter", Number: ptr(1), Title: cn("T1")}}},
		{Line: 2, Key: "volume-2-extra", Parts: []ResearchPart{{Kind: "epilogue"}}}, // not a volume's key
		{Line: 3, Key: "volume-1", Parts: []ResearchPart{{Kind: "prologue"}}},       // there already, 1 part against 3
		{Line: 4, Key: "volume-9", Parts: nil},                                      // no such work yet
		{Line: 5, Key: "volume-3"},                                                  // free volume
		{Line: 6, Key: "entry-12", Name: cn("Entry")},
	}
	p, err := Compute(baseState(), nil, nil, maps)
	if err != nil {
		t.Fatal(err)
	}
	c := p.Counts
	if c.MapsRead != 6 || c.MapsPresent != 1 || c.MapsDiffer != 1 || c.MapsAttached != 2 || c.MapsParked != 3 || c.PartsAdded != 3 {
		t.Errorf("counts = %+v", c)
	}
	if p.Maps[0].WorkID != "w2" || p.Maps[3].WorkID != "w3" {
		t.Errorf("attached to %q and %q", p.Maps[0].WorkID, p.Maps[3].WorkID)
	}
	if p.Maps[1].WorkID != "" || p.Maps[2].WorkID != "" || p.Maps[4].WorkID != "" {
		t.Error("a map that should be parked got a work")
	}
}

func TestTwoMapsForOneVolumeAttachOnlyTheFirst(t *testing.T) {
	// One map per work (chapter_map_work_key): the second "volume-2" can't
	// exist (keys are unique), but a volume that is already mapped parks its key.
	s := baseState()
	p, err := Compute(s, nil, nil, []ResearchMap{{Key: "volume-1-alt"}, {Key: "volume-2"}})
	if err != nil {
		t.Fatal(err)
	}
	if p.Counts.MapsAttached != 1 || p.Counts.MapsParked != 1 {
		t.Errorf("counts = %+v", p.Counts)
	}
}

func TestTheMapOfAMappedVolumeIsParked(t *testing.T) {
	s := baseState()
	s.Maps = nil // the key isn't there, but the work already has a map
	p, err := Compute(s, nil, nil, []ResearchMap{{Key: "volume-1"}})
	if err != nil {
		t.Fatal(err)
	}
	if p.Counts.MapsParked != 1 || p.Maps[0].WorkID != "" {
		t.Errorf("plan = %+v", p)
	}
}

func TestThePrinterRefusesTheMarker(t *testing.T) {
	var out bytes.Buffer
	p := &Printer{W: &out}
	if err := p.Say("added %d rows", 3); err != nil {
		t.Fatal(err)
	}
	if err := p.Say("a name: %s", cn("hidden")); !errors.Is(err, ErrWithheld) {
		t.Errorf("err = %v", err)
	}
	if strings.Contains(out.String(), Canary) || p.Withheld != 1 || out.String() != "added 3 rows\n" {
		t.Errorf("printed %q (withheld %d)", out.String(), p.Withheld)
	}
}

func ptr[T any](v T) *T { return &v }
