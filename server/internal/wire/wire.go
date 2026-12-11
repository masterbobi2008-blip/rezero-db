// Package wire holds the types values take in the API's JSON (D8): exact
// decimals as text ("5.075", never a JSON number) and plain dates as
// "2026-11-28". The contract (contract/openapi.yaml) maps its Decimal and Date
// schemas to these types, so every route sends and reads them the same way.
//
// Reading never fails: a value of the wrong kind is remembered, and the
// route's checks report it by the field's name, together with every other
// field that needs fixing (D8's field errors; FRM-3's error summary). Go's
// JSON reader can't tell a type which field it is in, so stopping at the
// first bad value would lose the name.
package wire

import (
	"bytes"
	"encoding/json"
	"regexp"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
)

// Problem says what was wrong with a value as sent.
type Problem string

// The problems a value can have. A route turns them into field errors.
const (
	OK         Problem = ""            // a good value
	Missing    Problem = "missing"     // not sent, or null
	NotText    Problem = "not_text"    // a number, true/false, a list or an object instead of text
	NotDecimal Problem = "not_decimal" // text, but not a decimal such as "5.075"
	NotDate    Problem = "not_date"    // text, but not a date such as "2026-11-28"
)

// decimalText is the contract's Decimal pattern: digits, an optional point
// and more digits, an optional minus. No exponent, comma or spaces.
var decimalText = regexp.MustCompile(`^-?[0-9]+(\.[0-9]+)?$`)

// Decimal is an exact decimal that travels as text. The zero Decimal is
// Missing, so a field that wasn't sent is never mistaken for "0".
type Decimal struct {
	d       decimal.Decimal
	problem Problem
	read    bool // UnmarshalJSON ran (a zero Decimal was never sent)
}

// NewDecimal wraps an exact value.
func NewDecimal(d decimal.Decimal) Decimal { return Decimal{d: d, read: true} }

// Problem is OK for a good value.
func (x Decimal) Problem() Problem {
	if !x.read {
		return Missing
	}
	return x.problem
}

// Value is the exact value; zero unless Problem is OK.
func (x Decimal) Value() decimal.Decimal { return x.d }

// Sent says whether the field was in the JSON at all, null included. A save
// changes only the fields sent (D8: "updates send only changed fields").
func (x Decimal) Sent() bool { return x.read }

// Null says whether the field was sent as null: "clear it".
func (x Decimal) Null() bool { return x.read && x.problem == Missing }

// String is the exact value as text ("5.075").
func (x Decimal) String() string { return x.d.String() }

// MarshalJSON writes the exact value as a JSON string, never a number.
func (x Decimal) MarshalJSON() ([]byte, error) { return json.Marshal(x.d.String()) }

// UnmarshalJSON reads a JSON string in the Decimal pattern. A JSON number is
// refused on purpose: a client that sends 5.075 as a number may already
// have turned it into 5.07499… (D8).
func (x *Decimal) UnmarshalJSON(b []byte) error {
	*x = Decimal{read: true}
	s, p := text(b)
	switch {
	case p != OK:
		x.problem = p
	case !decimalText.MatchString(s):
		x.problem = NotDecimal
	default:
		d, err := decimal.NewFromString(s)
		if err != nil {
			x.problem = NotDecimal
		} else {
			x.d = d
		}
	}
	return nil
}

// Date is a plain date that travels as "2026-11-28". The zero Date is
// Missing.
type Date struct {
	d       calendar.Date
	problem Problem
	read    bool
}

// NewDate wraps a date.
func NewDate(d calendar.Date) Date { return Date{d: d, read: true} }

// Problem is OK for a good value.
func (x Date) Problem() Problem {
	if !x.read {
		return Missing
	}
	return x.problem
}

// Value is the date; the zero Date unless Problem is OK.
func (x Date) Value() calendar.Date { return x.d }

// String is the date as ISO text.
func (x Date) String() string { return x.d.String() }

// MarshalJSON writes the date as ISO text.
func (x Date) MarshalJSON() ([]byte, error) { return json.Marshal(x.d.String()) }

// UnmarshalJSON reads an ISO date ("2026-11-28"); 30 Feb is NotDate.
func (x *Date) UnmarshalJSON(b []byte) error {
	*x = Date{read: true}
	s, p := text(b)
	if p != OK {
		x.problem = p
		return nil
	}
	d, err := calendar.Parse(s)
	if err != nil {
		x.problem = NotDate
		return nil
	}
	x.d = d
	return nil
}

// text reads a JSON string; null is Missing, any other kind NotText.
func text(b []byte) (string, Problem) {
	b = bytes.TrimSpace(b)
	if bytes.Equal(b, []byte("null")) {
		return "", Missing
	}
	var s string
	if err := json.Unmarshal(b, &s); err != nil {
		return "", NotText
	}
	return s, OK
}

// Text is a text field of a save, where "left out" (not changed), null
// (clear it) and text are three different things (phase 9). The zero Text
// was never sent.
type Text struct {
	s       string
	problem Problem
	read    bool
}

// NewText wraps text.
func NewText(s string) Text { return Text{s: s, read: true} }

// Sent says whether the field was in the JSON at all, null included.
func (x Text) Sent() bool { return x.read }

// Null says whether the field was sent as null.
func (x Text) Null() bool { return x.read && x.problem == Missing }

// Problem is OK for text, Missing for null or a field not sent, NotText for
// a number, true/false, a list or an object.
func (x Text) Problem() Problem {
	if !x.read {
		return Missing
	}
	return x.problem
}

// Value is the text; empty unless Problem is OK.
func (x Text) Value() string { return x.s }

// MarshalJSON writes the text.
func (x Text) MarshalJSON() ([]byte, error) { return json.Marshal(x.s) }

// UnmarshalJSON reads text, or null.
func (x *Text) UnmarshalJSON(b []byte) error {
	*x = Text{read: true}
	x.s, x.problem = text(b)
	return nil
}
