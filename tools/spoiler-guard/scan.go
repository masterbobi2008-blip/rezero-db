package main

import (
	"bufio"
	"bytes"
	"flag"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"sort"
	"strings"
)

// hit is one match: where it is, never what it is.
type hit struct {
	label string // file path, "(file name)" or "commit abc1234"
	line  int
	id    string
}

// allowEntry lets one match ID through in matching paths: for hidden names
// that are also ordinary words.
type allowEntry struct {
	id   string
	glob string
}

const allowFile = "tools/spoiler-guard/allow.txt"

func loadAllow(root string) ([]allowEntry, error) {
	data, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(allowFile)))
	if os.IsNotExist(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var out []allowEntry
	sc := bufio.NewScanner(bytes.NewReader(data))
	for n := 1; sc.Scan(); n++ {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		f := strings.Fields(line)
		if len(f) != 2 || len(f[0]) != 8 {
			return nil, fmt.Errorf("%s line %d: expected \"<match id> <path or pattern>\"", allowFile, n)
		}
		out = append(out, allowEntry{f[0], f[1]})
	}
	return out, nil
}

func allowed(allow []allowEntry, id, p string) bool {
	for _, a := range allow {
		if a.id != id {
			continue
		}
		if a.glob == "*" || a.glob == p {
			return true
		}
		if ok, _ := path.Match(a.glob, p); ok {
			return true
		}
	}
	return false
}

// scanText checks every run of 1..maxWords consecutive words in text against
// the list. Runs may cross line breaks (wrapped Markdown); a hit reports the
// line of its first word.
func scanText(hl *hashList, allow []allowEntry, label, allowPath, text string) []hit {
	toks := tokenize(text)
	var hits []hit
	seen := map[string]bool{}
	for i := range toks {
		var b strings.Builder
		for n := 1; n <= hl.maxWords && i+n <= len(toks); n++ {
			if n > 1 {
				b.WriteByte(' ')
			}
			b.WriteString(toks[i+n-1].text)
			h := hashPhrase(hl.salt, b.String())
			if !hl.hashes[h] {
				continue
			}
			id := matchID(h)
			key := fmt.Sprintf("%d %s", toks[i].line, id)
			if seen[key] || allowed(allow, id, allowPath) {
				continue
			}
			seen[key] = true
			hits = append(hits, hit{label, toks[i].line, id})
		}
	}
	return hits
}

func isBinary(b []byte) bool {
	if len(b) > 8000 {
		b = b[:8000]
	}
	return bytes.IndexByte(b, 0) >= 0
}

func git(root string, args ...string) ([]byte, error) {
	cmd := exec.Command("git", args...)
	cmd.Dir = root
	out, err := cmd.Output()
	if err != nil {
		return nil, fmt.Errorf("git %s: %w", args[0], err)
	}
	return out, nil
}

func splitNull(b []byte) []string {
	var out []string
	for _, s := range strings.Split(string(b), "\x00") {
		if s != "" {
			out = append(out, s)
		}
	}
	return out
}

func runScan(args []string) (int, error) {
	fs := flag.NewFlagSet("scan", flag.ContinueOnError)
	staged := fs.Bool("staged", false, "check the staged files")
	all := fs.Bool("all", false, "check every tracked file")
	messages := fs.Bool("messages", false, "with --all: also check every commit message")
	message := fs.String("message", "", "check this commit message file")
	dir := fs.String("dir", "", "check every file under this folder, tracked or not (a build's output)")
	if err := fs.Parse(args); err != nil {
		return 0, err
	}
	if !*staged && !*all && *message == "" && *dir == "" {
		return 0, fmt.Errorf("scan needs --staged, --all, --message or --dir")
	}
	root, err := repoRoot()
	if err != nil {
		return 0, err
	}
	hl, err := loadHashList(root)
	if err != nil {
		return 0, err
	}
	allow, err := loadAllow(root)
	if err != nil {
		return 0, err
	}

	var hits []hit
	files, binaries := 0, 0
	checkFile := func(p string, content []byte) {
		files++
		hits = append(hits, scanText(hl, allow, p+" (file name)", p, p)...)
		if isBinary(content) {
			binaries++
			return
		}
		hits = append(hits, scanText(hl, allow, p, p, string(content))...)
	}

	if *staged {
		out, err := git(root, "diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z")
		if err != nil {
			return 0, err
		}
		for _, p := range splitNull(out) {
			content, err := git(root, "show", ":"+p)
			if err != nil {
				return 0, err
			}
			checkFile(p, content)
		}
	}
	if *all {
		out, err := git(root, "ls-files", "-z")
		if err != nil {
			return 0, err
		}
		for _, p := range splitNull(out) {
			content, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(p)))
			if err != nil {
				return 0, err
			}
			checkFile(p, content)
		}
		if *messages {
			out, err := git(root, "log", "--format=%h%x00%B%x01")
			if err == nil { // no commits yet is fine
				for _, entry := range strings.Split(string(out), "\x01") {
					sha, body, ok := strings.Cut(strings.TrimLeft(entry, "\n"), "\x00")
					if ok {
						hits = append(hits, scanText(hl, allow, "commit "+sha+" message", "COMMIT_MSG", body)...)
					}
				}
			}
		}
	}
	if *dir != "" {
		// A folder git doesn't track, such as the web app's build (web/dist,
		// phase 11): what is deployed, third-party code included.
		paths, err := dirFiles(*dir)
		if err != nil {
			return 0, err
		}
		if len(paths) == 0 {
			return 0, fmt.Errorf("%s holds no files: nothing was checked", *dir)
		}
		for _, p := range paths {
			content, err := os.ReadFile(filepath.Join(*dir, filepath.FromSlash(p)))
			if err != nil {
				return 0, err
			}
			checkFile(filepath.ToSlash(filepath.Join(*dir, p)), content)
		}
	}
	if *message != "" {
		data, err := os.ReadFile(*message)
		if err != nil {
			return 0, err
		}
		var kept []string // git's own "#" comment lines are not part of the message
		for _, l := range strings.Split(string(data), "\n") {
			if !strings.HasPrefix(l, "#") {
				kept = append(kept, l)
			}
		}
		hits = append(hits, scanText(hl, allow, "commit message", "COMMIT_MSG", strings.Join(kept, "\n"))...)
	}

	if len(hits) == 0 {
		if *message == "" {
			fmt.Printf("spoiler-guard: %d files checked, no hidden names (%d binary files skipped).\n", files, binaries)
		}
		return 0, nil
	}
	fmt.Fprintf(os.Stderr, "spoiler-guard: BLOCKED. %d possible hidden name(s):\n", len(hits))
	for _, h := range hits {
		fmt.Fprintf(os.Stderr, "  %s:%d  (match %s)\n", h.label, h.line, h.id)
	}
	fmt.Fprintln(os.Stderr, "Rewrite those lines. If a match is only an ordinary word, see \"False alarms\" in tools/spoiler-guard/README.md.")
	return 1, nil
}

// dirFiles lists every file under dir (its subfolders too), as paths
// relative to dir with forward slashes, sorted.
func dirFiles(dir string) ([]string, error) {
	var out []string
	err := filepath.WalkDir(dir, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.Type().IsRegular() {
			rel, err := filepath.Rel(dir, p)
			if err != nil {
				return err
			}
			out = append(out, filepath.ToSlash(rel))
		}
		return nil
	})
	sort.Strings(out)
	return out, err
}
