package views

import (
	"errors"
	"strconv"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
)

// TestSettingsView: the account's settings, with the Current version's date and
// the lowest number the volumes out in English may have: the one being read.
func TestSettingsView(t *testing.T) {
	d := MadeUp()
	d.Settings.EnglishVolumes = 30
	w := Build(d, testNow)
	v := w.Settings()
	if v.Settings.Version != d.Settings.Version || v.Settings.ListDensity != "comfortable" || v.Settings.EnglishVolumes != 30 || v.EnglishMost != 46 {
		t.Errorf("%+v", v)
	}
	if want := max(w.startedVolume(), w.position); v.EnglishLowest != want || want < 6 {
		t.Errorf("the lowest is %d, want %d", v.EnglishLowest, want)
	}
	if v.Rubric == nil || v.Rubric.Code != "v3" || v.Rubric.Since == nil || v.Rubric.Since.String() != w.current.Introduced.String() {
		t.Errorf("the rubric: %+v", v.Rubric)
	}
	low := v.EnglishLowest
	if err := w.CheckEnglishVolumes(low); err != nil {
		t.Errorf("the volume being read is allowed: %v", err)
	}
	want := "englishVolumes: You’re reading Volume " + strconv.Itoa(low) + ", so it can’t be below " + strconv.Itoa(low) + "."
	if got := problems(t, w.CheckEnglishVolumes(low-1)); got != want {
		t.Errorf("below it: %q, want %q", got, want)
	}
	d.Sessions = nil
	if got := Build(d, testNow).Settings().EnglishLowest; got != 1 {
		t.Errorf("before the first session the lowest is %d, want 1", got)
	}
}

// TestRubricSince: only the Current version's date, never after today, and only
// from what the page showed.
func TestRubricSince(t *testing.T) {
	w := Build(withDraft(t), testNow)
	stamp := w.Settings().Rubric.Stamp
	if r, err := w.PlanRubricSince("v3", stamp, w.today); err != nil || r != w.current {
		t.Errorf("today: %v", err)
	}
	if got := problems(t, planSince(w, "v3", stamp, w.today.AddDays(1))); got != "since: This date can’t be after today." {
		t.Error(got)
	}
	var changed *RubricChanged
	for name, err := range map[string]error{
		"an older page": planSince(w, "v3", "older", w.today),
		"a Draft":       planSince(w, "v4", rubricCard(t, w, "v4").Stamp, w.today),
	} {
		if !errors.As(err, &changed) {
			t.Errorf("%s: %v", name, err)
		}
	}
	if err := planSince(w, "v9", "", w.today); !errors.Is(err, ErrNotFound) {
		t.Errorf("unknown: %v", err)
	}
}

func planSince(w *World, code, stamp string, on calendar.Date) error {
	_, err := w.PlanRubricSince(code, stamp, on)
	return err
}

// TestSpinesListsWhatIsOut: the volumes out in English, and a later one only
// when a picture of it is stored.
func TestSpinesListsWhatIsOut(t *testing.T) {
	d := MadeUp()
	last := d.Volumes[len(d.Volumes)-1].Number
	d.Settings.EnglishVolumes = last - 2
	d.Volumes[len(d.Volumes)-1].SpineFile = "the-last-one"
	seen := map[int]bool{}
	for _, slot := range Build(d, testNow).Spines().Volumes {
		seen[slot.Number] = true
		if slot.Reached != (slot.Number <= 7) {
			t.Errorf("Volume %d: reached %v", slot.Number, slot.Reached)
		}
	}
	if !seen[last-2] || seen[last-1] || !seen[last] {
		t.Errorf("listed %v", seen)
	}
}
