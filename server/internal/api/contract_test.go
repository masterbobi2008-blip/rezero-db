package api

import (
	"os"
	"regexp"
	"strings"
	"testing"
)

// contractFile is contract/openapi.yaml, seen from this package's folder.
const contractFile = "../../../contract/openapi.yaml"

func readContract(t *testing.T) string {
	t.Helper()
	b, err := os.ReadFile(contractFile)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

// TestNoJSONNumbersForDecimals: decimals travel as text (D8), so the
// contract never uses "type: number"; whole numbers are "integer".
func TestNoJSONNumbersForDecimals(t *testing.T) {
	number := regexp.MustCompile(`(?m)^[^#]*\btype:\s*(\[[^\]]*)?["']?number\b`)
	for i, line := range strings.Split(readContract(t), "\n") {
		if number.MatchString(line) {
			t.Errorf("contract line %d uses type number: use the Decimal schema (text) instead", i+1)
		}
	}
}

// TestEveryRouteAnswersProblems: each operation's error answer is the one
// Problem format (D8).
func TestEveryRouteAnswersProblems(t *testing.T) {
	c := readContract(t)
	ops := regexp.MustCompile(`(?m)^\s+operationId:`).FindAllStringIndex(c, -1)
	if len(ops) == 0 {
		t.Fatal("no operations found")
	}
	for i, op := range ops {
		end := len(c)
		if i+1 < len(ops) {
			end = ops[i+1][0]
		}
		if !strings.Contains(c[op[0]:end], `default: { $ref: "#/components/responses/Problem" }`) {
			t.Errorf("operation %d has no default Problem answer", i+1)
		}
	}
}

// TestTheVersionMatches: the contract's version is the app's (phase 8 on).
func TestTheVersionMatches(t *testing.T) {
	b, err := os.ReadFile("../buildinfo/buildinfo.go")
	if err != nil {
		t.Fatal(err)
	}
	v := regexp.MustCompile(`const Version = "([^"]+)"`).FindStringSubmatch(string(b))
	if v == nil || !strings.Contains(readContract(t), "  version: \""+v[1]+"\"") {
		t.Errorf("contract/openapi.yaml's info.version isn't the app's version %v", v)
	}
}
