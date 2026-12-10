package database

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"
)

// migrationsDir is db/migrations/, seen from this package's folder.
const migrationsDir = "../../../db/migrations"

// upSections returns the "+goose Up" part of every migration file, in order.
func upSections(t *testing.T) []string {
	t.Helper()
	files, err := filepath.Glob(filepath.Join(migrationsDir, "*.sql"))
	if err != nil || len(files) == 0 {
		t.Fatalf("no migrations found in %s", migrationsDir)
	}
	slices.Sort(files)
	var ups []string
	for _, f := range files {
		b, err := os.ReadFile(f)
		if err != nil {
			t.Fatal(err)
		}
		text := string(b)
		up, down, ok := strings.Cut(text, "-- +goose Down")
		if !ok || !strings.Contains(up, "-- +goose Up") || strings.TrimSpace(down) == "" {
			t.Errorf("%s needs both an Up and a Down section", filepath.Base(f))
		}
		ups = append(ups, up)
	}
	return ups
}

var (
	createTable  = regexp.MustCompile(`(?m)^CREATE TABLE (\w+)\.(\w+)`)
	trackTrigger = regexp.MustCompile(`CREATE TRIGGER track_change BEFORE INSERT OR UPDATE ON (\w+)\.(\w+)`)
)

// TestTablesMatchMigrations keeps Tables (what the golden page expects) in
// step with what the migrations build, synced flags included.
func TestTablesMatchMigrations(t *testing.T) {
	var built, tracked []string
	for _, up := range upSections(t) {
		for _, m := range createTable.FindAllStringSubmatch(up, -1) {
			built = append(built, m[1]+"."+m[2])
		}
		for _, m := range trackTrigger.FindAllStringSubmatch(up, -1) {
			tracked = append(tracked, m[1]+"."+m[2])
		}
	}
	var want, wantTracked []string
	for _, tb := range Tables {
		want = append(want, tb.FullName())
		if tb.Synced {
			wantTracked = append(wantTracked, tb.FullName())
		}
	}
	if !slices.Equal(built, want) {
		t.Errorf("the migrations build\n%v\nbut Tables lists\n%v", built, want)
	}
	slices.Sort(tracked)
	slices.Sort(wantTracked)
	if !slices.Equal(tracked, wantTracked) {
		t.Errorf("track_change is on\n%v\nbut the synced tables are\n%v", tracked, wantTracked)
	}
	for _, tb := range Tables {
		if !slices.Contains(Areas, tb.Area) {
			t.Errorf("%s is in an unknown area", tb.FullName())
		}
	}
}

// TestMigrationsAreNumberedInOrder: goose runs files by their number; the
// numbers must be 00001, 00002… with no gaps or repeats.
func TestMigrationsAreNumberedInOrder(t *testing.T) {
	files, _ := filepath.Glob(filepath.Join(migrationsDir, "*.sql"))
	slices.Sort(files)
	name := regexp.MustCompile(`^(\d{5})_[a-z0-9_]+\.sql$`)
	for i, f := range files {
		m := name.FindStringSubmatch(filepath.Base(f))
		if m == nil {
			t.Errorf("%s: name it 00001_what_it_does.sql", filepath.Base(f))
			continue
		}
		if want := fmt.Sprintf("%05d", i+1); m[1] != want {
			t.Errorf("%s: expected number %s", filepath.Base(f), want)
		}
	}
}

// TestMigrationMatchesFiles keeps Migration (what the health check expects)
// in step with the highest migration number.
func TestMigrationMatchesFiles(t *testing.T) {
	files, _ := filepath.Glob(filepath.Join(migrationsDir, "*.sql"))
	if len(files) != Migration {
		t.Errorf("db/migrations/ has %d migrations but Migration is %d", len(files), Migration)
	}
}
