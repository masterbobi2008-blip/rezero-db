package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
)

// namesFile is what the reference loader's `guard-names` command writes
// (phase 23, server/internal/reference/names.go): every name, alias, chapter
// title, map name and arc or period name the app's reveal rules hide at the
// reading position, and every one they show. The guard guards the hidden ones
// and never guards a phrase that is also shown, as it never guards a phrase
// that is also a met master-list name.
//
// The file holds real names. It lives in data/sealed/reference/, never in git.
type namesFile struct {
	Version  int      `json:"version"`
	Position int      `json:"position"`
	Hidden   []string `json:"hidden"`
	Shown    []string `json:"shown"`
}

// namesFileVersion is the format the reference loader writes.
const namesFileVersion = 1

// readNamesFile reads and checks a names file. It never prints a name; a
// problem is a short code. The position in the file must be the one the list
// is being built for: a file made at another position would guard the wrong
// names.
func readNamesFile(path string, position int) (*namesFile, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, errors.New("names file: can't read it")
	}
	var n namesFile
	if err := json.Unmarshal(data, &n); err != nil {
		return nil, errors.New("names file: not valid JSON")
	}
	if n.Version != namesFileVersion {
		return nil, fmt.Errorf("names file: format version %d, this guard reads %d", n.Version, namesFileVersion)
	}
	if n.Position != position {
		return nil, fmt.Errorf("names file: made for Volume %d finished, but --position is %d (make it again with `reference guard-names`, or fix the reading log first)", n.Position, position)
	}
	return &n, nil
}
