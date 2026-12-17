package main

import (
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/reference"
)

// The command's own safety test (as tools/move's test_safe_output.py): every
// value in the made-up files that must stay hidden carries the marker, every
// column the command never reads carries it too, and nothing the command
// prints, in any failing or refusing path, may hold it, or the connection
// string.

const canary = reference.Canary

func capture(t *testing.T, args ...string) (code int, stdout, stderr string) {
	t.Helper()
	var o, e bytes.Buffer
	out, errOut = &reference.Printer{W: &o}, &reference.Printer{W: &e}
	defer func() {
		out, errOut = &reference.Printer{W: os.Stdout}, &reference.Printer{W: os.Stderr}
	}()
	code = run(args)
	return code, o.String(), e.String()
}

func files(t *testing.T, characters string) (dir string, flags []string) {
	t.Helper()
	dir = t.TempDir()
	write := func(name, body string) string {
		p := filepath.Join(dir, name)
		if err := os.WriteFile(p, []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
		return p
	}
	chars := write("characters.tsv", characters)
	locs := write("locations.tsv", "Name\tFromSheet\tFirstVolume\tAliases\n"+canary+"1 Later Place\t"+canary+"2 never read\t15\t\n")
	research := write("research.json", `{"characters": [{"name": "`+canary+`3 Only Here", "firstVolume": 9}], "locations": []}`)
	maps := write("maps.json", `{"books": [{"key": "entry-1", "name": "`+canary+`4 Map", "items": [{"kind": "chapter", "number": 1, "title": "`+canary+`5 T"}]}]}`)
	t.Chdir(dir) // the report would go to data/reference here
	return dir, []string{"--characters", chars, "--locations", locs, "--research", research, "--maps", maps}
}

func noLeak(t *testing.T, what string, texts ...string) {
	t.Helper()
	for _, s := range texts {
		for _, bad := range []string{canary, "secret-password", "ep-prod-1", "ep-dev-1"} {
			if strings.Contains(s, bad) {
				t.Errorf("%s printed %q", what, bad)
			}
		}
	}
}

const goodCharacters = "Name\tFromSheet\tFirstVolume\tAliases\n" + canary + "6 Later Person\t" + canary + "7 never read\t12\t" + canary + "8 Nick\n"

func TestABadFileStopsBeforeTheDatabaseAndPrintsNoValue(t *testing.T) {
	_, flags := files(t, "Name\tFirstVolume\n"+canary+"9 Later Person\t"+canary+"10 soon\n")
	t.Setenv("REF_DATABASE_URL", "postgres://u:secret-password@ep-dev-1.example/db")
	code, o, e := capture(t, append([]string{"load"}, flags...)...)
	if code != exitRefused || !strings.Contains(e, "master.bad_volume file=characters row=2 column=first_volume") {
		t.Errorf("code %d, stderr %q", code, e)
	}
	noLeak(t, "a bad file", o, e)
}

func TestARefusedRunPrintsNoValueAndNoConnectionString(t *testing.T) {
	_, flags := files(t, goodCharacters)
	prod := "postgres://u:secret-password@ep-prod-1.example/db"
	for name, c := range map[string]struct {
		env  map[string]string
		args []string
		want string
	}{
		"no connection string": {map[string]string{"MOVE_PRODUCTION_HOST": "ep-prod-1.example"}, nil, "lock.no_database_url"},
		"no production host":   {map[string]string{"REF_DATABASE_URL": prod}, nil, "lock.no_production_host"},
		"production, no flag":  {map[string]string{"REF_DATABASE_URL": prod, "MOVE_PRODUCTION_HOST": "ep-prod-1.example"}, nil, "lock.production_needs_flag"},
		"flag on another db": {map[string]string{
			"REF_DATABASE_URL": "postgres://u:secret-password@ep-dev-1.example/db", "MOVE_PRODUCTION_HOST": "ep-prod-1.example",
		}, []string{"--production"}, "lock.flag_but_not_production"},
	} {
		t.Run(name, func(t *testing.T) {
			t.Setenv("REF_DATABASE_URL", "")
			t.Setenv("MOVE_PRODUCTION_HOST", "")
			for k, v := range c.env {
				t.Setenv(k, v)
			}
			code, o, e := capture(t, append(append([]string{"load"}, flags...), c.args...)...)
			if code != exitRefused || !strings.Contains(e, c.want) {
				t.Errorf("code %d, stderr %q, want %s", code, e, c.want)
			}
			noLeak(t, name, o, e)
			if _, err := os.Stat(filepath.Join("data", "reference")); err == nil {
				t.Error("a refused run saved a report")
			}
		})
	}
}

func TestReadOnlyCommandsNeedTheirLoginToo(t *testing.T) {
	files(t, goodCharacters)
	t.Setenv("REF_DATABASE_URL", "")
	for _, cmd := range []string{"guard-names", "leakcheck"} {
		code, o, e := capture(t, cmd, "--maps", "missing.json")
		// The maps file is read first: its absence is a refusal with a code, no path.
		if code != exitRefused || !strings.Contains(e, "research.unreadable file=research.maps") || strings.Contains(e, "missing.json") {
			t.Errorf("%s: code %d, stderr %q", cmd, code, e)
		}
		noLeak(t, cmd, o, e)
	}
}

func TestAnUnknownCommandAndNoCommand(t *testing.T) {
	for _, args := range [][]string{{}, {canary + "do"}} {
		code, o, e := capture(t, args...)
		if code != exitRefused {
			t.Errorf("code %d for %v", code, args)
		}
		noLeak(t, "usage", o, e)
	}
}

func TestASavedReportRefusesTheMarker(t *testing.T) {
	t.Chdir(t.TempDir())
	if err := save("report", []string{"fine", "a name " + canary + "1 x"}); err == nil {
		t.Error("a line with the marker was saved")
	}
	if _, err := os.Stat(filepath.Join("data", "reference")); err == nil {
		entries, _ := os.ReadDir(filepath.Join("data", "reference"))
		if len(entries) != 0 {
			t.Error("a report file was left behind")
		}
	}
}
