package main

import (
	"errors"
	"fmt"
)

// canaryPhrase is a made-up name that every hashed list contains, so the guard
// can prove it works (selftest, and Bobi's own check). It is assembled from
// pieces so that this file doesn't contain it and isn't blocked itself.
func canaryPhrase() string {
	return "quil" + "lon" + " " + "vanter" + "mere"
}

func runSelftest() error {
	root, err := repoRoot()
	if err != nil {
		return err
	}
	hl, err := loadHashList(root)
	if err != nil {
		return err
	}
	if !hl.hashes[hashPhrase(hl.salt, canaryPhrase())] {
		return errors.New("selftest failed: the loaded list doesn't contain the canary (rebuild it with the current tool)")
	}
	sample := "An ordinary first line.\nA second line naming " + canaryPhrase() + " in the middle.\n"
	hits := scanText(hl, nil, "selftest", "selftest", sample)
	if len(hits) != 1 || hits[0].line != 2 {
		return fmt.Errorf("selftest failed: expected one match on line 2, got %d", len(hits))
	}
	fmt.Printf("spoiler-guard selftest: passed (list of %d hashes, phrases up to %d words; the canary is blocked)\n", len(hl.hashes), hl.maxWords)
	return nil
}
