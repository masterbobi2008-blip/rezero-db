package reference

import (
	"errors"
	"strings"
	"testing"
)

func envOf(m map[string]string) func(string) string { return func(k string) string { return m[k] } }

func typed(s string) func(string) (string, error) {
	return func(string) (string, error) { return s, nil }
}

func TestTheLockFailsClosed(t *testing.T) {
	const dev = "postgres://rezero_ref:pw@ep-dev-123-pooler.eu-central-1.aws.neon.tech/db"
	const prod = "postgres://rezero_ref:pw@ep-prod-456.eu-central-1.aws.neon.tech/db"
	const prodHost = "ep-prod-456.eu-central-1.aws.neon.tech"

	cases := []struct {
		name string
		env  map[string]string
		flag bool
		ask  func(string) (string, error)
		want string // "" = allowed
	}{
		{"no connection string", map[string]string{ProductionHostVariable: prodHost}, false, nil, "lock.no_database_url"},
		{"no production host set", map[string]string{URLVariable: dev}, false, nil, "lock.no_production_host"},
		{"a bad connection string", map[string]string{URLVariable: "::", ProductionHostVariable: prodHost}, false, nil, "lock.bad_url"},
		{"dev", map[string]string{URLVariable: dev, ProductionHostVariable: prodHost}, false, nil, ""},
		{"dev with the production flag", map[string]string{URLVariable: dev, ProductionHostVariable: prodHost}, true, nil, "lock.flag_but_not_production"},
		{"production without the flag", map[string]string{URLVariable: prod, ProductionHostVariable: prodHost}, false, nil, "lock.production_needs_flag"},
		{"production, wrong words", map[string]string{URLVariable: prod, ProductionHostVariable: prodHost}, true, typed("yes"), "lock.not_confirmed"},
		{"production, no terminal", map[string]string{URLVariable: prod, ProductionHostVariable: prodHost}, true,
			func(string) (string, error) { return "", errors.New("EOF") }, "lock.not_confirmed"},
		{"production, the words", map[string]string{URLVariable: prod, ProductionHostVariable: prodHost}, true, typed(" " + Confirmation + " "), ""},
		// The pooled and direct addresses of one branch are one database.
		{"production, pooled address", map[string]string{
			URLVariable: "postgres://u:p@ep-prod-456-pooler.eu-central-1.aws.neon.tech/db", ProductionHostVariable: prodHost,
		}, false, nil, "lock.production_needs_flag"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, err := ChooseTarget(envOf(c.env), c.flag, c.ask)
			if c.want == "" {
				if err != nil || got == "" {
					t.Fatalf("want it allowed, got %v", err)
				}
				return
			}
			var e *Error
			if !errors.As(err, &e) || e.Code != c.want {
				t.Fatalf("err = %v, want %s", err, c.want)
			}
			if got != "" {
				t.Error("a refused run still returned a connection string")
			}
			if strings.Contains(err.Error(), "ep-") || strings.Contains(err.Error(), "pw") {
				t.Errorf("the error holds part of the connection string: %q", err)
			}
		})
	}
}
