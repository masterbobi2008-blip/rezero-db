package wire

import (
	"encoding/json"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

type form struct {
	Day   Date    `json:"day"`
	Score Decimal `json:"score"`
}

func TestDecimalsTravelAsText(t *testing.T) {
	b, err := json.Marshal(form{NewDate(calendar.MustParse("2026-11-28")), NewDecimal(rounding.MustParse("5.075"))})
	if err != nil {
		t.Fatal(err)
	}
	if got, want := string(b), `{"day":"2026-11-28","score":"5.075"}`; got != want {
		t.Errorf("got %s, want %s", got, want)
	}
	var f form
	if err := json.Unmarshal([]byte(`{"day":"2026-11-28","score":"-0.275"}`), &f); err != nil {
		t.Fatal(err)
	}
	if f.Score.Problem() != OK || f.Score.String() != "-0.275" || f.Day.Problem() != OK || f.Day.String() != "2026-11-28" {
		t.Errorf("read back %v (%q) %v (%q)", f.Score, f.Score.Problem(), f.Day, f.Day.Problem())
	}
}

// TestEveryProblemIsRemembered: reading never stops at a bad value, so the
// route can name every field that needs fixing (D8).
func TestEveryProblemIsRemembered(t *testing.T) {
	for _, tc := range []struct {
		body       string
		day, score Problem
	}{
		{`{}`, Missing, Missing},
		{`{"day":null,"score":null}`, Missing, Missing},
		{`{"day":"2026-11-28","score":5.075}`, OK, NotText}, // a number: refused on purpose
		{`{"day":20261128,"score":"5,075"}`, NotText, NotDecimal},
		{`{"day":"2026-02-30","score":"5.075e0"}`, NotDate, NotDecimal},
		{`{"day":"28 Nov 2026","score":" 5.075"}`, NotDate, NotDecimal},
		{`{"day":["2026-11-28"],"score":true}`, NotText, NotText},
		{`{"day":"2026-11-28","score":"-0"}`, OK, OK},
	} {
		var f form
		if err := json.Unmarshal([]byte(tc.body), &f); err != nil {
			t.Errorf("%s: reading failed: %v", tc.body, err)
			continue
		}
		if f.Day.Problem() != tc.day || f.Score.Problem() != tc.score {
			t.Errorf("%s: day %q, score %q; want %q, %q", tc.body, f.Day.Problem(), f.Score.Problem(), tc.day, tc.score)
		}
	}
}
