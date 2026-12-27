package reference

import (
	"net/url"
	"strings"
)

// The settings the loader reads from the environment (never from an argument,
// a file or a message, and never printed).
const (
	// URLVariable holds rezero_ref's connection string for the branch to load.
	URLVariable = "REF_DATABASE_URL"
	// ProductionHostVariable is production's address, which the move tool
	// already uses: a load aimed at it needs the flag and the typed words.
	ProductionHostVariable = "MOVE_PRODUCTION_HOST"
	// Confirmation is what Bobi types to load production.
	Confirmation = "load to production"
)

// endpoint is a connection string's host, lower case, without Neon's
// "-pooler" suffix (the pooled and direct addresses of one branch are the
// same database).
func endpoint(connection string) (string, error) {
	u, err := url.Parse(connection)
	if err != nil || u.Hostname() == "" {
		return "", fail("lock.bad_url", "", 0, "")
	}
	return strings.ReplaceAll(strings.ToLower(u.Hostname()), "-pooler", ""), nil
}

// ChooseTarget reads where a load may write and applies the lock, failing
// closed: no connection string or no production host refuses the run; a run
// on production needs the flag and the typed words. env reads a variable and
// ask reads what Bobi types (a test passes its own). It never prints, and
// nothing it returns or says holds the host.
func ChooseTarget(env func(string) string, productionFlag bool, ask func(prompt string) (string, error)) (string, error) {
	return ChooseTargetFrom(URLVariable, env, productionFlag, ask)
}

// ChooseTargetFrom is the same lock for another login's variable (the story
// library's importer, phase 39.2).
func ChooseTargetFrom(variable string, env func(string) string, productionFlag bool, ask func(prompt string) (string, error)) (string, error) {
	connection := env(variable)
	if connection == "" {
		return "", fail("lock.no_database_url", "", 0, "")
	}
	production := strings.ReplaceAll(strings.ToLower(strings.TrimSpace(env(ProductionHostVariable))), "-pooler", "")
	if production == "" {
		return "", fail("lock.no_production_host", "", 0, "")
	}
	host, err := endpoint(connection)
	if err != nil {
		return "", err
	}
	if host != production {
		if productionFlag {
			return "", fail("lock.flag_but_not_production", "", 0, "")
		}
		return connection, nil
	}
	if !productionFlag {
		return "", fail("lock.production_needs_flag", "", 0, "")
	}
	typed, err := ask("This is PRODUCTION. Type '" + Confirmation + "' to go on: ")
	if err != nil || strings.TrimSpace(typed) != Confirmation {
		return "", fail("lock.not_confirmed", "", 0, "")
	}
	return connection, nil
}
