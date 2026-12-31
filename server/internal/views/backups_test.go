package views

import (
	"fmt"
	"os"
	"regexp"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
)

var backupsAt = time.Date(2026, 12, 17, 20, 0, 0, 0, time.UTC) // 22:00 in Sofia

func madeAgo(d time.Duration, size int64) BackupRun {
	return BackupRun{ID: "a", Status: "succeeded", Started: backupsAt.Add(-d), Size: size}
}

// TestTheBackupsInWords goes through every state of the room, its plate and the line at
// the top (phase 73).
func TestTheBackupsInWords(t *testing.T) {
	const size = 1258291                               // 1.2 MB
	night := madeAgo(21*time.Hour-6*time.Minute, size) // today at 01:06
	old := madeAgo(4*24*time.Hour, size)
	fell := func(d time.Duration, code string) BackupRun {
		return BackupRun{Status: "failed", Started: backupsAt.Add(-d), Code: code, ErrorID: "E-4M8RTD"}
	}
	runs := func(d time.Duration) BackupRun { return BackupRun{Status: "running", Started: backupsAt.Add(-d)} }
	onLaptop := night
	onLaptop.Laptop = time.Date(2026, 12, 17, 18, 14, 0, 0, time.UTC)
	oldOnLaptop := madeAgo(3*24*time.Hour, size)
	oldOnLaptop.Laptop = backupsAt
	veryOld := madeAgo(16*24*time.Hour, size)
	veryOld.Laptop = backupsAt

	good := SheetNow{Linked: true, Auto: true, Keyed: true, Good: &SheetRun{At: backupsAt.Add(-22 * time.Minute)}}
	behind := good
	behind.Failed = &SheetRun{At: backupsAt.Add(-time.Minute), Code: "sheet.header_daily_log", ErrorID: "E-7K2M4P"}
	none := SheetNow{}

	cases := []struct {
		name                        string
		in                          BackupsNow
		sheet                       SheetNow
		state                       api.BackupsViewState
		words, laptop, plate, lines string
	}{
		{"no keys here", BackupsNow{}, none, "none", "Backups aren’t set up yet / The app needs its keys for them on the server first.", "", "No backup yet", ""},
		{"no keys, and a sheet", BackupsNow{}, good, "none", "Backups aren’t set up yet / The app needs its keys for them on the server first.", "", "No backup yet", "app: Everything is all right / Sheet written at 21:38"},
		{"none made", BackupsNow{Keyed: true}, none, "empty", "No backup yet / Press Back up now to make the first one. After that the app makes one every night.", "", "No backup yet", "app: Everything is all right / No backup yet"},
		{"last night's", BackupsNow{true, []BackupRun{night}}, none, "good", "Your data is backed up / Today at 01:06, 1.2 MB", "Not on your laptop yet", "Today at 01:06 / 1.2 MB, 1 backup kept", "app: Everything is all right / Backup today at 01:06"},
		{"last night's, and a sheet", BackupsNow{true, []BackupRun{onLaptop, old}}, good, "good", "Your data is backed up / Today at 01:06, 1.2 MB", "On your laptop since 17 Dec 2026, 20:14", "Today at 01:06 / 1.2 MB, 2 backups kept", "app: Everything is all right / Backup today at 01:06, sheet written at 21:38"},
		{"the laptop has an older one", BackupsNow{true, []BackupRun{night, oldOnLaptop}}, none, "good", "Your data is backed up / Today at 01:06, 1.2 MB", "The newest one on your laptop is from 14 Dec 2026, 22:00", "Today at 01:06 / 1.2 MB, 2 backups kept", "app: Everything is all right / Backup today at 01:06"},
		{"the laptop's is very old", BackupsNow{true, []BackupRun{night, veryOld}}, none, "good", "Your data is backed up / Today at 01:06, 1.2 MB", "The newest one on your laptop is 16 days old", "Today at 01:06 / 1.2 MB, 2 backups kept", "app: Everything is all right / Backup today at 01:06"},
		{"just within two days", BackupsNow{true, []BackupRun{madeAgo(48*time.Hour, size)}}, none, "good", "Your data is backed up / 15 Dec 2026, 22:00, 1.2 MB", "Not on your laptop yet", "15 Dec 2026, 22:00 / 1.2 MB, 1 backup kept", "app: Everything is all right / Backup 15 Dec 2026, 22:00"},
		{"four days ago", BackupsNow{true, []BackupRun{old}}, good, "old", "Last backup 4 days ago / 13 Dec 2026, 22:00, 1.2 MB", "Not on your laptop yet", "13 Dec 2026, 22:00 / 1.2 MB, 1 backup kept", "! backups: Last backup 4 days ago / 13 Dec 2026, 22:00. Everything else is all right."},
		{"four days ago, and the sheet too", BackupsNow{true, []BackupRun{old}}, behind, "old", "Last backup 4 days ago / 13 Dec 2026, 22:00, 1.2 MB", "Not on your laptop yet", "13 Dec 2026, 22:00 / 1.2 MB, 1 backup kept", "! backups: Last backup 4 days ago / 13 Dec 2026, 22:00. Your sheet is behind too."},
		{"only the sheet", BackupsNow{true, []BackupRun{night}}, behind, "good", "Your data is backed up / Today at 01:06, 1.2 MB", "Not on your laptop yet", "Today at 01:06 / 1.2 MB, 1 backup kept", "! sheet: Your sheet is behind / Sheet written at 21:38"},
		{"one runs", BackupsNow{true, []BackupRun{runs(time.Minute), night}}, none, "running", "Backing up… / This takes about a minute. You can leave this page.", "Not on your laptop yet", "Today at 01:06 / 1.2 MB, 1 backup kept", "app: Everything is all right / Backup today at 01:06"},
		{"one died", BackupsNow{true, []BackupRun{runs(10 * time.Minute), night}}, none, "failed", "The backup didn’t work / It stopped on the way. Your older backups are safe.", "Not on your laptop yet", "Today at 01:06 / 1.2 MB, 1 backup kept", "! backups: The backup didn’t work / Last backup today at 01:06. Everything else is all right."},
		{"the last failed", BackupsNow{true, []BackupRun{fell(time.Hour, "backup.database"), night}}, none, "failed", "The backup didn’t work / Your older backups are safe. / E-4M8RTD", "Not on your laptop yet", "Today at 01:06 / 1.2 MB, 1 backup kept / 21:00 failed", "! backups: The backup didn’t work / Last backup today at 01:06. Everything else is all right."},
		{"the first failed", BackupsNow{true, []BackupRun{fell(time.Hour, "backup.database")}}, none, "failed", "The backup didn’t work / There is no older backup yet. / E-4M8RTD", "", "No backup yet / 21:00 failed", "! backups: The backup didn’t work / No backup yet. Everything else is all right."},
		{"no room", BackupsNow{true, []BackupRun{fell(time.Hour, BackupStoreFull), night}}, none, "failed", "The backup didn’t work / The app’s store for backups and pictures is nearly full, so nothing was added. Your older backups are safe. / E-4M8RTD", "Not on your laptop yet", "Today at 01:06 / 1.2 MB, 1 backup kept / 21:00 failed", "! backups: The backup didn’t work / Last backup today at 01:06. Everything else is all right."},
		{"failed, and worked since", BackupsNow{true, []BackupRun{madeAgo(time.Hour, size), fell(2*time.Hour, "backup.database")}}, none, "good", "Your data is backed up / Today at 21:00, 1.2 MB", "Not on your laptop yet", "Today at 21:00 / 1.2 MB, 1 backup kept / 20:00 failed", "app: Everything is all right / Backup today at 21:00"},
	}
	for _, c := range cases {
		v := BackupsView(c.in, backupsAt)
		words := v.Title + " / " + v.Text
		if v.ErrorId != nil {
			words += " / " + *v.ErrorId
		}
		plate := v.Plate.Text
		if v.Plate.When != nil {
			plate = *v.Plate.When + " / " + plate
		}
		if v.Plate.Failed != nil {
			plate += " / " + *v.Plate.Failed
		}
		line := ""
		if l := SheetView(c.sheet, c.in, backupsAt).Line; l != nil {
			line = string(l.Room) + ": " + l.Title + " / " + l.Text
			if l.Problem {
				line = "! " + line
			}
		}
		if v.State != c.state || words != c.words || deref(v.Laptop) != c.laptop || plate != c.plate || line != c.lines || v.CanBackUp != c.in.Keyed {
			t.Errorf("%s:\n got %s | %s | %s | %s | %s\nwant %s | %s | %s | %s | %s", c.name,
				v.State, words, deref(v.Laptop), plate, line, c.state, c.words, c.laptop, c.plate, c.lines)
		}
	}
}

