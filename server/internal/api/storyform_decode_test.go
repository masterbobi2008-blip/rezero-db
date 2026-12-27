package api

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestTheStoryFormsBodiesAreReadWhole(t *testing.T) {
	const values = `{"name":"","arc":null,"status":"upcoming","placement":null,"pages":"",` +
		`"source":null,"period":null,"book":null,"camp":{"name":"Camp Lantern"},"focusNote":"",` +
		`"people":[{"name":"Alder","role":"main"}],"places":[],"notes":""}`
	var whole StoryFormPreview
	if err := json.Unmarshal([]byte(`{"values":`+values+`}`), &whole); err != nil {
		t.Fatalf("a whole body: %v", err)
	}
	// Keys the contract doesn't name are allowed, null or not.
	extra := `{"extra":null,"values":` + strings.Replace(values, `"role":"main"`, `"role":"main","":null`, 1) + `}`
	if err := json.Unmarshal([]byte(extra), &whole); err != nil {
		t.Errorf("a body with more keys: %v", err)
	}
	for name, body := range map[string]string{
		"no values":           `{"id":""}`,
		"a null id":           `{"id":null,"values":` + values + `}`,
		"a missing field":     `{"values":` + strings.Replace(values, `"arc":null,`, "", 1) + `}`,
		"a null library":      `{"values":` + strings.Replace(values, `"notes":""`, `"notes":"","library":null`, 1) + `}`,
		"a null list":         `{"values":` + strings.Replace(values, `"places":[]`, `"places":null`, 1) + `}`,
		"an unknown status":   `{"values":` + strings.Replace(values, "upcoming", "later", 1) + `}`,
		"a person, no role":   `{"values":` + strings.Replace(values, `,"role":"main"`, "", 1) + `}`,
		"an unknown role":     `{"values":` + strings.Replace(values, `"main"`, `"other"`, 1) + `}`,
		"a camp with no name": `{"values":` + strings.Replace(values, `"name":"Camp Lantern"`, "", 1) + `}`,
	} {
		var got StoryFormPreview
		if json.Unmarshal([]byte(body), &got) == nil {
			t.Errorf("%s: read, but the contract does not allow it", name)
		}
	}
}

func TestTheLibrarySearchNeedsAName(t *testing.T) {
	for _, body := range []string{`{}`, `{"name":null}`, `{"name":5}`} {
		var got LibrarySearch
		if json.Unmarshal([]byte(body), &got) == nil {
			t.Errorf("%s: read, but the contract does not allow it", body)
		}
	}
	var got LibrarySearch
	if err := json.Unmarshal([]byte(`{"name":"lamps","extra":null}`), &got); err != nil || got.Name != "lamps" {
		t.Errorf("a whole body: %v", err)
	}
}
