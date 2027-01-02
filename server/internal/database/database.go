// Package database connects the Go API to Postgres (Neon) and knows which
// areas and tables the migrations in db/migrations/ build (D6, phase 6).
//
// The connection string comes from the environment, never from a file in the
// repository: DATABASE_URL on Vercel (production's is in Vercel's settings,
// each preview's is given to its deployment by CI) and in the laptop's .env.
// Nothing here ever prints or logs it.
package database

import (
	"context"
	"errors"
	"fmt"
	"os"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// URLVariable is the environment variable that holds the connection string.
const URLVariable = "DATABASE_URL"

// Areas are the database's schemas, one per part (D6). sheet gets its
// tables in its own phase (69); auth's came in phase 12.
var Areas = []string{"core", "media", "ops", "sheet", "auth"}

// Table is one table the migrations build.
type Table struct {
	Area, Name string
	// Synced tables carry version, deleted_at and the change counter, kept by
	// the core.track_change trigger (D15).
	Synced bool
}

// FullName is "area.table".
func (t Table) FullName() string { return t.Area + "." + t.Name }

// Tables lists every table the migrations build, in the order they do.
// TestTablesMatchMigrations keeps this list and db/migrations/ in step.
var Tables = []Table{
	{"core", "arc", true},
	{"core", "story_period", true},
	{"core", "source_type", true},
	{"media", "file", false},
	{"core", "work", true},
	{"core", "main_volume", true},
	{"core", "publication", true},
	{"core", "entity", true},
	{"core", "entity_alias", true},
	{"core", "side_story", true},
	{"core", "work_entity", true},
	{"core", "work_attachment", true},
	{"core", "rubric_version", true},
	{"core", "rubric_component", true},
	{"core", "rating", true},
	{"core", "rating_value", true},
	{"core", "reading_session", true},
	{"core", "queue_entry", true},
	{"core", "chapter_map", true},
	{"core", "chapter_part", true},
	{"core", "settings", true},
	{"core", "change_log", false},
	{"core", "processed_ops", false},
	{"ops", "job_run", false},
	{"ops", "log", false},
	{"auth", "account", false},
	{"auth", "session", false},
	{"auth", "sign_in_try", false},
	{"auth", "service_key", false},
	{"core", "volume_spine", true},
	{"core", "library_story", false},
	{"core", "library_chapter", false},
	{"core", "library_pdf", false},
	{"core", "library_text", false},
	{"core", "rubric_item", true},
	{"sheet", "link", false},
	{"sheet", "seen_rating", false},
	{"sheet", "left_row", false},
	{"sheet", "to_link", false},
	{"ops", "backup", false},
	{"core", "ex_spine", true},
}

// Migration is the last migration this code expects: the highest number in
// db/migrations/ (TestMigrationMatchesFiles keeps them in step). The health
// check reports a database behind it as not ready; one ahead of it is fine,
// so the previous version still runs after a rollback (phase 8).
const Migration = 24

// ErrNotConfigured means DATABASE_URL isn't set (a deploy with no database).
var ErrNotConfigured = errors.New("no database configured")

// Open makes a connection pool for a connection string. Small on purpose:
// each serverless function instance serves one request at a time.
func Open(ctx context.Context, url string) (*pgxpool.Pool, error) { return OpenWith(ctx, url, nil) }

// OpenWith is Open, with a last look at the settings: the test that counts the
// trips to the database listens on the connection this way.
func OpenWith(ctx context.Context, url string, last func(*pgxpool.Config)) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		// Never wrap the parse error: it may quote the connection string.
		return nil, errors.New("the database connection string is not valid")
	}
	cfg.MaxConns = 2
	// Now and then a TLS handshake with Neon stalls for 15 seconds before the
	// server gives up (seen from the laptop in phase 6); pgx then tries the
	// next address, which works. Capping each attempt makes that cost 5
	// seconds instead of 15. A connection string's own connect_timeout wins.
	if cfg.ConnConfig.ConnectTimeout == 0 {
		cfg.ConnConfig.ConnectTimeout = 5 * time.Second
	}
	cfg.ConnConfig.DialFunc = inSmallPackets(cfg.ConnConfig.DialFunc)
	// Neon's pooled address runs PgBouncer in transaction mode: send each
	// query without a named prepared statement.
	cfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeExec
	if last != nil {
		last(cfg)
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("open the database pool: %w", err)
	}
	return pool, nil
}

// pool is the API's shared pool, made on first use and kept while the
// function instance stays warm.
var pool = sync.OnceValues(func() (*pgxpool.Pool, error) {
	url := os.Getenv(URLVariable)
	if url == "" {
		return nil, ErrNotConfigured
	}
	return Open(context.Background(), url)
})

// DB is what the API reads and writes through: the shared pool, or in the
// leak tests one test transaction (Override). Both run a query and begin a
// transaction.
type DB interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	Begin(ctx context.Context) (pgx.Tx, error)
	BeginTx(ctx context.Context, opts pgx.TxOptions) (pgx.Tx, error)
}

var _ DB = (*pgxpool.Pool)(nil)

// override, when set, is used instead of the shared pool (tests only).
var override DB

// Pool returns the API's shared pool, or ErrNotConfigured.
func Pool() (DB, error) {
	if override != nil {
		return override, nil
	}
	p, err := pool()
	if err != nil {
		return nil, err
	}
	return p, nil
}

// Override makes Pool return db until restore is called. The leak tests
// (phase 10) run the real handlers inside a test transaction this way, so
// every request reads and writes made-up rows that are rolled back. Never
// called outside tests.
func Override(db DB) (restore func()) {
	old := override
	override = db
	return func() { override = old }
}

// InTx is a test transaction used as a DB: a transaction begun inside it is
// a savepoint (Postgres has no nested transactions), so a save's commit or
// rollback stays inside the test's own transaction. Transaction options
// (read-only, isolation) can't apply to a savepoint and are ignored.
type InTx struct{ pgx.Tx }

// BeginTx begins a savepoint.
func (t InTx) BeginTx(ctx context.Context, _ pgx.TxOptions) (pgx.Tx, error) { return t.Begin(ctx) }
