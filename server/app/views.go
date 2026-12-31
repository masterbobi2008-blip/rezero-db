package app

import (
	"context"
	"errors"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// Phase 9's routes: the first views, the previews and the first saves
// (D8 A2). Every view is built through the reveal rules (internal/views).
// A missing, deleted or malformed item answers the same plain "not found"
// (errNotFound, written by failedRequest).

// dbTimeout allows a sleeping Neon branch to wake (the golden page allows 25
// seconds, the health check 20).
const dbTimeout = 20 * time.Second

// built works the data out for now. The pictures' addresses in its answers are
// good for the session that asked (views.SignPictures); a service has none.
func built(ctx context.Context, d *views.Data) *views.World {
	at := now()
	w := views.Build(d, at)
	if req := requestFrom(ctx); req.session != nil {
		w.SignPictures(req.session.PictureKey, req.token, at)
	}
	return w
}

// world loads everything and works it out for now.
func world(ctx context.Context) (*views.World, error) {
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("views.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	d, err := views.Load(ctx, pool)
	if err != nil {
		return nil, err
	}
	return built(ctx, d), nil
}

// GetHomeView is Home (phase 9).
func (server) GetHomeView(ctx context.Context, _ api.GetHomeViewRequestObject) (api.GetHomeViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetHomeView200JSONResponse(w.Home()), nil
}

// GetSideContentView is the side content list (phase 9).
func (server) GetSideContentView(ctx context.Context, _ api.GetSideContentViewRequestObject) (api.GetSideContentViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetSideContentView200JSONResponse(w.SideContent()), nil
}

// GetRankingsView is the scored stories in rank order (phase 41).
func (server) GetRankingsView(ctx context.Context, _ api.GetRankingsViewRequestObject) (api.GetRankingsViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetRankingsView200JSONResponse(w.Rankings()), nil
}

// GetStoryView is one story's page (phase 9).
func (server) GetStoryView(ctx context.Context, req api.GetStoryViewRequestObject) (api.GetStoryViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	v, err := w.Story(req.Id)
	if err != nil {
		return nil, err
	}
	return api.GetStoryView200JSONResponse(v), nil
}

// PreviewScore is the live score line (phase 9). It reads only the rubric
// versions; half-typed values come back as problems (pick 4a).
func (server) PreviewScore(ctx context.Context, req api.PreviewScoreRequestObject) (api.PreviewScoreResponseObject, error) {
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("views.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	rubrics, err := views.LoadRubrics(ctx, pool)
	if err != nil {
		return nil, err
	}
	return api.PreviewScore200JSONResponse(views.ScorePreview(rubrics, *req.Body)), nil
}

// PreviewPages is the live "pages after this" line (phase 9).
func (server) PreviewPages(ctx context.Context, req api.PreviewPagesRequestObject) (api.PreviewPagesResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	p, err := w.PagesPreview(*req.Body)
	if err != nil {
		return nil, err
	}
	return api.PreviewPages200JSONResponse(p), nil
}

// --- Saves ------------------------------------------------------------------

// typeChangedElsewhere is the problem of a save whose row changed since the
// page read it (FRM-5).
const typeChangedElsewhere = "urn:rezero-db:problem:changed-elsewhere"

// changedElsewhere is the 409's common part, with its error ID and log
// line (only the route and the code, never a value).
func changedElsewhere(ctx context.Context, version int) api.ChangedElsewhere {
	p := logged(ctx, api.Problem{
		Type: typeChangedElsewhere, Title: "This was changed elsewhere.", Status: 409,
		Detail: ptr("A newer version was saved on another device. Reload to see it, or save again to overwrite it."),
	}, oplog.Warning, "save.changed_elsewhere", "", nil)
	return api.ChangedElsewhere{
		Type: p.Type, Title: p.Title, Status: p.Status, Detail: p.Detail, ErrorId: p.ErrorId, CurrentVersion: version,
	}
}

func ptr[T any](v T) *T { return &v }

// GetSettings reads the settings phase 9 can change, with their version.
func (server) GetSettings(ctx context.Context, _ api.GetSettingsRequestObject) (api.GetSettingsResponseObject, error) {
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("settings.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	s, err := store.New(pool).GetSettings(ctx)
	if err != nil {
		return nil, oplog.Coded("settings.read", err)
	}
	pace, ok, err := store.Decimal(s.PlanningPace)
	if err != nil {
		return nil, oplog.Coded("settings.pace", err)
	}
	return api.GetSettings200JSONResponse(settingsView(int(s.Version), decimal.NullDecimal{Decimal: pace, Valid: ok}, s.ListDensity, s.ShowAllCovers, int(s.EnglishVolumesReleased))), nil
}

// ChangeSettings saves the planning pace, the list density (phase 9) and
// whether every cover shows (phase 39). That last one turns the cover rule
// off for covers and spines only; reveal keeps every title and name hidden.
// The volumes out in English (phase 68) never go below the one being read.
func (server) ChangeSettings(ctx context.Context, req api.ChangeSettingsRequestObject) (api.ChangeSettingsResponseObject, error) {
	b := req.Body
	var c checker
	c.baseVersion(b.BaseVersion)
	change := saves.SettingsChange{Base: b.BaseVersion, PaceSent: b.PlanningPace.Sent()}
	if b.PlanningPace.Sent() && !b.PlanningPace.Null() {
		if x, ok := c.decimal("planningPace", b.PlanningPace); ok {
			switch {
			case x.LessThan(rounding.MustParse("0.1")) || x.GreaterThan(rounding.MustParse("999.9")):
				c.add("planningPace", "out_of_range", "The pace must be between 0.1 and 999.9 pages a day.")
			case !rounding.Round(x, 1).Equal(x):
				c.add("planningPace", "too_precise", "Use at most one decimal.")
			default:
				change.Pace = decimal.NewNullDecimal(x)
			}
		}
	}
	if b.ListDensity != nil {
		if !b.ListDensity.Valid() {
			c.add("listDensity", "out_of_range", "Use comfortable or compact.")
		}
		change.Density = ptr(string(*b.ListDensity))
	}
	change.Covers = b.ShowAllCovers
	if b.EnglishVolumes != nil {
		if n := *b.EnglishVolumes; n < 1 || n > views.EnglishMost {
			c.add("englishVolumes", "out_of_range", "Use a number from 1 to 46.")
		}
		change.English = b.EnglishVolumes
	}
	if len(c.errs) > 0 {
		return api.ChangeSettings422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("settings.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	var saved saves.SettingsNow
	err = saves.Run(ctx, pool, func(ctx context.Context, s *saves.Save) error {
		var err error
		if saved, err = saves.ChangeSettings(ctx, s, change); err != nil || change.English == nil {
			return err
		}
		// Read after the change, under its lock: nothing is saved when it's too low.
		w, err := formWorld(ctx, s)
		if err != nil {
			return err
		}
		return w.CheckEnglishVolumes(*change.English)
	})
	var wrong *views.Refused
	if errors.As(err, &wrong) {
		return api.ChangeSettings422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, wrong.Problems)),
		}, nil
	}
	current := settingsView(saved.Version, saved.Pace, saved.Density, saved.Covers, saved.English)
	var conflict *saves.ChangedElsewhere
	if errors.As(err, &conflict) {
		ce := changedElsewhere(ctx, conflict.Version)
		return api.ChangeSettings409ApplicationProblemPlusJSONResponse{
			Type: ce.Type, Title: ce.Title, Status: ce.Status, Detail: ce.Detail, ErrorId: ce.ErrorId,
			CurrentVersion: ce.CurrentVersion, Current: current,
		}, nil
	}
	if err != nil {
		return nil, err
	}
	return api.ChangeSettings200JSONResponse(current), nil
}

// GetSettingsView is the Settings page's account settings (phase 68).
func (server) GetSettingsView(ctx context.Context, _ api.GetSettingsViewRequestObject) (api.GetSettingsViewResponseObject, error) {
	w, err := world(ctx)
	if err != nil {
		return nil, err
	}
	return api.GetSettingsView200JSONResponse(w.Settings()), nil
}

func settingsView(version int, pace decimal.NullDecimal, density string, covers bool, english int) api.Settings {
	out := api.Settings{Version: version, ListDensity: api.ListDensity(density), ShowAllCovers: covers, EnglishVolumes: english}
	if pace.Valid {
		x := wire.NewDecimal(pace.Decimal)
		out.PlanningPace = &x
	}
	return out
}

// uuidText is an ID's shape. Anything else is "not found" before it can
// reach the database (where it would be an error, not a missing row).
var uuidText = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// noteLength is the most characters a note takes.
const noteLength = 2000

// ChangeSideStory saves a story's focus note and rating note (phase 9; the
// full editor is phase 36).
func (server) ChangeSideStory(ctx context.Context, req api.ChangeSideStoryRequestObject) (api.ChangeSideStoryResponseObject, error) {
	if !uuidText.MatchString(req.Id) {
		return nil, views.ErrNotFound
	}
	b := req.Body
	var c checker
	c.baseVersion(b.BaseVersion)
	focus := c.note("focusNote", b.FocusNote)
	rating := c.note("ratingNote", b.RatingNote)
	if len(c.errs) > 0 {
		return api.ChangeSideStory422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}

	pool, err := database.Pool()
	if err != nil {
		return nil, oplog.Coded("story.pool", err)
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	var saved saves.NotesNow
	err = saves.Run(ctx, pool, func(ctx context.Context, s *saves.Save) error {
		var err error
		saved, err = saves.ChangeStoryNotes(ctx, s, req.Id, saves.NotesChange{
			Base: b.BaseVersion, FocusSent: b.FocusNote.Sent(), RatingSent: b.RatingNote.Sent(),
			FocusNote: focus, RatingNote: rating,
		})
		return err
	})
	current := notesView(saved.Work, saved.Version, saved.FocusNote, saved.RatingNote)
	var conflict *saves.ChangedElsewhere
	if errors.As(err, &conflict) {
		ce := changedElsewhere(ctx, conflict.Version)
		return api.ChangeSideStory409ApplicationProblemPlusJSONResponse{
			Type: ce.Type, Title: ce.Title, Status: ce.Status, Detail: ce.Detail, ErrorId: ce.ErrorId,
			CurrentVersion: ce.CurrentVersion, Current: current,
		}, nil
	}
	if err != nil {
		return nil, err
	}
	return api.ChangeSideStory200JSONResponse(current), nil
}

func notesView(id string, version int, focus, rating *string) api.StoryNotes {
	return api.StoryNotes{Id: id, Version: version, FocusNote: focus, RatingNote: rating}
}

// baseVersion reports a save without the version its page started from
// (versions start at 1).
func (c *checker) baseVersion(v int) {
	if v < 1 {
		c.add("baseVersion", "missing", "Send the version the page started from.")
	}
}

// note checks a note sent to be saved: text, or null or "" to clear it (nil).
func (c *checker) note(field string, t wire.Text) *string {
	if !t.Sent() || t.Null() {
		return nil
	}
	if t.Problem() != wire.OK {
		c.add(field, "not_text", "Send text, in quotes, or null to clear it.")
		return nil
	}
	if strings.ContainsRune(t.Value(), 0) {
		// Postgres can't store a zero byte inside text (phase 10: found by
		// Schemathesis, which answered 500 before).
		c.add(field, "not_text", "This text holds a character that can't be stored (a zero byte): remove it.")
		return nil
	}
	if utf8.RuneCountInString(t.Value()) > noteLength {
		c.add(field, "too_long", "Keep it to 2000 characters.")
		return nil
	}
	if t.Value() == "" {
		return nil
	}
	s := t.Value()
	return &s
}
