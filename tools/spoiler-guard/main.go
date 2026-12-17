// Command spoiler-guard blocks commits that contain names from volumes Bobi
// hasn't read yet. It never prints a name: only file, line and a short match ID.
//
// The hidden names are kept as salted hashes (HMAC-SHA256), built on the laptop
// from the master lists in data/sealed/ and stored in data/guard/ (never
// committed) and as GitHub secrets for CI. See README.md.
package main

import (
	"fmt"
	"os"
)

const usage = `spoiler-guard: blocks commits that contain names from volumes not read yet.

Commands:
  inspect <dir>                  show the structure of the files in <dir>: file names,
                                 field names, row counts, number ranges; never a value
  build --position N [--names F] <file>...
                                 build the hashed list from master lists (N = last
                                 finished volume) and, with --names, the names the
                                 app's reveal rules hide; prints counts only
  scan --staged                  check staged files and their paths (pre-commit hook)
  scan --message <file>          check a commit message (commit-msg hook)
  scan --all [--messages]        check every tracked file (and every commit message)
  scan --dir <folder>            check every file under <folder>, tracked or not (a build)
  selftest                       prove the loaded list blocks the test canary
`

func main() {
	if len(os.Args) < 2 {
		fmt.Fprint(os.Stderr, usage)
		os.Exit(2)
	}
	var err error
	code := 0
	switch os.Args[1] {
	case "inspect":
		err = runInspect(os.Args[2:])
	case "build":
		err = runBuild(os.Args[2:])
	case "scan":
		code, err = runScan(os.Args[2:])
	case "selftest":
		err = runSelftest()
	default:
		fmt.Fprint(os.Stderr, usage)
		os.Exit(2)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "spoiler-guard:", err)
		os.Exit(2)
	}
	os.Exit(code)
}