// TestAChecksWords: what stands beside a backup in every state of its check (phase 74).
func TestAChecksWords(t *testing.T) {
	said := func(d time.Duration, code string, count int) BackupCheckRun {
		return BackupCheckRun{At: backupsAt.Add(-d), Code: code, Count: count}
	}
	again := said(24*time.Hour, "", 0)
	again.Since = backupsAt.Add(-9 * time.Minute)
	for _, c := range []struct {
		in   BackupCheckRun
		want string
	}{
		{BackupCheckRun{}, ""},
		{BackupCheckRun{Since: backupsAt.Add(-time.Second)}, "checking: Checking…"},
		{again, "checking: Checking…"},
		{BackupCheckRun{Since: backupsAt.Add(-10 * time.Minute)}, "unfinished: The check stopped on the way"},
		{said(time.Hour, "", 0), "good: All right, checked today"},
		{said(24*time.Hour, "", 0), "good: All right, checked yesterday"},
		{said(72*time.Hour, "", 0), "good: All right, checked 14 Dec 2026"},
		{said(time.Hour, "check.gone", 0), "bad: The store doesn’t have it any more (check.gone)"},
		{said(time.Hour, "check.tables_damaged", 1), "bad: 1 table is damaged (check.tables_damaged)"},
		{said(time.Hour, "check.tables_damaged", 3), "bad: 3 tables are damaged (check.tables_damaged)"},
		{said(time.Hour, "check.files_missing", 1200), "bad: 1,200 of its pictures and files are missing (check.files_missing)"},
		{said(time.Hour, "blob.http_500", 0), "unfinished: The check didn’t work (blob.http_500)"},
	} {
		run := madeAgo(time.Hour, 1200000)
		run.Check = c.in
		got := ""
		if v := BackupsView(BackupsNow{Keyed: true, Runs: []BackupRun{run}}, backupsAt).Backups[0].Check; v != nil {
			got = string(v.State) + ": " + v.Text
		}
		if got != c.want {
			t.Errorf("got %q, want %q", got, c.want)
		}
	}
}

