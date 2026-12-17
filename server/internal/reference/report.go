package reference

import (
	"fmt"
	"sort"
	"strings"
)

// Lines is the report's text: counts only, never a name. The same text goes
// to the terminal, to the saved file and to ops.job_run (which reveal does
// not filter), so nothing in it may come from a value.
func (r Result) Lines() []string {
	mode := "load"
	if r.Check {
		mode = "check (rolled back, nothing written)"
	}
	c := r.Plan.Counts
	out := []string{
		fmt.Sprintf("Reference loader: %s, reading position Volume %d finished.", mode, r.Position),
		fmt.Sprintf("Rows read from the files: %d.", r.Rows),
	}
	for _, k := range []struct {
		label string
		c     KindCounts
		now   int
		then  int
	}{
		{"Characters", c.Characters, r.After.Characters, r.Before.Characters},
		{"Locations", c.Locations, r.After.Places, r.Before.Places},
	} {
		out = append(out,
			fmt.Sprintf("%s: in the database before %d; master list %d rows: already there %d, repeats %d, added %d (with a first volume %d, without %d); aliases added %d, dropped %d.",
				k.label, k.c.Before, k.c.Read, k.c.Present, k.c.Repeats, k.c.Added, k.c.AddedWithVolume, k.c.AddedWithoutVolume,
				k.c.AliasesAdded, k.c.AliasesDropped),
			fmt.Sprintf("  differences on rows already there, left as they are: first volume missing in the database %d, first volume differs %d, aliases missing %d.",
				k.c.FirstVolumeMissing, k.c.FirstVolumeDiffers, k.c.AliasesMissing),
			fmt.Sprintf("  listed now: %d before, %d after. Rows the list puts later (or gives no volume) that reveal lists anyway: %d.",
				k.then, k.now, k.c.LaterButListed),
			fmt.Sprintf("  research file: %d names, %d of them in neither the database nor the master list (guarded, not loaded).",
				k.c.ResearchRead, k.c.ResearchOnly),
		)
	}
	out = append(out,
		fmt.Sprintf("Chapter maps: in the database before %d; research %d: already there %d (with a different number of parts %d), added %d (attached to a volume %d, parked %d), parts added %d.",
			c.MapsBefore, c.MapsRead, c.MapsPresent, c.MapsDiffer, c.MapsAttached+c.MapsParked, c.MapsAttached, c.MapsParked, c.PartsAdded),
		fmt.Sprintf("Chapter research: %d parts in the file, %d left out (afterwords, as gen 1's import did), %d numbers and %d labels dropped from parts that can't hold them.",
			r.Notes.Parts, r.Notes.LeftOut, r.Notes.NumbersDropped, r.Notes.LabelsDropped),
		fmt.Sprintf("Parts by kind: in the file %s; in the database %s.", kindsText(r.FileKinds), kindsText(r.DBKinds)),
		fmt.Sprintf("Rows added in all: %d.", r.Plan.Added()),
	)
	if r.Check {
		out = append(out, "CHECK DONE: nothing was written.")
	} else {
		out = append(out, "PASS: committed; a second plan adds 0, and reveal lists only the new names whose volume is finished.")
	}
	return out
}

// kindsText is "chapter 250, epilogue 20…": part kinds are structural words
// from a closed list, and only their counts are shown.
func kindsText(m map[string]int) string {
	if len(m) == 0 {
		return "none"
	}
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	parts := make([]string, 0, len(keys))
	for _, k := range keys {
		parts = append(parts, fmt.Sprintf("%s %d", k, m[k]))
	}
	return strings.Join(parts, ", ")
}

// Report is Lines as one text, for ops.job_run.
func (r Result) Report() string { return strings.Join(r.Lines(), "\n") }
