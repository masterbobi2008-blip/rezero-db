package database

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/store"
)

// Report says which of the expected areas and tables a database has, for
// the golden-check page (phase 6). It holds structure only: names of areas
// and tables, never a row.
type Report struct {
	Areas  []Present
	Tables []Present
	// Migration is the last migration applied (goose's version), 0 if none.
	Migration int64
	// Seeds are the seeded rows' counts (phase 7), empty before the seed
	// migrations have run.
	Seeds []Count
	// Login is the database login this deploy signs in as, and Walls what
	// that login may and may not do (phase 7).
	Login string
	Walls []Present
}

// Count is one seeded table's row count, against the count the seeds make.
type Count struct {
	Name      string
	Want, Got int64
}

// OK is true when the count is the seeds' count.
func (c Count) OK() bool { return c.Want == c.Got }

// Present is one expected area or table, and whether the database has it.
type Present struct {
	Name string
	OK   bool
}

// Counts returns how many areas and tables are present, out of how many.
func (r Report) Counts() (areas, areasTotal, tables, tablesTotal int) {
	for _, a := range r.Areas {
		if a.OK {
			areas++
		}
	}
	for _, t := range r.Tables {
		if t.OK {
			tables++
		}
	}
	return areas, len(r.Areas), tables, len(r.Tables)
}

// AllPresent is true when every area and table is there, every seed count
// is right and every wall holds.
func (r Report) AllPresent() bool {
	a, at, t, tt := r.Counts()
	if a != at || t != tt || len(r.Seeds) == 0 {
		return false
	}
	for _, c := range r.Seeds {
		if !c.OK() {
			return false
		}
	}
	for _, w := range r.Walls {
		if !w.OK {
			return false
		}
	}
	return true
}

// Inspect reads the database's catalogue and compares it with Areas and
// Tables; from migration 8 it also checks the login's rights, and from
// migration 10 it counts the seeds.
func Inspect(ctx context.Context, pool *pgxpool.Pool) (Report, error) {
	var report Report

	schemas := map[string]bool{}
	rows, err := pool.Query(ctx, `SELECT nspname FROM pg_namespace WHERE nspname = ANY($1)`, Areas)
	if err != nil {
		return report, fmt.Errorf("list the areas: %w", err)
	}
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return report, fmt.Errorf("read an area: %w", err)
		}
		schemas[name] = true
	}
	if err := rows.Err(); err != nil {
		return report, fmt.Errorf("list the areas: %w", err)
	}
	for _, a := range Areas {
		report.Areas = append(report.Areas, Present{a, schemas[a]})
	}

	tables := map[string]bool{}
	rows, err = pool.Query(ctx, `
		SELECT n.nspname || '.' || c.relname
		  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
		 WHERE c.relkind = 'r' AND n.nspname = ANY($1)`, Areas)
	if err != nil {
		return report, fmt.Errorf("list the tables: %w", err)
	}
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return report, fmt.Errorf("read a table: %w", err)
		}
		tables[name] = true
	}
	if err := rows.Err(); err != nil {
		return report, fmt.Errorf("list the tables: %w", err)
	}
	for _, t := range Tables {
		report.Tables = append(report.Tables, Present{t.FullName(), tables[t.FullName()]})
	}

	if report.Migration, err = Migrated(ctx, pool); err != nil {
		return report, err
	}
	if report.Migration >= 10 {
		if report.Seeds, err = seedCounts(ctx, pool); err != nil {
			return report, err
		}
	}
	if report.Migration >= 8 {
		if report.Login, report.Walls, err = walls(ctx, pool); err != nil {
			return report, err
		}
	}
	return report, nil
}

