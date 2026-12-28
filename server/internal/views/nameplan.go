package views

import (
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// What the saves of the Characters and Locations pages write (phases 54 and 56), and why one is
// refused. Everything here is worked out on a World read inside the save's own
// transaction, after its locks.
//
// A typed name that belongs to somebody he hasn't met must be answered exactly
// like a new one: no refusal, no offer to merge, nothing about it in the
// answer. The row he adds or renames then takes that one in without a word:
// its stories, and the earlier of the two first volumes, which shows by the
// usual rule only. Its other names stay behind, because he hasn't met them.

// The limits of the names' texts, as the contract and the forms state them.
const (
	maxNameLength = 200
	maxOtherNames = 30
)

// NameConflict is a save refused because of what is there: the name belongs to
// somebody else (Taken), to one he hid himself (Hidden), or the row isn't as
// the page saw it (both nil).
type NameConflict struct {
	Taken, Hidden *api.NameTaker
	Name          string // the one that changed elsewhere
}

func (e *NameConflict) Error() string { return "views: the name can't be saved as it is" }

// NameState is a name's row as a save compares and writes it.
type NameState struct {
	Name       string
	First      int // 0 for none
	Visibility string
	FromMaster bool
	Aliases    []string
}

// NamePlan is what one save writes. ID is the row that stays, empty for a new
// one; Absorb is the row whose stories go to it and which is then deleted.
type NamePlan struct {
	Kind     string
	ID       string
	Old, New NameState
	Absorb   string
	Message  string
}

// Saved is the save's answer.
func (p NamePlan) Saved(id string) api.NameSaved {
	return api.NameSaved{Id: id, Stamp: nameStamp(p.New.Name, p.New.Aliases, p.New.Visibility == "hidden"), Message: p.Message}
}

// collapse trims a typed name and makes every run of spaces one.
func collapse(s string) string { return strings.Join(strings.Fields(s), " ") }

func sameName(a, b string) bool { return strings.EqualFold(collapse(a), collapse(b)) }

func stateOf(e Entity) NameState {
	return NameState{Name: e.Name, First: e.FirstVolume, Visibility: e.Visibility, FromMaster: e.FromMasterList, Aliases: slices.Clone(e.Aliases)}
}

func (w *World) taker(e Entity) *api.NameTaker {
	return &api.NameTaker{Id: e.ID, Stamp: nameStamp(e.Name, e.Aliases, e.Visibility == "hidden"), Name: e.Name}
}

// typedName finds whose a typed name is, leaving the row itself out: a listed
// one, one he hid himself, or, without a word to him, one he hasn't met.
func (w *World) typedName(kind, typed, self string) (taken, hidden *Entity, unmet string) {
	has := func(e Entity) bool {
		return sameName(e.Name, typed) || slices.ContainsFunc(e.Aliases, func(a string) bool { return sameName(a, typed) })
	}
	for _, e := range w.d.Entities {
		if e.Kind != kind || e.ID == self {
			continue
		}
		switch {
		case w.gate.Listed(e.ID):
			// A name wins over somebody else's other name.
			if has(e) && (taken == nil || sameName(e.Name, typed)) {
				taken = &e
			}
		case w.gate.HiddenByHim(e.ID):
			if has(e) && hidden == nil {
				hidden = &e
			}
		case sameName(e.Name, typed):
			unmet = e.ID
		}
	}
	return taken, hidden, unmet
}

func (w *World) nameConflict(kind, typed, self string) (unmet string, err error) {
	taken, hidden, unmet := w.typedName(kind, typed, self)
	switch {
	case taken != nil:
		return "", &NameConflict{Taken: w.taker(*taken)}
	case hidden != nil:
		return "", &NameConflict{Hidden: w.taker(*hidden)}
	}
	return unmet, nil
}

// checkName is what is wrong with a typed name by itself.
func checkName(name string) error {
	switch {
	case name == "":
		return refuse("name", "missing", "Type a name first.")
	case utf8.RuneCountInString(name) > maxNameLength:
		return refuse("name", "too_long", "Keep it to "+strconv.Itoa(maxNameLength)+" characters.")
	}
	return nil
}

// otherNames reads the one field of other names: separated by commas, each
// once, never the name itself. An other name he has already that holds a comma
// itself is kept whole.
func otherNames(text, name string, have []string) ([]string, error) {
	pieces := strings.Split(text, ",")
	for i := range pieces {
		pieces[i] = collapse(pieces[i])
	}
	out := []string{}
	add := func(s string) {
		if s != "" && !sameName(s, name) && !slices.ContainsFunc(out, func(x string) bool { return sameName(x, s) }) {
			out = append(out, s)
		}
	}
next:
	for i := 0; i < len(pieces); {
		for _, whole := range have {
			own := strings.Split(whole, ",")
			if len(own) < 2 || i+len(own) > len(pieces) {
				continue
			}
			if slices.EqualFunc(own, pieces[i:i+len(own)], sameName) {
				add(whole)
				i += len(own)
				continue next
			}
		}
		add(pieces[i])
		i++
	}
	if len(out) > maxOtherNames {
		return nil, refuse("also", "out_of_range", "Keep it to "+strconv.Itoa(maxOtherNames)+" other names.")
	}
	for _, s := range out {
		if utf8.RuneCountInString(s) > maxNameLength {
			return nil, refuse("also", "too_long", "Keep each name to "+strconv.Itoa(maxNameLength)+" characters.")
		}
	}
	return out, nil
}

// freeOthers refuses an other name somebody he knows goes by already. One that
// belongs to somebody he hasn't met is taken like any other.
func (w *World) freeOthers(kind, self string, also []string) error {
	for _, a := range also {
		taken, hidden, _ := w.typedName(kind, a, self)
		switch {
		case taken != nil:
			return refuse("also", "taken", "You already have "+taken.Name+".")
		case hidden != nil:
			return refuse("also", "taken", hidden.Name+" is hidden by you.")
		}
	}
	return nil
}

// absorbed is the first volume of a row that takes another one in.
func (w *World) absorbed(first int, id string) int {
	if id == "" {
		return first
	}
	return earlier(first, w.entities[id].FirstVolume)
}

// earlier is the earlier of two first volumes; 0 is "none".
func earlier(a, b int) int {
	if a == 0 || b == 0 {
		return max(a, b)
	}
	return min(a, b)
}

// PlanAddName is "Add character".
func (w *World) PlanAddName(kind, typed, typedAlso, first string) (NamePlan, error) {
	name := collapse(typed)
	if err := checkName(name); err != nil {
		return NamePlan{}, err
	}
	also, err := otherNames(typedAlso, name, nil)
	if err != nil {
		return NamePlan{}, err
	}
	if !slices.ContainsFunc(w.firstChoices(), func(c api.NameFirst) bool { return c.Value == first }) {
		return NamePlan{}, refuse("first", "unknown", "Choose one of the volumes, or Side stories.")
	}
	unmet, err := w.nameConflict(kind, name, "")
	if err != nil {
		return NamePlan{}, err
	}
	if err := w.freeOthers(kind, "", also); err != nil {
		return NamePlan{}, err
	}
	volume, _ := strconv.Atoi(first) // "" is the side stories: no volume
	return NamePlan{
		Kind: kind, Absorb: unmet, Message: name + " added",
		New: NameState{Name: name, First: w.absorbed(volume, unmet), Visibility: "met", Aliases: also},
	}, nil
}

// known is a name he knows, listed or hidden by him, as the page saw it.
func (w *World) known(kind, id, stamp string, listed bool) (Entity, error) {
	e, ok := w.entities[id]
	if !ok || (kind != "" && e.Kind != kind) || e.Kind == "camp" || (!w.gate.Listed(id) && !w.gate.HiddenByHim(id)) {
		return Entity{}, ErrNotFound
	}
	hidden := !w.gate.Listed(id)
	if stamp != nameStamp(e.Name, e.Aliases, hidden) || (listed && hidden) {
		return Entity{}, &NameConflict{Name: e.Name}
	}
	return e, nil
}

func without(list []string, name string) []string {
	return slices.DeleteFunc(slices.Clone(list), func(a string) bool { return sameName(a, name) })
}

// PlanRenameName is "Rename". A name of the master lists keeps its old name as
// one of its other names, so the reference loader finds it and doesn't add it
// again.
func (w *World) PlanRenameName(id, stamp, typed string) (NamePlan, error) {
	e, err := w.known("", id, stamp, true)
	if err != nil {
		return NamePlan{}, err
	}
	name := collapse(typed)
	if err := checkName(name); err != nil {
		return NamePlan{}, err
	}
	unmet, err := w.nameConflict(e.Kind, name, id)
	if err != nil {
		return NamePlan{}, err
	}
	p := NamePlan{Kind: e.Kind, ID: id, Old: stateOf(e), New: stateOf(e), Absorb: unmet, Message: "Name saved"}
	p.New.Name, p.New.First = name, w.absorbed(e.FirstVolume, unmet)
	p.New.Aliases = without(e.Aliases, name)
	if e.FromMasterList && !sameName(e.Name, name) {
		p.New.Aliases = append(p.New.Aliases, e.Name)
	}
	return p, nil
}

// PlanOtherNames is "Other names".
func (w *World) PlanOtherNames(id, stamp, typed string) (NamePlan, error) {
	e, err := w.known("", id, stamp, true)
	if err != nil {
		return NamePlan{}, err
	}
	also, err := otherNames(typed, e.Name, e.Aliases)
	if err != nil {
		return NamePlan{}, err
	}
	fresh := slices.DeleteFunc(slices.Clone(also), func(a string) bool {
		return slices.ContainsFunc(e.Aliases, func(b string) bool { return sameName(a, b) })
	})
	if err := w.freeOthers(e.Kind, id, fresh); err != nil {
		return NamePlan{}, err
	}
	p := NamePlan{Kind: e.Kind, ID: id, Old: stateOf(e), New: stateOf(e), Message: "Other names saved"}
	p.New.Aliases = also
	return p, nil
}

// PlanHideName is "Hide", its Undo and "Show again".
func (w *World) PlanHideName(id, stamp string, hide bool) (NamePlan, error) {
	e, err := w.known("", id, stamp, false)
	if err != nil {
		return NamePlan{}, err
	}
	p := NamePlan{Kind: e.Kind, ID: id, Old: stateOf(e), New: stateOf(e), Message: e.Name + " is back"}
	if hide {
		p.Message = e.Name + " hidden"
		p.New.Visibility = "hidden"
		// Met by his own hand alone, before its volume: without this mark the
		// name is his, so it still shows under "Hidden by you".
		if !w.gate.MetByRule(id) && e.FirstVolume > 0 {
			p.New.FromMaster = false
		}
	} else if e.Visibility == "hidden" {
		p.New.Visibility = "met"
	}
	return p, nil
}

// mergePair is the two of a merge, as the page saw them; an empty stamp isn't
// compared (the preview).
func (w *World) mergePair(from, into string) (a, b Entity, err error) {
	if from == into {
		return a, b, refuse("into", "same", "Choose another one.")
	}
	a, b = w.entities[from], w.entities[into]
	if !w.gate.Listed(from) || !w.gate.Listed(into) || a.Kind != b.Kind || a.Kind == "camp" {
		return a, b, ErrNotFound
	}
	return a, b, nil
}

// mergedNames is the other names of the one that stays.
func mergedNames(from, into Entity) []string {
	out := slices.Clone(into.Aliases)
	for _, a := range append(slices.Clone(from.Aliases), from.Name) {
		if !sameName(a, into.Name) && !slices.ContainsFunc(out, func(x string) bool { return sameName(x, a) }) {
			out = append(out, a)
		}
	}
	return out
}

// PlanMergeName is a merge: from goes, into stays with its own name.
func (w *World) PlanMergeName(from, stamp, into, intoStamp string) (NamePlan, error) {
	a, b, err := w.mergePair(from, into)
	if err != nil {
		return NamePlan{}, err
	}
	if _, err := w.known("", from, stamp, true); err != nil {
		return NamePlan{}, err
	}
	if _, err := w.known("", into, intoStamp, true); err != nil {
		return NamePlan{}, err
	}
	p := NamePlan{Kind: b.Kind, ID: into, Old: stateOf(b), New: stateOf(b), Absorb: from, Message: "Merged into " + b.Name}
	p.New.First = earlier(a.FirstVolume, b.FirstVolume)
	p.New.FromMaster = a.FromMasterList || b.FromMasterList
	p.New.Aliases = mergedNames(a, b)
	return p, nil
}

// NameMerge is the picture of a merge before anything changes.
func (w *World) NameMerge(from, into string) (api.NameMerge, error) {
	a, b, err := w.mergePair(from, into)
	if err != nil {
		return api.NameMerge{}, err
	}
	in := w.linksByName()
	works := map[string]bool{}
	for _, x := range append(slices.Clone(in[from]), in[into]...) {
		works[x.work] = true
	}
	words := func(n int) string {
		if n == 0 {
			return "no side story"
		}
		return storiesText(n)
	}
	plate := func(e Entity) api.NamePlate {
		return api.NamePlate{Id: e.ID, Stamp: nameStamp(e.Name, e.Aliases, false), Name: e.Name, Words: words(len(in[e.ID]))}
	}
	return api.NameMerge{
		From: plate(a), Into: plate(b), Name: b.Name, Words: words(len(works)), Also: mergedNames(a, b), Button: "Merge into " + b.Name,
	}, nil
}
