package main

import (
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

// token is one lowercase word and the line it starts on.
type token struct {
	text string
	line int
}

// tokenize splits text into lowercase words: runs of letters or digits, also
// split where a lowercase letter meets an uppercase one (camelCase) and where
// letters meet digits. Names and scanned files go through the same function,
// so "First-Last", "first_last", "FirstLast" and "first last" all match.
func tokenize(s string) []token {
	s = norm.NFKC.String(s)
	var out []token
	var b strings.Builder
	line, start := 1, 1
	var prev rune
	flush := func() {
		if b.Len() > 0 {
			out = append(out, token{strings.ToLower(b.String()), start})
			b.Reset()
		}
	}
	for _, r := range s {
		if unicode.IsLetter(r) || unicode.IsDigit(r) || unicode.Is(unicode.Mn, r) {
			if b.Len() > 0 && isBoundary(prev, r) {
				flush()
			}
			if b.Len() == 0 {
				start = line
			}
			b.WriteRune(r)
		} else {
			flush()
			if r == '\n' {
				line++
			}
		}
		prev = r
	}
	flush()
	return out
}

func isBoundary(prev, r rune) bool {
	if unicode.IsLower(prev) && unicode.IsUpper(r) {
		return true
	}
	return (unicode.IsDigit(prev) && unicode.IsLetter(r)) || (unicode.IsLetter(prev) && unicode.IsDigit(r))
}

// phrase turns a name into its normal form: its words joined by one space.
func phrase(name string) string {
	toks := tokenize(name)
	words := make([]string, len(toks))
	for i, t := range toks {
		words[i] = t.text
	}
	return strings.Join(words, " ")
}

// letterCount counts letters in a phrase (very short phrases are not guarded).
func letterCount(p string) int {
	n := 0
	for _, r := range p {
		if unicode.IsLetter(r) {
			n++
		}
	}
	return n
}
