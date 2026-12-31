package views

import (
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
)

// The Backups room of Settings and its plate, in words (phase 73, D9 W3,
// docs/design/settings-picks.md), and the keep rule. A backup's name in the store,
// its checksum and what is in it are never among them.

// BackupRun is one backup that was begun.
type BackupRun struct {
	ID, Status, Code, ErrorID string // Status: running, succeeded, failed
	Started                   time.Time
	Size                      int64
	Laptop                    time.Time // zero: the laptop has no copy
	Check                     BackupCheckRun
}

// BackupCheckRun is the last "Check this backup" of one, and the one that runs.
type BackupCheckRun struct {
	Since, At time.Time // zero: none runs; none has ended
	Code      string    // "" once it has ended: all right
	Count     int
}

// BackupsNow is what the app knows about its backups.
type BackupsNow struct {
	Keyed bool        // this server can make one
	Runs  []BackupRun // newest first: those the store holds, a running one, the last that failed
}

const (
	// BackupLasts is how long a backup may take. The jobs service is stopped by Vercel
	// after 5 minutes, so one that is older than this has died.
	BackupLasts = 10 * time.Minute
	// backupOld turns the line at the top red.
	backupOld = 48 * time.Hour
	// laptopOld is only said in the room.
	laptopOld = 14
	// BackupStoreFull is the code of a store without room for another one.
	BackupStoreFull = "backup.store_full"
)

// backupState is what every sentence below is made from.
type backupState struct {
	good          []BackupRun // the store holds these, newest first
	running, died bool
	failed        *BackupRun // the last that failed, if nothing has worked since
	fell          *BackupRun // the last that failed, also when it has
}

func (b BackupsNow) state(now time.Time) backupState {
	var s backupState
	for i := range b.Runs {
		r := &b.Runs[i]
		switch {
		case r.Status == "succeeded":
			s.good = append(s.good, *r)
		case r.Status == "failed" && s.fell == nil:
			s.fell = r
		case r.Status == "running":
			s.died = now.Sub(r.Started) >= BackupLasts
			s.running = !s.died
		}
	}
	if s.fell != nil && (len(s.good) == 0 || s.fell.Started.After(s.good[0].Started)) {
		s.failed = s.fell
	}
	return s
}

// backupAge is "4 days", by the days in Sofia.
func backupAge(t, now time.Time) string {
	n := calendar.InSofia(now).DaysSince(calendar.InSofia(t))
	return whole(n) + " " + plural(n, "day")
}

func fullMoment(t time.Time) string {
	return calendar.InSofia(t).Display() + ", " + calendar.ClockInSofia(t)
}

// BackupsView puts the backups' state into words.
func BackupsView(b BackupsNow, now time.Time) api.BackupsView {
	s := b.state(now)
	out := api.BackupsView{CanBackUp: b.Keyed, Backups: []api.BackupRow{}, Plate: backupPlate(s, now)}
	for _, r := range s.good {
		out.Backups = append(out.Backups, api.BackupRow{Id: r.ID, When: fullMoment(r.Started), Size: fileSize(r.Size), Check: backupCheck(r.Check, now)})
	}
	if len(s.good) > 0 {
		out.Laptop = some(laptopWords(s.good, now))
	}
	safe := "Your older backups are safe."
	if len(s.good) == 0 {
		safe = "There is no older backup yet."
	}
	switch {
	case s.running:
		out.State, out.Title = api.BackupsViewStateRunning, "Backing up…"
		out.Text = "This takes about a minute. You can leave this page."
	case !b.Keyed && len(s.good) == 0:
		out.State, out.Title = api.BackupsViewStateNone, "Backups aren’t set up yet"
		out.Text = "The app needs its keys for them on the server first."
	case s.died:
		out.State, out.Title, out.Text = api.BackupsViewStateFailed, "The backup didn’t work", "It stopped on the way. "+safe
	case s.failed != nil:
		out.State, out.Title, out.Text, out.ErrorId = api.BackupsViewStateFailed, "The backup didn’t work", safe, &s.failed.ErrorID
		if s.failed.Code == BackupStoreFull {
			out.Text = "The app’s store for backups and pictures is nearly full, so nothing was added. " + safe
		}
	case len(s.good) == 0:
		out.State, out.Title = api.BackupsViewStateEmpty, "No backup yet"
		out.Text = "Press Back up now to make the first one. After that the app makes one every night."
	case now.Sub(s.good[0].Started) > backupOld:
		out.State, out.Title = api.BackupsViewStateOld, "Last backup "+backupAge(s.good[0].Started, now)+" ago"
		out.Text = fullMoment(s.good[0].Started) + ", " + fileSize(s.good[0].Size)
	default:
		out.State, out.Title = api.BackupsViewStateGood, "Your data is backed up"
		out.Text = upperFirst(clockWords(s.good[0].Started, now)) + ", " + fileSize(s.good[0].Size)
	}
	return out
}

