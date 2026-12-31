package views

import (
	"encoding/json"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"
)

// The passes in the pictures' addresses (phase 78, Part 3).

const (
	madeUpSession = "made-up-session-token"
	passVector    = "/api/v1/media/files/00000000-0000-4000-8000-000000000001/thumb" +
		"?until=1798717200&pass=b83629dc3773e1a56dfef7796713143a9142541deda4f7978f4fe6c8d42d6b20"
)

// TestAPassIsWhatTheMediaServiceExpects: the same words as in
// media/tests/test_passes.py, so the two sides can't drift apart.
func TestAPassIsWhatTheMediaServiceExpects(t *testing.T) {
	w := (&World{}).SignPictures(
		"18d43bc1ea96bf99271b2e388d628a07a3842a1d6e2d1d5ff7f60883b1520b73", madeUpSession, time.Unix(1_798_716_123, 0))
	got := *w.thumb("00000000-0000-4000-8000-000000000001")
	if want := passVector; got != want {
		t.Errorf("the address is\n%s, want\n%s", got, want)
	}
}

// TestPassesLastTenToTwentyMinutes: short enough that a picture hidden again is
// soon asked about, and the same for ten minutes, so a page keeps its addresses.
func TestPassesLastTenToTwentyMinutes(t *testing.T) {
	base := time.Date(2026, 12, 31, 20, 0, 0, 0, time.UTC)
	seen := map[int64]bool{}
	for s := range 1200 {
		at := base.Add(time.Duration(s) * time.Second)
		until := (&World{}).SignPictures("key", "token", at).pictures.until
		seen[until] = true
		if left := time.Unix(until, 0).Sub(at); left <= 10*time.Minute || left > 20*time.Minute {
			t.Fatalf("at %v a pass is good for %v", at, left)
		}
	}
	if len(seen) != 2 {
		t.Errorf("%d different passes in 20 minutes, want 2", len(seen))
	}
}

var signedAddress = regexp.MustCompile(`/api/v1/media/files/([a-z0-9-]+)/thumb\?until=\d+&pass=[0-9a-f]{64}`)

// TestOnlyAPictureThatMayBeShownGetsAPass: a pass stands for FileVisible's yes, so
// no answer may hold one for a file FileVisible refuses, with "Show all covers" on,
// off, and off again.
func TestOnlyAPictureThatMayBeShownGetsAPass(t *testing.T) {
	_, files := withCovers()
	count := map[bool]int{}
	for i, all := range []bool{false, true, false} {
		w, _ := withCovers()
		for i := range w.d.Volumes {
			w.d.Volumes[i].SpineFile = "file-of-spine-" + strconv.Itoa(w.d.Volumes[i].Number)
		}
		w.d.Settings.ShowAllCovers = all
		w = Build(w.d, testNow).SignPictures("key", madeUpSession, testNow)
		raw := pagesWithPictures(t, w)
		if n := strings.Count(raw, mediaPath); n != len(signedAddress.FindAllString(raw, -1)) {
			t.Errorf("all %v: a picture's address has no pass", all)
		}
		passed := map[string]bool{}
		for _, m := range signedAddress.FindAllStringSubmatch(raw, -1) {
			passed[m[1]] = true
			if !w.FileVisible(m[1]) {
				t.Errorf("all %v: a file that may not be shown got a pass", all)
			}
		}
		if len(passed) == 0 || len(passed) == len(files) {
			t.Fatalf("all %v: %d passes for %d files: the check sees nothing", all, len(passed), len(files))
		}
		if i == 2 && len(passed) != count[false] {
			t.Errorf("hidden again: %d passes, %d before", len(passed), count[false])
		}
		count[all] = len(passed)
	}
	if count[true] <= count[false] {
		t.Errorf("%d passes with every cover shown, %d without", count[true], count[false])
	}
}

// pagesWithPictures is every page that shows a cover or a spine, as text.
func pagesWithPictures(t *testing.T, w *World) string {
	t.Helper()
	all := []any{w.Home(), w.Volumes(), w.Queue(nil), w.Rankings(), w.SideContent(), w.Spines()}
	for _, v := range w.d.Volumes {
		if view, err := w.Volume(v.Number); err == nil {
			all = append(all, view)
		}
	}
	for _, s := range w.d.Stories {
		view, err := w.Story(s.Work)
		if err != nil {
			t.Fatal(err)
		}
		view.Page.Files = nil // a whole file is asked about every time
		all = append(all, view)
	}
	var b strings.Builder
	e := json.NewEncoder(&b)
	e.SetEscapeHTML(false)
	if err := e.Encode(all); err != nil {
		t.Fatal(err)
	}
	return b.String()
}
