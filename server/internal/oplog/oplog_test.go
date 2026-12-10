package oplog

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// The table's own check (migration 00011).
var idPattern = regexp.MustCompile(`^E-[2-9A-HJKMNP-Z]{6}$`)

func TestErrorIDsLookLikeGen1s(t *testing.T) {
	// No "never twice" check: 5000 draws from 887 million clash about 1.4%
	// of the time (the birthday problem). The table's unique key and
	// write's retry handle a real clash.
	chars := map[rune]bool{}
	for range 5000 {
		id := NewErrorID()
		if !idPattern.MatchString(id) {
			t.Fatalf("%q isn't E- and six characters without 0, O, 1, I or L", id)
		}
		for _, c := range id[2:] {
			chars[c] = true
		}
	}
	if len(chars) != len(idAlphabet) {
		t.Errorf("5000 IDs used %d characters, want all %d", len(chars), len(idAlphabet))
	}
}

// TestCauseNeverQuotesAValue: a database error's text can hold the value
// that broke it (D8); the cause keeps only codes.
func TestCauseNeverQuotesAValue(t *testing.T) {
	pg := &pgconn.PgError{
		Code: "23505", ConstraintName: "entity_name_unique",
		Message: `duplicate key value violates unique constraint "entity_name_unique"`,
		Detail:  "Key (lower(name))=(made-up name CANARY#1) already exists.",
	}
	for _, tc := range []struct {
		err  error
		want string
	}{
		{fmt.Errorf("save a story: %w", pg), "internal db 23505 entity_name_unique"},
		{Coded("story.save", fmt.Errorf("wrapped: %w", pg)), "story.save db 23505 entity_name_unique"},
		{Coded("health.read_migration", context.DeadlineExceeded), "health.read_migration timeout"},
		{errors.New("the text of made-up name CANARY#2"), "internal"},
		{nil, ""},
	} {
		if got := Cause(tc.err); got != tc.want {
			t.Errorf("Cause = %q, want %q", got, tc.want)
		}
	}
}

func TestPrintHoldsCodesOnly(t *testing.T) {
	var buf bytes.Buffer
	out = &buf
	t.Cleanup(func() { out = os.Stderr })
	Print(Line{Level: Warning, Event: "request.invalid", ErrorID: "E-ABC234", Method: "POST",
		Route: "POST /api/v1/dev/form-check", Status: 422, Fields: []string{"score"}}, "")
	want := `{"level":"warning","event":"request.invalid","errorId":"E-ABC234","method":"POST",` +
		`"route":"POST /api/v1/dev/form-check","status":422,"fields":["score"]}`
	if got := strings.TrimSpace(buf.String()); got != want {
		t.Errorf("printed\n%s\nwant\n%s", got, want)
	}
}

// TestRecordWithoutADatabase: the line still reaches Vercel's log, with why
// it missed the table, and the caller still gets its ID.
func TestRecordWithoutADatabase(t *testing.T) {
	if os.Getenv(database.URLVariable) != "" {
		t.Skip("DATABASE_URL is set")
	}
	var buf bytes.Buffer
	out = &buf
	t.Cleanup(func() { out = os.Stderr })
	id := Record(context.Background(), Line{Level: Error, Event: "request.failed", Status: 500, Cause: "panic"})
	if !idPattern.MatchString(id) {
		t.Fatalf("Record gave %q", id)
	}
	if got := buf.String(); !strings.Contains(got, id) || !strings.Contains(got, `"notInLogTable":"internal no_database"`) {
		t.Errorf("printed %s", got)
	}
}

// TestWriteAsTheAPI writes a line through the API's own login (needs
// TEST_DATABASE_URL, like the database package's tests) and reads it back by
// its error ID.
func TestWriteAsTheAPI(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		if os.Getenv("REQUIRE_DATABASE") == "1" {
			t.Fatal("TEST_DATABASE_URL is not set")
		}
		t.Skip("no test database (set TEST_DATABASE_URL)")
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	pool, err := database.Open(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	for _, s := range []string{`GRANT ` + database.APILogin + ` TO current_user`, `SET LOCAL ROLE ` + database.APILogin} {
		if _, err := tx.Exec(ctx, s); err != nil {
			t.Fatal(err)
		}
	}
	line := Line{Level: Error, Event: "request.failed", ErrorID: NewErrorID(), Method: "GET",
		Route: "GET /api/v1/health", Status: 500, Cause: "panic"}
	if err := write(ctx, tx, &line); err != nil {
		t.Fatalf("write: %v", err)
	}
	got, err := store.New(tx).FindLog(ctx, &line.ErrorID)
	if err != nil {
		t.Fatalf("find %s: %v", line.ErrorID, err)
	}
	if got.Level != "error" || *got.Cause != "panic" || *got.Route != line.Route || got.Version == "" {
		t.Errorf("read back %+v", got)
	}
	// The same ID again: write picks a fresh one rather than fail.
	again := line
	if err := write(ctx, tx, &again); err != nil {
		t.Fatalf("second write: %v", err)
	}
	if again.ErrorID == line.ErrorID {
		t.Error("a clashing error ID was kept")
	}
}
