package whatsnew

import (
	"bytes"
	"encoding/json"
)

// encode writes {"phases":[ ... ]} with one phase to a line and a final
// newline (LF, as .gitattributes wants). No HTML escaping: the file is data
// for the API, not a page.
func encode(phases []Phase) ([]byte, error) {
	var out bytes.Buffer
	out.WriteString("{\"phases\":[\n")
	for i, p := range phases {
		var line bytes.Buffer
		enc := json.NewEncoder(&line)
		enc.SetEscapeHTML(false)
		if err := enc.Encode(p); err != nil {
			return nil, err
		}
		out.Write(bytes.TrimRight(line.Bytes(), "\n"))
		if i+1 < len(phases) {
			out.WriteByte(',')
		}
		out.WriteByte('\n')
	}
	out.WriteString("]}\n")
	return out.Bytes(), nil
}