// Migrated returns the last migration applied to a database (goose's own
// record, public.goose_db_version), or 0 if it was never migrated.
// rezero_api may read that record (migration 00008).
func Migrated(ctx context.Context, db store.DBTX) (int64, error) {
	var migrated bool
	if err := db.QueryRow(ctx, `SELECT to_regclass('public.goose_db_version') IS NOT NULL`).Scan(&migrated); err != nil {
		return 0, fmt.Errorf("look for the migration record: %w", err)
	}
	if !migrated {
		return 0, nil
	}
	var v int64
	if err := db.QueryRow(ctx, `SELECT coalesce(max(version_id), 0) FROM public.goose_db_version`).Scan(&v); err != nil {
		return 0, fmt.Errorf("read the migration version: %w", err)
	}
	return v, nil
}

// APILogin is the database login the Go API signs in as (migration 00008).
const APILogin = "rezero_api"

// seedCounts counts the seeded rows (counts only, never a name).
func seedCounts(ctx context.Context, db store.DBTX) ([]Count, error) {
	c, err := store.New(db).SeedCounts(ctx)
	if err != nil {
		return nil, fmt.Errorf("count the seeds: %w", err)
	}
	return []Count{
		{"arcs", 10, c.Arcs},
		{"story periods", 15, c.StoryPeriods},
		{"source types", 13, c.SourceTypes},
		{"volumes", 46, c.Volumes},
		{"volume books", 46, c.VolumeBooks},
		{"rubric versions", 2, c.RubricVersions},
		{"rubric components", 7, c.RubricComponents},
		{"camps", 5, c.Camps},
		{"settings rows", 1, c.SettingsRows},
	}, nil
}

// walls asks Postgres what this deploy's login may do: it should be the
// API's own login, able to read and write its areas and nothing more
// (phase 7, option A).
func walls(ctx context.Context, db store.DBTX) (string, []Present, error) {
	var (
		login                                   string
		core, ops, fileDetails                  bool
		media, storageKey, createCore, createDB bool
		owner                                   bool
	)
	err := db.QueryRow(ctx, `
		SELECT current_user,
		       has_table_privilege('core.work', 'INSERT') AND has_table_privilege('core.work', 'UPDATE'),
		       has_table_privilege('ops.job_run', 'INSERT'),
		       has_column_privilege('media.file', 'original_name', 'SELECT'),
		       has_table_privilege('media.file', 'INSERT') OR has_table_privilege('media.file', 'UPDATE')
		           OR has_table_privilege('media.file', 'DELETE'),
		       has_column_privilege('media.file', 'storage_key', 'SELECT'),
		       has_schema_privilege('core', 'CREATE'),
		       has_database_privilege(current_database(), 'CREATE'),
		       EXISTS (SELECT FROM pg_class c WHERE c.oid = 'core.work'::regclass
		                  AND pg_has_role(current_user, c.relowner, 'USAGE'))`).
		Scan(&login, &core, &ops, &fileDetails, &media, &storageKey, &createCore, &createDB, &owner)
	if err != nil {
		return "", nil, fmt.Errorf("check the login's rights: %w", err)
	}
	return login, []Present{
		{"signs in as the API's own login (" + APILogin + ")", login == APILogin},
		{"reads and writes core and ops", core && ops},
		{"reads a file's details, not its storage key", fileDetails && !storageKey},
		{"can't change media files (the media service's)", !media},
		{"can't change the database's structure", !createCore && !createDB && !owner},
	}, nil
}

// Status is what the golden-check page shows about the database.
type Status struct {
	Configured bool   // DATABASE_URL is set
	Problem    string // empty when the database was reached
	Report     Report
}

// Check inspects the API's own database. Errors become a plain sentence for
// the page; the caller logs the detail.
func Check(ctx context.Context) (Status, error) {
	p, err := Pool()
	if errors.Is(err, ErrNotConfigured) {
		return Status{}, nil
	}
	if err != nil {
		return Status{Configured: true, Problem: "The database could not be opened."}, err
	}
	report, err := Inspect(ctx, p)
	if err != nil {
		return Status{Configured: true, Problem: "The database could not be reached."}, err
	}
	return Status{Configured: true, Report: report}, nil
}
