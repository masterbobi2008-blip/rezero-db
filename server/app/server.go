package app

import (
	"context"
	"errors"
	"time"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/buildinfo"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/oplog"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// server implements the contract's routes (api.StrictServerInterface).
type server struct{}

var _ api.StrictServerInterface = server{}

// now is the clock (tests set it).
var now = time.Now

// GetHealth says whether the API is up and its database ready (REL-3).
// Public for good; it sends no data, only version, commit, region and the
// database's migration number.
func (server) GetHealth(ctx context.Context, _ api.GetHealthRequestObject) (api.GetHealthResponseObject, error) {
	info := buildinfo.Current()
	h := api.Health{
		Status:   api.HealthStatusOk,
		Version:  info.Version,
		Commit:   info.Commit,
		Region:   info.Region,
		Database: checkDatabaseHealth(ctx),
	}
	if h.Database.Status == api.DatabaseHealthStatusOk {
		return api.GetHealth200JSONResponse(h), nil
	}
	h.Status = api.HealthStatusUnhealthy
	return api.GetHealth503JSONResponse(h), nil
}

// checkDatabaseHealth reads the database's migration. A sleeping Neon branch
// takes a few seconds to wake (the golden page allows 25). A database ahead
// of this code is fine: after a rollback the previous version runs on it
// (phase 8: migrations only add).
func checkDatabaseHealth(ctx context.Context) api.DatabaseHealth {
	pool, err := database.Pool()
	if errors.Is(err, database.ErrNotConfigured) {
		return api.DatabaseHealth{Status: api.DatabaseHealthStatusNotConfigured}
	}
	if err == nil {
		ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
		defer cancel()
		var v int64
		if v, err = database.Migrated(ctx, pool); err == nil {
			if v < database.Migration {
				return api.DatabaseHealth{Status: api.DatabaseHealthStatusBehind, Migration: v}
			}
			return api.DatabaseHealth{Status: api.DatabaseHealthStatusOk, Migration: v}
		}
	}
	// The database can't take a log line now: Vercel's own log gets it.
	oplog.Print(oplog.Line{Level: oplog.Warning, Event: "health.database_unreachable",
		Cause: oplog.Cause(oplog.Coded("health.read_migration", err))}, "unreachable")
	return api.DatabaseHealth{Status: api.DatabaseHealthStatusUnreachable}
}

// CheckForm checks a made-up form (phase 8): a demonstration of field
// errors and decimals as text. It reads and writes no data; an invalid form
// writes one log line, with the failed fields' names only.
func (server) CheckForm(ctx context.Context, req api.CheckFormRequestObject) (api.CheckFormResponseObject, error) {
	f := req.Body
	var c checker
	date := c.date("date", f.Date)
	if !date.IsZero() && date.After(calendar.InSofia(now())) {
		c.add("date", "after_today", "The date can't be after today (in Sofia).")
	}
	if f.Pages < 1 || f.Pages > 9999 {
		c.add("pages", "out_of_range", "Pages must be between 1 and 9999.")
	}
	score, ok := c.decimal("score", f.Score)
	if ok {
		switch {
		case score.LessThan(decimal.Zero) || score.GreaterThan(decimal.NewFromInt(10)):
			c.add("score", "out_of_range", "The score must be between 0 and 10.")
		case !rounding.Round(score, 3).Equal(score):
			c.add("score", "too_precise", "Use at most three decimals.")
		}
	}
	if len(c.errs) > 0 {
		return api.CheckForm422ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse: api.ProblemApplicationProblemPlusJSONResponse(fieldProblems(ctx, c.errs)),
		}, nil
	}
	return api.CheckForm200JSONResponse{
		Date: f.Date, Pages: f.Pages, Score: f.Score,
		ScoreShown: rounding.Fixed(score, 2), // 5.075 shows 5.08 (D7 R2)
	}, nil
}

// checker collects every field error of a form, so the answer names them
// all at once (D8; FRM-3's error summary).
type checker struct{ errs []api.FieldError }

func (c *checker) add(field, code, message string) {
	c.errs = append(c.errs, api.FieldError{Field: field, Code: code, Message: message})
}

// date reports a required date's problem, or returns it.
func (c *checker) date(field string, d wire.Date) calendar.Date {
	switch d.Problem() {
	case wire.OK:
		return d.Value()
	case wire.Missing:
		c.add(field, "missing", "Fill this in.")
	case wire.NotText:
		c.add(field, "not_text", `Write the date as text, such as "2026-11-28".`)
	default:
		c.add(field, "not_date", `Write a real date as "2026-11-28".`)
	}
	return calendar.Date{}
}

// decimal reports a required decimal's problem, or returns it.
func (c *checker) decimal(field string, d wire.Decimal) (decimal.Decimal, bool) {
	switch d.Problem() {
	case wire.OK:
		return d.Value(), true
	case wire.Missing:
		c.add(field, "missing", "Fill this in.")
	case wire.NotText:
		c.add(field, "not_text", `Write it as text, such as "5.075": a number without quotes may lose digits.`)
	default:
		c.add(field, "not_decimal", `Write a decimal such as "5.075", with a point and no comma.`)
	}
	return decimal.Decimal{}, false
}
