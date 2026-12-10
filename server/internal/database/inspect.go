package database

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Report says which of the expected areas and tables a database has, for
// the golden-check page (phase 6). It holds structure only: names of areas
// and tables, never a row.
type Report struct {
	Areas  []Present
	Tables []Present
	// Migration is the last migration applied (goose's version), 0 if none.
	Migration int64
}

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

// AllPresent is true when every area and table is there.
func (r Report) AllPresent() bool {
	a, at, t, tt := r.Counts()
	return a == at && t == tt
}

// Inspect reads the database's catalogue and compares it with Areas and
// Tables.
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

	// goose's own record (public.goose_db_version); missing on a database
	// that was never migrated.
	var migrated bool
	if err := pool.QueryRow(ctx, `SELECT to_regclass('public.goose_db_version') IS NOT NULL`).Scan(&migrated); err != nil {
		return report, fmt.Errorf("look for the migration record: %w", err)
	}
	if migrated {
		err := pool.QueryRow(ctx, `SELECT coalesce(max(version_id), 0) FROM public.goose_db_version`).Scan(&report.Migration)
		if err != nil {
			return report, fmt.Errorf("read the migration version: %w", err)
		}
	}
	return report, nil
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
