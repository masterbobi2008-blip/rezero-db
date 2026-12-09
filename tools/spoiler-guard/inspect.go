package main

import (
	"archive/zip"
	"bytes"
	"encoding/csv"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
)

// inspect shows the shape of files that may hold hidden names without ever
// printing a value. Field names are printed only when they look like field
// names (short, plain characters) and, inside the data, only when several rows
// share them: a map keyed by names never shows its keys.

var safeKey = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9 _()/-]{0,39}$`)

type fieldStat struct {
	count    int
	types    map[string]bool
	min, max float64
	hasNum   bool
}

type shape struct {
	fields  map[string]*fieldStat // path -> stats
	hidden  map[string]int        // path -> keys not shown
	keySeen map[string]map[string]int
}

func newShape() *shape {
	return &shape{map[string]*fieldStat{}, map[string]int{}, map[string]map[string]int{}}
}

func typeName(v any) string {
	switch v.(type) {
	case map[string]any:
		return "object"
	case []any:
		return "list"
	case string:
		return "text"
	case float64:
		return "number"
	case bool:
		return "yes/no"
	case nil:
		return "empty"
	}
	return "other"
}

// countKeys records how often each key appears under a path (first pass).
func (s *shape) countKeys(v any, p string, depth int) {
	if depth > 8 {
		return
	}
	switch x := v.(type) {
	case map[string]any:
		if s.keySeen[p] == nil {
			s.keySeen[p] = map[string]int{}
		}
		for k, child := range x {
			s.keySeen[p][k]++
			s.countKeys(child, p+"."+k, depth+1)
		}
	case []any:
		for _, child := range x {
			s.countKeys(child, p+"[]", depth+1)
		}
	}
}

func (s *shape) showKey(p, k string) bool {
	if !safeKey.MatchString(k) {
		return false
	}
	if p == "" { // top level: a few plain keys are section names
		return len(s.keySeen[""]) <= 12
	}
	return s.keySeen[p][k] >= 2
}

// walk records each value's type under a printable path (second pass).
func (s *shape) walk(v any, p, shown string, depth int) {
	if depth > 8 {
		return
	}
	add := func(path string, child any) {
		st := s.fields[path]
		if st == nil {
			st = &fieldStat{types: map[string]bool{}}
			s.fields[path] = st
		}
		st.count++
		st.types[typeName(child)] = true
		if n, ok := child.(float64); ok {
			if !st.hasNum || n < st.min {
				st.min = n
			}
			if !st.hasNum || n > st.max {
				st.max = n
			}
			st.hasNum = true
		}
	}
	switch x := v.(type) {
	case map[string]any:
		for k, child := range x {
			if s.showKey(p, k) {
				add(shown+"."+k, child)
				s.walk(child, p+"."+k, shown+"."+k, depth+1)
			} else {
				s.hidden[shown+".{other keys}"]++
				s.walk(child, p+"."+k, shown+".{other keys}", depth+1)
			}
		}
	case []any:
		for _, child := range x {
			add(shown+"[]", child)
			s.walk(child, p+"[]", shown+"[]", depth+1)
		}
	}
}

func inspectJSON(data []byte) error {
	var v any
	if err := json.Unmarshal(data, &v); err != nil {
		return errors.New("not valid JSON")
	}
	s := newShape()
	s.countKeys(v, "", 0)
	s.walk(v, "", "", 0)
	fmt.Printf("      top level: %s\n", typeName(v))
	paths := make([]string, 0, len(s.fields))
	for p := range s.fields {
		paths = append(paths, p)
	}
	sort.Strings(paths)
	for i, p := range paths {
		if i == 60 {
			fmt.Printf("      … %d more fields\n", len(paths)-60)
			break
		}
		st := s.fields[p]
		types := make([]string, 0, len(st.types))
		for t := range st.types {
			types = append(types, t)
		}
		sort.Strings(types)
		line := fmt.Sprintf("      %-50s %-18s ×%d", p, strings.Join(types, "/"), st.count)
		if st.hasNum {
			line += fmt.Sprintf("  (numbers %g to %g)", st.min, st.max)
		}
		fmt.Println(line)
	}
	for p, n := range s.hidden {
		fmt.Printf("      %s: %d keys not shown (they may be names)\n", p, n)
	}
	return nil
}

func inspectTable(data []byte, comma rune) error {
	rd := csv.NewReader(bytes.NewReader(bytes.TrimPrefix(data, []byte("\xef\xbb\xbf"))))
	rd.Comma = comma
	rd.FieldsPerRecord = -1
	rd.LazyQuotes = true
	rd.Comment = '#'
	rows, err := rd.ReadAll()
	if err != nil || len(rows) == 0 {
		return errors.New("can't read the table")
	}
	var cols []string
	for _, h := range rows[0] {
		if safeKey.MatchString(h) {
			cols = append(cols, h)
		} else {
			cols = append(cols, "{not shown}")
		}
	}
	fmt.Printf("      %d rows after the header; columns: %s\n", len(rows)-1, strings.Join(cols, " | "))
	return nil
}

func inspectXLSX(data []byte) error {
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return errors.New("not a readable .xlsx")
	}
	sheets := 0
	for _, f := range zr.File {
		if strings.HasPrefix(f.Name, "xl/worksheets/sheet") {
			sheets++
		}
	}
	fmt.Printf("      workbook with %d sheets (sheet contents not read)\n", sheets)
	return nil
}

func runInspect(args []string) error {
	if len(args) != 1 {
		return errors.New("inspect needs one folder")
	}
	dir := args[0]
	n := 0
	return filepath.WalkDir(dir, func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		n++
		rel, _ := filepath.Rel(dir, p)
		info, _ := d.Info()
		fmt.Printf("[%d] %s  (%d bytes)\n", n, filepath.ToSlash(rel), info.Size())
		data, err := os.ReadFile(p)
		if err != nil {
			return err
		}
		var ierr error
		switch strings.ToLower(filepath.Ext(p)) {
		case ".json":
			ierr = inspectJSON(data)
		case ".csv":
			ierr = inspectTable(data, ',')
		case ".tsv":
			ierr = inspectTable(data, '\t')
		case ".xlsx":
			ierr = inspectXLSX(data)
		default:
			if !isBinary(data) {
				fmt.Printf("      text, %d lines (not read)\n", bytes.Count(data, []byte("\n"))+1)
			}
		}
		if ierr != nil {
			fmt.Printf("      %v\n", ierr)
		}
		return nil
	})
}