// checkWords say what is wrong with a backup, for one and for several.
var checkWords = map[string][2]string{
	"check.gone":           {"The store doesn’t have it any more"},
	"check.changed":        {"It isn’t the file the app stored"},
	"check.not_a_backup":   {"It can’t be opened"},
	"check.format":         {"It is of a kind this app doesn’t know"},
	"check.unknown_entry":  {"Something is in it that doesn’t belong there"},
	"check.table_missing":  {"1 table is missing", "%s tables are missing"},
	"check.tables_damaged": {"1 table is damaged", "%s tables are damaged"},
	"check.files_missing":  {"1 of its pictures or files is missing", "%s of its pictures and files are missing"},
}

// backupCheck is what stands beside a backup about its check (phase 74): what is wrong,
// as a count and a code. A code that isn't one of the check's own means that the check
// didn't get that far: it says nothing about the backup.
func backupCheck(c BackupCheckRun, now time.Time) *api.BackupCheck {
	if !c.Since.IsZero() {
		if now.Sub(c.Since) < BackupLasts {
			return &api.BackupCheck{State: api.BackupCheckStateChecking, Text: "Checking…"}
		}
		return &api.BackupCheck{State: api.BackupCheckStateUnfinished, Text: "The check stopped on the way"}
	}
	if c.At.IsZero() {
		return nil
	}
	if c.Code == "" {
		return &api.BackupCheck{State: api.BackupCheckStateGood, Text: "All right, checked " + checkDay(c.At, now)}
	}
	words, known := checkWords[c.Code]
	if !known {
		return &api.BackupCheck{State: api.BackupCheckStateUnfinished, Text: "The check didn’t work (" + c.Code + ")"}
	}
	text := words[0]
	if c.Count > 1 && words[1] != "" {
		text = strings.Replace(words[1], "%s", whole(c.Count), 1)
	}
	return &api.BackupCheck{State: api.BackupCheckStateBad, Text: text + " (" + c.Code + ")"}
}

func checkDay(t, now time.Time) string {
	switch day := calendar.InSofia(t); calendar.InSofia(now).DaysSince(day) {
	case 0:
		return "today"
	case 1:
		return "yesterday"
	default:
		return day.Display()
	}
}

// laptopWords says whether the laptop has the newest backup, and how old the newest
// one there is.
func laptopWords(good []BackupRun, now time.Time) string {
	at := slices.IndexFunc(good, func(r BackupRun) bool { return !r.Laptop.IsZero() })
	switch {
	case at < 0:
		return "Not on your laptop yet"
	case calendar.InSofia(now).DaysSince(calendar.InSofia(good[at].Started)) > laptopOld:
		return "The newest one on your laptop is " + backupAge(good[at].Started, now) + " old"
	case at > 0:
		return "The newest one on your laptop is from " + fullMoment(good[at].Started)
	}
	return "On your laptop since " + fullMoment(good[0].Laptop)
}

func backupPlate(s backupState, now time.Time) api.JobPlate {
	p := api.JobPlate{Text: "No backup yet"}
	if n := len(s.good); n > 0 {
		when := upperFirst(clockWords(s.good[0].Started, now))
		p.When, p.Text = &when, fileSize(s.good[0].Size)+", "+whole(n)+" "+plural(n, "backup")+" kept"
	}
	if s.fell != nil {
		plateFailure(&p, &SheetRun{At: s.fell.Started, ErrorID: s.fell.ErrorID}, now)
	}
	return p
}

