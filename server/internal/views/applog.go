package views

import (
	"strings"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The log page (phase 68, docs/design/settings-picks.md, "The log"). A stored
// line holds IDs and codes only (D13 O2), and every word shown comes from the
// lists below: nothing of a line but its time, its error ID and, for an event
// this file doesn't know, the event's own code is ever sent as it is.

const (
	// AppLogRead is how many stored lines the page looks through.
	AppLogRead = 5000
	// appLogLines is how many lines one answer holds.
	appLogLines = 300
)

// LogLine is one stored line of ops.log.
type LogLine struct {
	ID, Event, Method, Route, Cause, ErrorID string
	At                                       time.Time
	Problem                                  bool // a warning or an error
}

// eventWords are the words of one event. What is empty for a request: its
// route says where it happened. An empty part is left out of the details.
type eventWords struct{ what, result, why, after string }

const nothingSaved = "Nothing was saved."

var logEvents = map[string]eventWords{
	"auth.signed_in":              {what: "Signed in", result: "Done"},
	"auth.signed_out":             {what: "Signed out", result: "Done"},
	"auth.signed_out_everywhere":  {what: "Signed out on every device", result: "Done"},
	"auth.sign_in_failed":         {what: "Sign-in", result: "The name or the passphrase was wrong"},
	"auth.slowed":                 {what: "Sign-in", result: "Too many tries, so it had to wait"},
	"trash.purged":                {what: "Trash", result: "Sessions deleted more than 30 days ago are gone for good"},
	"request.failed":              {result: "The app couldn’t answer"},
	"request.invalid":             {result: "Something typed didn’t fit", why: "A field was empty or held something the app doesn’t take.", after: nothingSaved + " The page showed what to change."},
	"request.too_large":           {result: "Too much at once", why: "What was sent is larger than the app takes.", after: nothingSaved},
	"request.unreadable":          {result: "The app couldn’t read what was sent", why: "The page or the address was not one the app made, or the tab was older than the app.", after: nothingSaved},
	"save.changed_elsewhere":      {result: "Changed on another device", why: "The page was open while another device saved something newer.", after: "Nothing was overwritten. The page said so."},
	"save.op_reused":              {result: "The same save came twice", why: "A save was sent again with something else in it.", after: "The first one counts. " + nothingSaved},
	"save.name_taken":             {result: "The name was taken", why: "Something else already has that name.", after: nothingSaved},
	"save.story_blocked":          {result: "It couldn’t be deleted", why: "The story has sessions, files or a place in the queue.", after: "The story stayed as it was."},
	"web.crash":                   {what: "A page", result: "The page stopped working", why: "A mistake in the app’s own code.", after: "The page showed a message with the error ID."},
	"sheet.pull_failed":           {what: "Pull from the sheet", result: "It couldn’t be read", why: "Google or the way there didn’t answer as it should.", after: "Nothing was changed, neither in the app nor in your sheet. You can press Pull again."},
	"backup.failed":               {what: "Backup", result: "The backup didn’t work", why: "The database, the store or the way there didn’t answer as it should.", after: "Your data and your older backups are safe. The app tries again the next night, or you press Back up now."},
	"backup.check_failed":         {what: "Check of a backup", result: "Something isn’t right with it", why: "The backup isn’t whole any more, or the check couldn’t read it.", after: "Your data are untouched. The Backups room says what was found."},
	"sheet.push_failed":           {what: "The Google Sheet", result: "It couldn’t be written", why: "Google or the way there didn’t answer as it should.", after: "The app’s own data are untouched. The next push writes everything again."},
	"health.database_unreachable": {what: "The app’s check of itself", result: "The database didn’t answer"},
}

// logPlaces say where a request happened, by its route's pattern; the first
// that fits wins.
var logPlaces = []struct{ prefix, name string }{
	{"/views/home", "Home"},
	{"/views/side-content", "Side content"},
	{"/views/rankings", "Rankings"},
	{"/views/journey", "Journey"},
	{"/views/stats", "Stats"},
	{"/views/characters", "Characters"},
	{"/views/locations", "Locations"},
	{"/views/camps", "Camps"},
	{"/views/settings", "Settings"},
	{"/views/spines", "Settings"},
	{"/settings", "Settings"},
	{"/app-log", "The log"},
	{"/sheet/pull", "Pull from the sheet"},
	{"/previews/sheet-pull", "Pull from the sheet"},
	{"/sheet", "The Google Sheet"},
	{"/backups", "Backups"},
	{"/export", "Download everything"},
	{"/jobs/export", "Download everything"},
	{"/views/guide", "How it’s calculated"},
	{"/views/rubric", "Rubric"},
	{"/rubric", "Rubric"},
	{"/previews/rubric", "Rubric"},
	{"/views/volumes/{number}/chapters", "Chapters"},
	{"/views/stories/{id}/chapters", "Chapters"},
	{"/previews/volumes", "Chapters"},
	{"/previews/stories", "Chapters"},
	{"/volumes/{number}/chapters", "Chapters"},
	{"/side-stories/{id}/chapters", "Chapters"},
	{"/volumes/{number}/spine", "The picture of a volume"},
	{"/volumes/{number}/cover", "The picture of a volume"},
	{"/views/volumes", "Volumes"},
	{"/volumes", "Volumes"},
	{"/side-stories/{id}/cover", "The cover of a story"},
	{"/side-stories/{id}/files", "The files of a story"},
	{"/media", "Covers and files"},
	{"/views/stories", "The page of a story"},
	{"/views/story-form", "Adding or changing a story"},
	{"/previews/story", "Adding or changing a story"},
	{"/previews/score", "Adding or changing a story"},
	{"/previews/library", "Adding or changing a story"},
	{"/side-stories/{id}/form", "Adding or changing a story"},
	{"/side-stories", "A story"},
	{"/views/log", "Log reading"},
	{"/previews/log", "Log reading"},
	{"/previews/pages", "Log reading"},
	{"/reading-sessions", "Log reading"},
	{"/views/daily-log", "Daily Log"},
	{"/views/queue", "Reading Queue"},
	{"/previews/queue", "Reading Queue"},
	{"/queue", "Reading Queue"},
	{"/previews/name", "Characters and locations"},
	{"/names", "Characters and locations"},
	{"/whats-new", "What’s new"},
	{"/session", "Signing in and out"},
	{"/crash-reports", "A page"},
}

// logPlace is where a request happened, in words.
func logPlace(route string) string {
	_, path, ok := strings.Cut(route, " ")
	if !ok {
		path = route
	}
	path = strings.TrimPrefix(path, "/api/v1")
	for _, p := range logPlaces {
		if strings.HasPrefix(path, p.prefix) {
			return p.name
		}
	}
	return "The app"
}

// logFailure is why a request failed, by the safe parts of its cause
// (oplog.Cause), and what the page did then.
func logFailure(l LogLine) (why, after string) {
	words := strings.Fields(l.Cause)
	has := func(word string) bool {
		for _, w := range words {
			if w == word {
				return true
			}
		}
		return false
	}
	switch {
	case has("timeout"):
		why = "The database took too long to answer."
	case has("db"):
		why = "The database refused what the app asked for."
	case has("no_database"):
		why = "The app has no database to ask."
	case has("canceled"):
		why = "The page was closed before the answer was ready."
	default:
		why = "A mistake in the app’s own code."
	}
	if l.Method == "GET" {
		return why, "The page showed a message with the error ID."
	}
	return why, "The page said that it didn’t work."
}

// logWords puts one line into words.
func logWords(l LogLine) eventWords {
	e, known := logEvents[l.Event]
	if !known {
		return eventWords{what: "Something happened", result: l.Event}
	}
	if e.what == "" {
		e.what = logPlace(l.Route)
	}
	switch {
	case l.Event == "request.failed":
		e.why, e.after = logFailure(l)
	case l.Event == "web.crash" && strings.HasSuffix(l.Cause, " stale"):
		e.why = "The tab was older than the app. Loading the page again helps."
	}
	return e
}

// AppLog is the log page's answer: the lines whose words hold every word of q
// (or whose error ID holds it), newest first, by the day in Sofia.
func AppLog(lines []LogLine, now time.Time, q string, problems bool) api.AppLog {
	out := api.AppLog{Days: []api.AppLogDay{}}
	today := calendar.InSofia(now)
	asked := strings.Fields(strings.ToLower(strings.ReplaceAll(q, "'", "’")))
	count := 0
	for _, l := range lines {
		if problems && !l.Problem {
			continue
		}
		w := logWords(l)
		text := strings.ToLower(strings.Join([]string{w.what, w.result, w.why, w.after, l.ErrorID, calendar.ClockInSofia(l.At)}, " "))
		if !holdsAll(text, asked) {
			continue
		}
		if count++; count > appLogLines {
			more := "Only the newest " + whole(appLogLines) + " lines are shown. Search to find an older one."
			out.More = &more
			break
		}
		day := calendar.InSofia(l.At)
		if n := len(out.Days); n == 0 || out.Days[n-1].Date.Value() != day {
			out.Days = append(out.Days, api.AppLogDay{Date: wire.NewDate(day), Name: logDay(day, today), Lines: []api.AppLogLine{}})
		}
		d := &out.Days[len(out.Days)-1]
		d.Lines = append(d.Lines, logLine(l, w))
	}
	return out
}

func holdsAll(text string, words []string) bool {
	for _, w := range words {
		if !strings.Contains(text, w) {
			return false
		}
	}
	return true
}

// logDay is a day's heading: "Today", "Yesterday", "Saturday, 12 Dec 2026".
func logDay(day, today calendar.Date) string {
	switch today.DaysSince(day) {
	case 0:
		return "Today"
	case 1:
		return "Yesterday"
	}
	return day.Weekday().String() + ", " + day.Display()
}

func logLine(l LogLine, w eventWords) api.AppLogLine {
	line := api.AppLogLine{
		Id: l.ID, Time: calendar.ClockInSofia(l.At), What: w.what, Result: w.result,
		Problem: l.Problem, Details: []api.PageFact{},
	}
	if l.ErrorID != "" {
		line.ErrorId = &l.ErrorID
	}
	if !l.Problem {
		return line
	}
	for _, f := range [][2]string{{"What", w.what + ". " + w.result + "."}, {"Why", w.why}, {"After that", w.after}, {"Error ID", l.ErrorID}} {
		if f[1] != "" {
			line.Details = append(line.Details, api.PageFact{Label: f[0], Value: f[1]})
		}
	}
	return line
}
