package views

import (
	"crypto/sha256"
	"encoding/hex"
	"regexp"
	"strconv"
	"strings"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
)

// What the Rubric page's saves would write (phase 61; 03, "Version rules"),
// worked out on a World read inside the save's own transaction. saves writes
// it down.

// RubricChanged is a save whose page is out of date. Stamp is the part's stamp
// now, for "Save mine instead".
type RubricChanged struct{ Words, Stamp string }

func (e *RubricChanged) Error() string { return "views: the rubric changed elsewhere" }

func versionChanged(r *Rubric) error {
	return &RubricChanged{Words: r.Code + " was changed on another device."}
}

func stampOf(parts ...string) string {
	h := sha256.New()
	for _, p := range parts {
		h.Write([]byte(strconv.Itoa(len(p)) + ":" + p))
	}
	return hex.EncodeToString(h.Sum(nil))[:16]
}

// versionStamp is a version as its plate shows it.
func (w *World) versionStamp(r *Rubric) string {
	return versionStamp(r, r.Status, r.Introduced, w.ratingCounts()[r.ID])
}

func versionStamp(r *Rubric, status string, since calendar.Date, ratings int) string {
	return stampOf(r.Code, r.Name, status, since.String(), whole(ratings))
}

// partStamp is a part as its fields hold it.
func partStamp(c *Component) string {
	all := []string{c.Name, c.Min.String(), c.Max.String(), c.Note, c.Definition}
	for _, i := range c.Items {
		all = append(all, i.Name, i.Worth.String())
	}
	return stampOf(all...)
}

// findRubric finds a version by the code in an address, case ignored.
func (w *World) findRubric(code string) (*Rubric, error) {
	for i := range w.d.Rubrics {
		if strings.EqualFold(w.d.Rubrics[i].Code, code) {
			return &w.d.Rubrics[i], nil
		}
	}
	return nil, ErrNotFound
}

// ratingCounts is how many stories each version rates completely.
func (w *World) ratingCounts() map[string]int {
	counts := map[string]int{}
	for _, s := range w.d.Stories {
		for _, x := range w.d.Ratings[s.Work] {
			if r := w.rubrics[x.Rubric]; r != nil {
				if _, done := rate(r, x.Values); done {
					counts[r.ID]++
				}
			}
		}
	}
	return counts
}

// --- What the page needs for its windows ------------------------------------------

// compare is the small table before "Make Current": today's official numbers
// and what they would be.
func (w *World) compare(r *Rubric) []api.RubricCompare {
	now, after := w.officialNumbers(), (&World{d: w.d, current: r}).officialNumbers()
	out := make([]api.RubricCompare, 0, len(now))
	for i, label := range []string{"Stories with a score", "Stories without a score", "Average score", "At 10.00"} {
		out = append(out, api.RubricCompare{Label: label, Now: now[i], After: after[i]})
	}
	return out
}

// officialNumbers are those of the Current version: scored, unscored, the
// average and how many stand at 10.
func (w *World) officialNumbers() [4]string {
	if w.current == nil {
		return [4]string{"0", whole(len(w.d.Stories)), "–", "0"}
	}
	ranked, _, unscored := w.ranked()
	average, at10 := "–", 0
	if len(ranked) > 0 {
		average = w.averageScore(ranked)
	}
	for _, x := range ranked {
		if rounding.Round(x.Score, w.current.Decimals).Equal(ten) {
			at10++
		}
	}
	return [4]string{whole(len(ranked)), whole(len(unscored)), average, whole(at10)}
}

func deleteTitle(r *Rubric, ratings int) string {
	switch {
	case r.Status != "draft":
		return ""
	case ratings == 0:
		return "Delete " + r.Code + "?"
	}
	return "Delete " + r.Code + " and its " + whole(ratings) + " " + plural(ratings, "rating") + "?"
}

// partEdit is a part as its fields open.
func (w *World) partEdit(r *Rubric, c *Component) api.RubricPartEdit {
	out := api.RubricPartEdit{
		Stamp: partStamp(c), Name: c.Name, NameFixed: w.anyValues(r), From: minus(c.Min.String()), To: minus(c.Max.String()),
		Items: []api.RubricItemTyped{}, Note: c.Note,
	}
	for _, i := range c.Items {
		out.Items = append(out.Items, api.RubricItemTyped{Name: i.Name, Worth: shownValue(i.Worth, 2)})
	}
	if len(c.Items) == 0 {
		out.Text = c.Definition
	}
	return out
}