// TestEveryCodeOfTheCheckHasWords: the codes are the Python side's (jobs/).
func TestEveryCodeOfTheCheckHasWords(t *testing.T) {
	text, err := os.ReadFile("../../../jobs/src/rezero_jobs/unpack.py")
	if err != nil {
		t.Fatal(err)
	}
	used := map[string]bool{}
	for _, m := range regexp.MustCompile(`"(check\.[a-z_]+)"`).FindAllStringSubmatch(string(text), -1) {
		used[m[1]] = true
		if _, ok := checkWords[m[1]]; !ok {
			t.Errorf("%s has no words", m[1])
		}
	}
	if len(used) != len(checkWords) {
		t.Errorf("%d codes are used, %d have words", len(used), len(checkWords))
	}
}

// TestTheKeepRule: gen 1's rule on a year of nights, with a hole, two in one day, some
// made by hand and another environment's.
func TestTheKeepRule(t *testing.T) {
	var all []string
	name := func(env string, at time.Time, kind string) string {
		return fmt.Sprintf("backups/%s/%s-%s.zip", env, at.UTC().Format("20060102T150405Z"), kind)
	}
	last := time.Date(2026, 12, 30, 23, 5, 0, 0, time.UTC) // the 31st in Sofia
	for n := range 365 {
		at := last.AddDate(0, 0, -n)
		if n == 3 || n == 4 {
			continue // two nights without one
		}
		all = append(all, name("production", at, "daily"), name("dev", at, "daily"))
		if n%50 == 7 {
			all = append(all, name("production", at.Add(time.Hour), "manual"))
		}
	}
	twice := name("production", last.AddDate(0, 0, -2).Add(-35*time.Minute), "daily") // the same day in Sofia, earlier
	all = append(all, twice, "backups/production/notes.txt", "gen1/cover/made-up.jpg")
	newest := name("production", last, "daily")
	remove := BackupsToRemove(newest, all)
	left := map[string]bool{}
	for _, n := range all {
		left[n] = true
	}
	for _, n := range remove {
		if !left[n] || !strings.HasPrefix(n, "backups/production/") || !strings.HasSuffix(n, "-daily.zip") {
			t.Fatalf("it lets go %s", n)
		}
		delete(left, n)
	}
	var kept []string
	for n := range left {
		if strings.HasPrefix(n, "backups/production/") && strings.HasSuffix(n, "-daily.zip") {
			kept = append(kept, strings.TrimSuffix(strings.TrimPrefix(n, "backups/production/"), "-daily.zip"))
		}
	}
	slices.Sort(kept)
	// 14 days, two of the 16 last nights missing, and the last night of July to November
	// (December's newest is one of the 14). A night at 23:05 belongs to the next day.
	want := []string{"20260730T230500Z", "20260830T230500Z", "20260929T230500Z", "20261030T230500Z", "20261129T230500Z"}
	for n := 15; n >= 0; n-- {
		if n != 3 && n != 4 {
			want = append(want, last.AddDate(0, 0, -n).Format("20060102T150405Z"))
		}
	}
	if !slices.Equal(kept, want) {
		t.Errorf("kept\n%v\nwant\n%v", kept, want)
	}
	if left[twice] {
		t.Error("the earlier one of the same day stayed")
	}
	if again := BackupsToRemove(newest, slices.Collect(func(yield func(string) bool) {
		for n := range left {
			if !yield(n) {
				return
			}
		}
	})); len(again) != 0 {
		t.Errorf("a second look lets go more: %v", again)
	}
	if got := BackupsToRemove("not a backup", all); len(got) != 0 {
		t.Errorf("without a name of its own it lets go %d", len(got))
	}
	manual := name("production", last.Add(time.Hour), "manual")
	if got := BackupsToRemove(manual, []string{manual, newest}); len(got) != 0 {
		t.Errorf("one made by hand lets go %v", got)
	}
}

// TestTheExport: every table has its headings and full rows, and no hidden name is in it.
func TestTheExport(t *testing.T) {
	e := Build(MadeUp(), testNow).Export(testNow)
	var names []string
	for _, table := range e.Tables {
		names = append(names, table.Name)
		if len(table.Rows) == 0 {
			t.Errorf("%s has no rows", table.Name)
		}
		seen := map[string]bool{}
		for _, c := range table.Columns {
			if c.Name == "" || seen[c.Name] {
				t.Errorf("%s: a heading is empty or there twice: %q", table.Name, c.Name)
			}
			seen[c.Name] = true
		}
		for i, row := range table.Rows {
			if len(row) != len(table.Columns) {
				t.Fatalf("%s, row %d: %d values under %d headings", table.Name, i+1, len(row), len(table.Columns))
			}
			for _, v := range row {
				if v != nil && (*v == "" || strings.Contains(*v, fakedata.Canary)) {
					t.Errorf("%s, row %d: %q", table.Name, i+1, *v)
				}
			}
		}
	}
	want := "Side stories, Ratings, Reading log, Volumes, Reading Queue, Names, Chapters, Rubric, Settings"
	if got := strings.Join(names, ", "); got != want {
		t.Errorf("the tables are %s", got)
	}
}
