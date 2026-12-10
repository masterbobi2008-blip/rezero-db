package database

import (
	"context"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

func ptr[T any](v T) *T { return &v }

// aLine is a made-up warning line, as the API writes it.
func aLine(errorID string) store.WriteLogParams {
	return store.WriteLogParams{
		Level: "warning", Event: "request.invalid", ErrorID: ptr(errorID),
		Method: ptr("POST"), Route: ptr("POST /api/v1/dev/form-check"), Status: ptr(int16(422)),
		Fields: []string{"pages", "score"}, Version: "0.8", GitCommit: "local", Region: "local",
	}
}

// TestTheAPIWritesTheLog: rezero_api writes a line and finds it again by its
// error ID; writing also clears lines older than 30 days (phase 8, 4a).
func TestTheAPIWritesTheLog(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	inTx(t, pool, func(tx pgx.Tx) {
		exec(t, tx, `INSERT INTO ops.log (logged_at, level, event, version, git_commit, region)
			VALUES (now() - interval '31 days', 'info', 'made_up.old', '0.8', 'local', 'local'),
			       (now() - interval '29 days', 'info', 'made_up.recent', '0.8', 'local', 'local')`)
		asLogin(t, tx, APILogin)
		q := store.New(tx)
		if _, err := q.WriteLog(ctx, aLine("E-ABC234")); err != nil {
			t.Fatalf("write a line: %v", err)
		}
		line, err := q.FindLog(ctx, ptr("E-ABC234"))
		if err != nil {
			t.Fatalf("find the line: %v", err)
		}
		if line.Level != "warning" || *line.Status != 422 || len(line.Fields) != 2 {
			t.Errorf("unexpected line %+v", line)
		}
		var old, recent int
		if err := tx.QueryRow(ctx, `SELECT count(*) FILTER (WHERE event = 'made_up.old'),
			count(*) FILTER (WHERE event = 'made_up.recent') FROM ops.log`).Scan(&old, &recent); err != nil {
			t.Fatal(err)
		}
		if old != 0 || recent != 1 {
			t.Errorf("after a write: %d lines older than 30 days (want 0), %d recent (want 1)", old, recent)
		}
		// The health check reads goose's record as the API's login.
		if v, err := Migrated(ctx, tx); err != nil || v != Migration {
			t.Errorf("Migrated = %d, %v; want %d", v, err, Migration)
		}
	})
}

// TestTheLogRefusesBadLines: the database's own checks on a log line.
func TestTheLogRefusesBadLines(t *testing.T) {
	pool := testPool(t)
	inTx(t, pool, func(tx pgx.Tx) {
		cols := `(level, event, error_id, version, git_commit, region)`
		for _, bad := range []string{
			`('error', 'request.failed', NULL, '0.8', 'l', 'l')`,          // an error needs its ID
			`('warning', 'request.invalid', 'E-ABC10L', '0.8', 'l', 'l')`, // 0, 1 and L aren't in IDs
			`('warning', 'request.invalid', 'E-abc234', '0.8', 'l', 'l')`, // capitals only
			`('warning', 'Request Invalid', NULL, '0.8', 'l', 'l')`,       // events are codes
			`('notice', 'request.invalid', NULL, '0.8', 'l', 'l')`,        // three levels only
		} {
			refused(t, tx, check, `INSERT INTO ops.log `+cols+` VALUES `+bad)
		}
		exec(t, tx, `INSERT INTO ops.log `+cols+` VALUES ('warning', 'request.invalid', 'E-XYZ789', '0.8', 'l', 'l')`)
		refused(t, tx, unique, `INSERT INTO ops.log `+cols+` VALUES ('warning', 'request.invalid', 'E-XYZ789', '0.8', 'l', 'l')`)
	})
}