func (w *World) anyValues(r *Rubric) bool {
	for _, list := range w.d.Ratings {
		for _, x := range list {
			if x.Rubric == r.ID && len(x.Values) > 0 {
				return true
			}
		}
	}
	return false
}

// --- Adding a Draft ------------------------------------------------------------------

const (
	maxRubricCode = 12
	mostWorth     = 100 // a range and an item stay inside −100 to 100
)

// rubricCode is what a code may look like: it stands in the page's address.
var rubricCode = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]*$`)

// rubricNumber reads a typed range end or worth: two decimals at most, within
// what the database holds.
func rubricNumber(typed string) (decimal.Decimal, string) {
	d, ok := parseValue(typed)
	switch most := decimal.NewFromInt(mostWorth); {
	case !ok:
		return d, "Type a number, for example 5."
	case !rounding.Round(d, 2).Equal(d):
		return d, "Use two decimals at most."
	case d.Abs().GreaterThan(most):
		return d, "Keep it between −100 and 100."
	}
	return d, ""
}

func squeeze(s string) string { return strings.Join(strings.Fields(s), " ") }

// PlanAddRubric is a new Draft with everything it starts with.
func (w *World) PlanAddRubric(code, name, formula string, typed []api.RubricPartTyped) (Rubric, error) {
	var bad []api.FieldError
	add := func(field, code, message string) {
		bad = append(bad, api.FieldError{Field: field, Code: code, Message: message})
	}
	r := Rubric{Code: strings.TrimSpace(code), Name: squeeze(name), Status: "draft", Formula: formula, Decimals: 2}
	if had, err := w.findRubric(r.Code); err == nil {
		add("code", "taken", "You already have a "+had.Code+".")
	} else if len(r.Code) > maxRubricCode || !rubricCode.MatchString(r.Code) || strings.EqualFold(r.Code, "new") {
		add("code", "bad_format", "Give it a short code, for example "+w.nextCode()+".")
	}
	if r.Name == "" {
		add("name", "missing", "Give it a name.")
	}
	like := w.likeV3()
	if formula == "v3" {
		if like == nil || len(typed) != len(like.Components) {
			add("parts", "out_of_range", "Like v3 has v3’s four parts.")
			return r, &Refused{Problems: bad}
		}
		r.Definition = like.Definition
	}
	partly := len(typed) == 0
	names := map[string]bool{}
	codes := map[string]bool{}
	for i, p := range typed {
		c := Component{Name: squeeze(p.Name), Role: "additive"}
		if formula == "v3" {
			c = like.Components[i]
			c.ID = ""
		}
		low, lowBad := rubricNumber(p.From)
		high, highBad := rubricNumber(p.To)
		c.Min, c.Max = low, high
		partly = partly || c.Name == "" || lowBad != "" || highBad != "" || !low.LessThan(high)
		if key := strings.ToLower(c.Name); names[key] && key != "" {
			add("parts", "taken", "You already have a part called "+c.Name+".")
		} else {
			names[key] = true
		}
		if formula != "v3" {
			c.Code = partCode(c.Name, i, codes)
		}
		r.Components = append(r.Components, c)
	}
	if partly {
		add("parts", "out_of_range", "Each part needs a name, and its To must be higher than its From.")
	}
	if len(bad) > 0 {
		return r, &Refused{Problems: bad}
	}
	return r, nil
}

// likeV3 is what "Like v3" copies: v3 itself.
func (w *World) likeV3() *Rubric {
	if r := w.rubricByCode("v3"); r != nil && r.Formula == "v3" {
		return r
	}
	return nil
}

// rubricLike is what "Add Draft" opens with for "Like v3".
func (w *World) rubricLike() *api.RubricLike {
	r := w.likeV3()
	if r == nil {
		return nil
	}
	out := &api.RubricLike{Formula: rubricFormula(r), Parts: []api.RubricPartTyped{}}
	for _, c := range r.Components {
		out.Parts = append(out.Parts, api.RubricPartTyped{Name: c.Name, From: minus(c.Min.String()), To: minus(c.Max.String())})
	}
	return out
}

// nextCode is the first free one of v5, v6 and so on: the example in the error.
func (w *World) nextCode() string {
	for n := 5; ; n++ {
		code := "v" + strconv.Itoa(n)
		if _, err := w.findRubric(code); err != nil {
			return code
		}
	}
}

// partCode is a part's name as a word for the address, unlike the others'.
func partCode(name string, at int, used map[string]bool) string {
	code := strings.Trim(notCode.ReplaceAllString(strings.ToLower(name), "-"), "-")
	if len(code) > 40 {
		code = strings.Trim(code[:40], "-")
	}
	if code == "" || used[code] {
		code = strings.Trim(code+"-"+strconv.Itoa(at+1), "-")
	}
	if _, err := strconv.Atoi(code); err == nil {
		code = "part-" + code
	}
	used[code] = true
	return code
}

var notCode = regexp.MustCompile(`[^a-z0-9]+`)

// RubricDraftFormula is the formula of a sum while its parts are typed.
func RubricDraftFormula(typed []api.RubricPartTyped) api.RubricDraftFormula {
	out := api.RubricDraftFormula{}
	var names []string
	low, high, complete := decimal.Zero, decimal.Zero, len(typed) > 0
	for _, p := range typed {
		if name := squeeze(p.Name); name != "" {
			names = append(names, name)
		}
		from, fromBad := rubricNumber(p.From)
		to, toBad := rubricNumber(p.To)
		complete = complete && fromBad == "" && toBad == "" && from.LessThan(to)
		low, high = low.Add(from), high.Add(to)
	}
	if len(names) > 0 {
		out.Line = "Score = " + strings.Join(names, " + ")
	}
	if complete {
		out.Range = "From " + minus(low.String()) + " to " + minus(high.String()) + ", kept between 0 and 10."
	}
	return out
}

// --- The other saves -------------------------------------------------------------------

// RubricRename is a version's new name.
type RubricRename struct{ ID, Code, Old, New string }

// PlanRenameRubric is "Rename".
func (w *World) PlanRenameRubric(code, stamp, name string) (RubricRename, error) {
	r, err := w.findRubric(code)
	if err != nil {
		return RubricRename{}, err
	}
	if name = squeeze(name); name == "" {
		return RubricRename{}, refuse("name", "missing", "Give it a name.")
	}
	if stamp != w.versionStamp(r) {
		return RubricRename{}, versionChanged(r)
	}
	return RubricRename{ID: r.ID, Code: r.Code, Old: r.Name, New: name}, nil
}

// PlanRubricSince is the date Settings shows (phase 68): the Current version's,
// never after today. It changes no score (03, "Version rules").
func (w *World) PlanRubricSince(code, stamp string, since calendar.Date) (*Rubric, error) {
	r, err := w.findRubric(code)
	if err != nil {
		return nil, err
	}
	if since.After(w.today) {
		return nil, refuse("since", "after_today", "This date can’t be after today.")
	}
	if r != w.current || stamp != w.versionStamp(r) {
		return nil, versionChanged(r)
	}
	return r, nil
}

// RubricSwitch is another version made Current: the one that leaves, the one
// that comes, and the dates they have afterwards.
type RubricSwitch struct {
	From, To           *Rubric
	FromStatus         string
	FromSince, ToSince calendar.Date
	Saved              api.RubricSaved
}

// PlanMakeCurrent is "Make Current" and its Undo. Introduced on is set if
// empty (03); the Undo takes a date away that its save had set and gives a Draft
// its place back, so everything is as it was.
func (w *World) PlanMakeCurrent(code string, ask api.RubricMakeCurrent) (RubricSwitch, error) {
	r, err := w.findRubric(code)
	if err != nil {
		return RubricSwitch{}, err
	}
	if w.current == nil || !strings.EqualFold(w.current.Code, ask.Now) || r == w.current || ask.Stamp != w.versionStamp(r) {
		return RubricSwitch{}, versionChanged(r)
	}
	p := RubricSwitch{From: w.current, To: r, FromStatus: "archived", FromSince: w.current.Introduced, ToSince: r.Introduced}
	dated := r.Introduced.IsZero()
	if dated {
		p.ToSince = w.today
	}
	if ask.Undo && ask.Undated && p.FromSince == w.today {
		p.FromSince = calendar.Date{}
		if ask.Draft {
			p.FromStatus = "draft"
		}
	}
	p.Saved = api.RubricSaved{Code: r.Code, Message: r.Code + " is Current"}
	if ask.Undo {
		p.Saved.Message += " again"
		return p, nil
	}
	p.Saved.Undo = &api.RubricUndo{
		Code: p.From.Code, Now: r.Code, Undated: dated, Draft: r.Status == "draft",
		Stamp: versionStamp(p.From, "archived", p.FromSince, w.ratingCounts()[p.From.ID]),
	}
	return p, nil
}

// PlanDeleteRubric is "Delete Draft": the version's ID and its code.
func (w *World) PlanDeleteRubric(code, stamp string) (*Rubric, error) {
	r, err := w.findRubric(code)
	if err != nil {
		return nil, err
	}
	if r.Status != "draft" {
		return nil, refuse("code", "out_of_range", "Only a Draft can be deleted.")
	}
	if stamp != w.versionStamp(r) {
		return nil, versionChanged(r)
	}
	return r, nil
}

// PartGiven is what was given to a part: how many values with its version, and
// its own lowest and highest one.
type PartGiven struct {
	Version         int
	Any             bool
	Lowest, Highest decimal.Decimal
}

// RubricPart is a part and its version, by their codes.
func (w *World) RubricPart(code, part string) (*Rubric, *Component, error) {
	r, err := w.findRubric(code)
	if err != nil {
		return nil, nil, err
	}
	for i := range r.Components {
		if strings.EqualFold(r.Components[i].Code, part) {
			return r, &r.Components[i], nil
		}
	}
	return nil, nil, ErrNotFound
}

// PlanRubricPart is a part as "Save changes" leaves it.
func PlanRubricPart(r *Rubric, was *Component, given PartGiven, ask api.RubricPartChange) (Component, error) {
	var bad []api.FieldError
	add := func(field, code, message string) {
		bad = append(bad, api.FieldError{Field: field, Code: code, Message: message})
	}
	c := *was
	c.Name, c.Note, c.Items = squeeze(ask.Name), strings.TrimSpace(ask.Note), nil
	switch {
	case c.Name == "":
		add("name", "missing", "Give it a name.")
	case c.Name != was.Name && given.Version > 0:
		add("name", "out_of_range", "Its name can’t change once a story is rated with "+r.Code+".")
	}
	for _, other := range r.Components {
		if other.ID != was.ID && strings.EqualFold(other.Name, c.Name) {
			add("name", "taken", "You already have a part called "+other.Name+".")
		}
	}
	low, lowBad := rubricNumber(ask.From)
	high, highBad := rubricNumber(ask.To)
	c.Min, c.Max = low, high
	if lowBad == "" && given.Any && low.GreaterThan(given.Lowest) {
		lowBad = "You’ve already given " + shownValue(given.Lowest, 2) + ", so this can’t be higher."
	}
	if highBad == "" && given.Any && high.LessThan(given.Highest) {
		highBad = "You’ve already given " + shownValue(given.Highest, 2) + ", so this can’t be lower."
	}
	if lowBad == "" && highBad == "" && !low.LessThan(high) {
		highBad = "To must be higher than From."
	}
	if lowBad != "" {
		add("from", "out_of_range", lowBad)
	}
	if highBad != "" {
		add("to", "out_of_range", highBad)
	}
	wrong := ""
	for _, typed := range ask.Items {
		name := squeeze(typed.Name)
		if name == "" && strings.TrimSpace(typed.Worth) == "" {
			continue
		}
		worth, worthBad := rubricNumber(typed.Worth)
		switch {
		case name == "" || worthBad != "" || worth.IsZero():
			wrong = "Each item needs a name and what it’s worth, for example 0.5 or −1."
		default:
			c.Items = append(c.Items, RubricItem{Name: name, Worth: worth})
		}
	}
	if wrong != "" {
		add("items", "out_of_range", wrong)
	}
	// Its old text shows only without items, so only then the page sent it.
	if len(was.Items) == 0 {
		c.Definition = strings.TrimSpace(ask.Text)
	}
	if len(bad) > 0 {
		return c, &Refused{Problems: bad}
	}
	if stamp := partStamp(was); ask.Stamp != stamp {
		return c, &RubricChanged{Words: was.Name + " was changed on another device.", Stamp: stamp}
	}
	return c, nil
}
