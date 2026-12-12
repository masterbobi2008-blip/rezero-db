// Command whatsnew makes the "What's new" file from the phases' notes
// (REL-2, HELP-2, phase 13). Run it from the repository's root folder after
// writing a phase's notes:
//
//	go run ./server/cmd/whatsnew          write server/internal/whatsnew/notes.gen.json
//	go run ./server/cmd/whatsnew -check   say whether that file is up to date
//
// CI runs the Go tests, which fail when the file is older than the notes.
package main

import (
	"bytes"
	"flag"
	"fmt"
	"os"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/whatsnew"
)

func main() {
	notes := flag.String("notes", "docs/phase-notes", "the folder with the phases' notes")
	out := flag.String("out", "server/internal/whatsnew/notes.gen.json", "the file to write")
	check := flag.Bool("check", false, "only say whether the file is up to date")
	flag.Parse()

	want, err := whatsnew.Generate(*notes)
	if err != nil {
		fmt.Fprintln(os.Stderr, "whatsnew:", err)
		os.Exit(1)
	}
	have, _ := os.ReadFile(*out)
	same := bytes.Equal(have, want)
	switch {
	case *check && same:
		fmt.Println("up to date")
	case *check:
		fmt.Fprintln(os.Stderr, "whatsnew: out of date; run: go run ./server/cmd/whatsnew")
		os.Exit(1)
	case same:
		fmt.Println("already up to date")
	default:
		if err := os.WriteFile(*out, want, 0o644); err != nil {
			fmt.Fprintln(os.Stderr, "whatsnew:", err)
			os.Exit(1)
		}
		fmt.Println("wrote", *out)
	}
}
