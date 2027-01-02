package api

import (
	"encoding/json"
	"testing"
)

// Every part of a name's body must be there, and none may be null.
func TestTheNamesBodiesAreReadWhole(t *testing.T) {
	for name, one := range map[string]struct {
		body map[string]any
		into func() any
	}{
		"add":       {map[string]any{"opId": "a", "kind": "character", "name": "Alder", "also": "", "first": ""}, func() any { return new(NameAdd) }},
		"rename":    {map[string]any{"opId": "a", "stamp": "s", "name": "Alder"}, func() any { return new(NameRename) }},
		"others":    {map[string]any{"opId": "a", "stamp": "s", "also": ""}, func() any { return new(NameOthers) }},
		"hide":      {map[string]any{"opId": "a", "stamp": "s", "hidden": false}, func() any { return new(NameHide) }},
		"merge":     {map[string]any{"opId": "a", "stamp": "s", "into": "b", "intoStamp": "t"}, func() any { return new(NameMergeInto) }},
		"merge ask": {map[string]any{"from": "a", "into": "b"}, func() any { return new(NameMergeAsk) }},
	} {
		read := func(body map[string]any) error {
			data, err := json.Marshal(body)
			if err != nil {
				t.Fatal(err)
			}
			return json.Unmarshal(data, one.into())
		}
		if err := read(one.body); err != nil {
			t.Errorf("%s, a whole body: %v", name, err)
		}
		for key, value := range one.body {
			one.body[key] = nil
			if read(one.body) == nil {
				t.Errorf("%s with a null %s: read, but the contract does not allow it", name, key)
			}
			delete(one.body, key)
			if read(one.body) == nil {
				t.Errorf("%s without %s: read, but the contract does not allow it", name, key)
			}
			one.body[key] = value
		}
	}
}