// settingsLine is the line at the top of Settings: how the backups and the sheet are,
// trouble first. There is none until one of the two exists.
func settingsLine(v api.SheetView, s SheetNow, b BackupsNow, now time.Time) *api.SettingsLine {
	st := b.state(now)
	backups := b.Keyed || len(st.good) > 0
	if !s.Linked && !backups {
		return nil
	}
	sheet, sheetTrouble := "", v.State == api.SheetViewStateBehind || v.State == api.SheetViewStateLost
	if s.Linked {
		sheet = "Nothing is written into your sheet yet"
		if s.Good != nil {
			sheet = "Sheet written " + strings.TrimPrefix(clockWords(s.Good.At, now), "today ")
		}
	}
	backup := ""
	if backups {
		backup = "No backup yet"
		if len(st.good) > 0 {
			backup = "Backup " + clockWords(st.good[0].Started, now)
		}
	}
	old := len(st.good) > 0 && now.Sub(st.good[0].Started) > backupOld
	if broken := !st.running && (st.failed != nil || st.died); backups && (old || broken) {
		line := &api.SettingsLine{Problem: true, Room: api.SettingsLineRoomBackups, Title: "The backup didn’t work", Text: "No backup yet."}
		if len(st.good) > 0 {
			line.Text = "Last backup " + clockWords(st.good[0].Started, now) + "."
		}
		if old {
			line.Title, line.Text = "Last backup "+backupAge(st.good[0].Started, now)+" ago", fullMoment(st.good[0].Started)+"."
		}
		if sheetTrouble {
			line.Text += " " + v.Title + " too."
		} else {
			line.Text += " Everything else is all right."
		}
		return line
	}
	if sheetTrouble {
		return &api.SettingsLine{Problem: true, Room: api.SettingsLineRoomSheet, Title: v.Title, Text: sheet}
	}
	words := []string{}
	for _, one := range []string{backup, sheet} {
		if one != "" && len(words) > 0 {
			one = strings.ToLower(one[:1]) + one[1:]
		}
		if one != "" {
			words = append(words, one)
		}
	}
	return &api.SettingsLine{Title: "Everything is all right", Text: strings.Join(words, ", "), Room: api.SettingsLineRoomApp}
}

// --- The keep rule --------------------------------------------------------------------

// BackupName is a backup's name in the store: its environment, its moment, its kind.
var BackupName = regexp.MustCompile(`^backups/(production|preview|dev)/([0-9]{8}T[0-9]{6}Z)-(daily|manual)\.zip$`)

const (
	keepDays   = 14
	keepMonths = 6
)

// BackupsToRemove is gen 1's keep rule (07): of the daily backups of one environment
// the newest of each of the 14 most recent days that have one stays, and of each of
// the 6 most recent months; the rest are let go. Made by hand, of another environment
// or with a name it doesn't know: never touched. The days are Sofia's.
func BackupsToRemove(newest string, stored []string) []string {
	mine := BackupName.FindStringSubmatch(newest)
	if mine == nil {
		return []string{}
	}
	names := slices.Clone(stored)
	slices.Sort(names) // by their moment, inside one environment
	slices.Reverse(names)
	days, months := map[calendar.Date]bool{}, map[string]bool{}
	remove := []string{}
	for _, name := range slices.Compact(names) {
		m := BackupName.FindStringSubmatch(name)
		if m == nil || m[1] != mine[1] || m[3] != "daily" {
			continue
		}
		t, err := time.Parse("20060102T150405Z", m[2])
		if err != nil {
			continue
		}
		day := calendar.InSofia(t)
		month := day.MonthKey()
		keep := name == newest
		if !days[day] && len(days) < keepDays {
			days[day], keep = true, true
		}
		if !months[month] && len(months) < keepMonths {
			months[month], keep = true, true
		}
		if !keep {
			remove = append(remove, name)
		}
	}
	return remove
}

// BackupRunWords is a backup's report as ops.job_run keeps it: counts only.
func BackupRunWords(kind string, tables, rows, files, removed int) string {
	words := kind + ": " + whole(tables) + " tables, " + whole(rows) + " rows, " + whole(files) + " files named"
	if removed > 0 {
		words += "; " + whole(removed) + " older let go"
	}
	return words
}
