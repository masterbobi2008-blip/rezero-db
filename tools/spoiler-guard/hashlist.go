package main

import (
	"bufio"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
)

// hashLen is how many hex characters of each HMAC are kept (64 bits): short
// enough for the whole list to fit in one GitHub secret.
const hashLen = 16

// hashList is the loaded list of hidden phrases, as salted hashes.
type hashList struct {
	salt     []byte
	maxWords int
	hashes   map[string]bool
}

func hashPhrase(salt []byte, p string) string {
	m := hmac.New(sha256.New, salt)
	m.Write([]byte(p))
	return hex.EncodeToString(m.Sum(nil))[:hashLen]
}

// matchID is the short ID shown when a phrase matches: the first 8 hex characters.
func matchID(h string) string { return h[:8] }

func parseSalt(text string) ([]byte, error) {
	salt, err := hex.DecodeString(strings.TrimSpace(text))
	if err != nil || len(salt) < 16 {
		return nil, errors.New("the salt is not valid (expected at least 32 hex characters)")
	}
	return salt, nil
}

// parseHashList reads the list format: "#" comment lines, one "maxwords N"
// line, then one hash per line.
func parseHashList(salt []byte, text string) (*hashList, error) {
	hl := &hashList{salt: salt, hashes: map[string]bool{}}
	sc := bufio.NewScanner(strings.NewReader(text))
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		switch {
		case line == "" || strings.HasPrefix(line, "#"):
		case strings.HasPrefix(line, "maxwords "):
			n, err := strconv.Atoi(strings.TrimPrefix(line, "maxwords "))
			if err != nil || n < 1 {
				return nil, errors.New("the hashed list has a bad maxwords line")
			}
			hl.maxWords = n
		case len(line) == hashLen:
			if _, err := hex.DecodeString(line); err != nil {
				return nil, errors.New("the hashed list has a line that is not a hash")
			}
			hl.hashes[line] = true
		default:
			return nil, errors.New("the hashed list has a line that is not a hash")
		}
	}
	if hl.maxWords == 0 || len(hl.hashes) == 0 {
		return nil, errors.New("the hashed list is empty or has no maxwords line")
	}
	return hl, nil
}

// loadHashList reads the salt and list from the GUARD_SALT and GUARD_HASHES
// environment variables (CI) or from data/guard/ (the laptop). It fails
// closed: no list means no commit.
func loadHashList(root string) (*hashList, error) {
	saltText, listText := os.Getenv("GUARD_SALT"), os.Getenv("GUARD_HASHES")
	if saltText == "" || listText == "" {
		dir := filepath.Join(root, "data", "guard")
		s, err1 := os.ReadFile(filepath.Join(dir, "salt"))
		l, err2 := os.ReadFile(filepath.Join(dir, "hidden.txt"))
		if err1 != nil || err2 != nil {
			return nil, errors.New("no hashed list found (data/guard/ on the laptop, GUARD_SALT and GUARD_HASHES in CI). Build it first: see tools/spoiler-guard/README.md")
		}
		saltText, listText = string(s), string(l)
	}
	salt, err := parseSalt(saltText)
	if err != nil {
		return nil, err
	}
	return parseHashList(salt, listText)
}

func repoRoot() (string, error) {
	out, err := exec.Command("git", "rev-parse", "--show-toplevel").Output()
	if err != nil {
		return "", fmt.Errorf("not inside the git repository: %w", err)
	}
	return strings.TrimSpace(string(out)), nil
}
