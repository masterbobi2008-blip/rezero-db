package views

import (
	"cmp"
	"crypto/sha256"
	"encoding/hex"
	"slices"
	"strconv"
	"strings"

	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// The Characters page (phase 54, docs/design/characters-picks.md). One answer
// for the whole page, every opened character included: the page works nothing
// out, a swap is instant and the copy kept offline is whole.
//
// Only listed names are in it (met and not hidden). A name not met yet leaves
// no trace: no count, no gap. "Hidden by you" is the one place a hidden name
// shows, and only one he met and hid himself (reveal.HiddenByHim).

//
// The Locations page (phase 56, docs/design/locations-picks.md) is the same
// with one wide plate, the others in a story all medium, and words of its own.

// nameKind is what differs between the pages that show names on plates.
type nameKind struct {
	kind     string // as the database has it
	gate     reveal.EntityKind
	noun     string // "character"; its plural takes an s
	verb     string // "met": "First met in Volume 1", "met so far"
	saw      string // "in the order you met them"
	everyone string // the one group of another order, "Everyone else"
	leads    int    // how many stand on the larger plates
	places   bool   // one wide plate, medium ones, "The" skipped by name
}

var (
	characters = nameKind{kind: "character", gate: reveal.Character, noun: "character", verb: "met", saw: "met", everyone: "Everyone", leads: 7}
	locations  = nameKind{kind: "location", gate: reveal.Location, noun: "place", verb: "seen", saw: "saw", everyone: "Everywhere", leads: 1, places: true}
)

// leadStories is how many stories a name needs to lead.
const leadStories = 2

// nameScoreDecimals is how an average or a best score shows on a plate.
const nameScoreDecimals = 1

// Characters is the Characters page.
func (w *World) Characters() api.NamesView { return w.namesView(characters) }

// Locations is the Locations page.
func (w *World) Locations() api.NamesView { return w.namesView(locations) }

// nameFacts is one listed name with everything its plate and its panel say.
type nameFacts struct {
	card    api.NameCard
	stories int
	first   int             // the finished volume it was first met in; 0 when none
	side    bool            // first met in the side stories
	average decimal.Decimal // of its scored stories, exact
	scored  int
}

func (w *World) namesView(k nameKind) api.NamesView {
	stories, order := w.nameStories()
	in := w.linksByName()
	list := []nameFacts{}
	for _, e := range w.gate.ListedEntities(k.gate) {
		list = append(list, w.nameFacts(k, e, in[e.ID], stories, order))
	}
	steps := nameSteps(list)
	slices.SortFunc(list, mostStories)

	n := len(list)
	tail := k.verb + " so far"
	v := api.NamesView{
		Count: whole(n), Noun: plural(n, k.noun), Tail: tail,
		Title: count(n, k.noun) + " " + tail, Short: count(n, k.noun),
		Leads: []string{}, Names: []api.NameCard{}, Stories: stories, Steps: steps,
		Hidden: w.hiddenNames(k, in), Firsts: w.firstChoices(),
	}
	if len(v.Firsts) > 0 {
		v.First = v.Firsts[0].Value
	}
	var rest []nameFacts
	for i, f := range list {
		leads := i < k.leads && f.stories >= leadStories
		if leads && k.places {
			f.card.NextBest = bestLeft(f.card.Opened.Stories, stories)
		}
		v.Names = append(v.Names, f.card)
		if leads {
			v.Leads = append(v.Leads, f.card.Id)
		} else {
			rest = append(rest, f)
		}
	}
	v.Sorts = nameSorts(k, rest, len(v.Leads) > 0)
	return v
}

// bestLeft is the first story still to read; they come best score first.
func bestLeft(in []api.NameEntry, stories []api.NameStory) *int {
	for _, e := range in {
		if stories[e.Story].Part == api.NameStoryPartToRead {
			return &e.Story
		}
	}
	return nil
}

// nameStories is every side story once, best score first (Rankings' order) and
// the ones without a score last, by name; order is each one's place in it.
func (w *World) nameStories() (list []api.NameStory, order map[string]int) {
	list, order = []api.NameStory{}, map[string]int{}
	add := func(s Story) *api.NameStory {
		order[s.Work] = len(list)
		x := api.NameStory{
			Id: s.Work, Title: w.d.Works[s.Work].Title, Status: api.StoryStatus(s.Status),
			Part: storyPart(s), Words: nameStatusWords(s.Status),
		}
		if s.Placement > 0 {
			x.After = some("After Volume " + strconv.Itoa(s.Placement))
		}
		list = append(list, x)
		return &list[len(list)-1]
	}
	ranked, stories, unscored := w.ranked()
	for _, r := range ranked {
		sc := score(r.Score, w.current.Decimals)
		add(stories[r.ID]).Score = &sc
	}
	for _, s := range unscored {
		add(s)
	}
	return list, order
}

func storyPart(s Story) api.NameStoryPart {
	switch {
	case toRead(s):
		return api.NameStoryPartToRead
	case s.Status == "completed":
		return api.NameStoryPartRead
	}
	return api.NameStoryPartLeftOut
}

func nameStatusWords(status string) string {
	switch status {
	case "reading":
		return "Reading now"
	case "completed":
		return "Completed"
	case "bypassed":
		return "Bypassed"
	case "dropped":
		return "Dropped"
	}
	return "Upcoming"
}

// inStory is one story a name is linked to.
type inStory struct{ work, role string }

func (w *World) linksByName() map[string][]inStory {
	out := map[string][]inStory{}
	for _, s := range w.d.Stories {
		for _, l := range w.d.Links[s.Work] {
			out[l.Entity] = append(out[l.Entity], inStory{work: s.Work, role: l.Role})
		}
	}
	return out
}

func (w *World) nameFacts(k nameKind, e reveal.Entity, in []inStory, stories []api.NameStory, order map[string]int) nameFacts {
	f := nameFacts{stories: len(in), first: w.gate.FirstSeenVolume(e.ID), average: decimal.Zero}
	also := append([]string{}, w.gate.Aliases(e.ID)...)
	f.card = api.NameCard{
		Id: e.ID, Stamp: nameStamp(e.Name, also, false), Name: e.Name, Also: also, Words: "no side story",
	}
	switch {
	case f.first > 0:
		n := strconv.Itoa(f.first)
		f.card.Met = &api.NameMet{Words: "First " + k.verb + " in Volume " + n, Short: "Vol. " + n}
	case w.gate.FirstSeen(e.ID) == "Side stories":
		f.side = true
		f.card.Met = &api.NameMet{Words: "First " + k.verb + " in the side stories", Short: "Side"}
	}
	if len(in) == 0 {
		return f
	}
	bestFirst(in, stories, order)
	o := w.openedName(in, order)
	f.average, f.scored = o.average, o.scored
	switch {
	case o.left > 0:
		f.card.Left = some(whole(o.left) + " still to read")
	case o.done == len(in):
		f.card.Left = some("all read")
	default:
		f.card.Left = some("nothing left")
	}
	f.card.Words, f.card.Count, f.card.Share = storiesText(len(in)), some(whole(len(in))), &o.share
	f.card.Average, f.card.Opened = o.shown, &o.opened
	if k.places {
		f.card.WordsMet = some(f.card.Words)
		if f.first > 0 {
			f.card.WordsMet = some(f.card.Words + ", Volume " + strconv.Itoa(f.first))
		} else if f.side {
			f.card.WordsMet = some(f.card.Words + ", Side stories")
		}
	}
	return f
}

// openedStories is what the stories of one name, or one camp, add up to.
type openedStories struct {
	opened     api.NameOpened
	share      wire.Decimal
	done, left int
	average    decimal.Decimal // of the scored ones, exact
	shown      *api.Score      // the same, as it shows; nil without a score
	scored     int
}

// openedName is one name opened: its stories (in the order given), and what
// is above them. There is at least one.
func (w *World) openedName(in []inStory, order map[string]int) openedStories {
	o := openedStories{average: decimal.Zero}
	var (
		opened           = api.NameOpened{Facts: []string{}, Stories: []api.NameEntry{}, OpensOn: api.NameOpenedOpensOnAll}
		counts           = map[string]int{}
		main, supporting int
		read, pages      int
		best             = decimal.Zero
		sum              = decimal.Zero
	)
	for _, x := range in {
		s := w.storyByWork[x.work]
		counts[s.Status]++
		entry := api.NameEntry{Story: order[x.work]}
		switch x.role {
		case "main":
			main++
			entry.Role = some(api.NameEntryRoleMain)
		case "supporting":
			supporting++
			entry.Role = some(api.NameEntryRoleSupporting)
		}
		opened.Stories = append(opened.Stories, entry)
		if book, ok := w.asWork(x.work); ok {
			p := w.progress(book)
			read, pages = read+p.PagesRead, pages+p.TextPages
		}
		if r, ok := w.currentScore(x.work); ok {
			if o.scored == 0 || r.Score.GreaterThan(best) {
				best = r.Score
			}
			o.scored++
			sum = sum.Add(r.Score)
		}
	}
	done, left := counts["completed"], counts["upcoming"]+counts["reading"]
	opened.Counts = api.NameCounts{ToRead: whole(left), Read: whole(done), All: whole(len(in))}
	switch {
	case left > 0:
		opened.OpensOn = api.NameOpenedOpensOnToRead
	case done > 0:
		opened.OpensOn = api.NameOpenedOpensOnRead
	}
	opened.Facts = append(opened.Facts, parts(
		part{done, "read"}, part{left, "still to read"}, part{counts["bypassed"], "bypassed"}, part{counts["dropped"], "dropped"}))
	if pages > 0 {
		opened.Facts = append(opened.Facts, whole(read)+" of "+count(pages, "page")+" read")
	}
	if roles := roleWords(main, supporting); roles != "" {
		opened.Facts = append(opened.Facts, roles)
	}
	if o.scored > 0 {
		o.average = rounding.Div(sum, decimal.NewFromInt(int64(o.scored)))
		average, top := score(o.average, nameScoreDecimals), score(best, nameScoreDecimals)
		o.shown, opened.Best = &average, &top
	}
	o.share = wire.NewDecimal(journey.Share(decimal.NewFromInt(int64(done)), decimal.NewFromInt(int64(len(in)))))
	o.opened, o.done, o.left = opened, done, left
	return o
}

// bestFirst is the order of an opened name's stories: best score first, and
// the ones left out after all others.
func bestFirst(in []inStory, stories []api.NameStory, order map[string]int) {
	slices.SortFunc(in, func(a, b inStory) int {
		return cmp.Or(
			cmp.Compare(leftOutLast(stories[order[a.work]]), leftOutLast(stories[order[b.work]])),
			cmp.Compare(order[a.work], order[b.work]))
	})
}

func leftOutLast(s api.NameStory) int {
	if s.Part == api.NameStoryPartLeftOut {
		return 1
	}
	return 0
}

type part struct {
	n     int
	words string
}

// parts is "18 read, 27 still to read"; a part of none is left out.
func parts(list ...part) string {
	var out []string
	for _, p := range list {
		if p.n > 0 {
			out = append(out, whole(p.n)+" "+p.words)
		}
	}
	return strings.Join(out, ", ")
}

func roleWords(main, supporting int) string {
	switch {
	case main > 0 && supporting > 0:
		return "Main in " + whole(main) + ", supporting in " + whole(supporting)
	case main > 0:
		return "Main in " + whole(main)
	case supporting > 0:
		return "Supporting in " + whole(supporting)
	}
	return ""
}

// metOrder is when he met a name: by finished volume, then the side stories,
// then the ones it isn't known of.
func (f nameFacts) metOrder() int {
	switch {
	case f.first > 0:
		return f.first
	case f.side:
		return unknownFirst - 1
	}
	return unknownFirst
}

const unknownFirst = 1 << 20

func byName2(a, b nameFacts) int { return byTitle(a.card.Name, a.card.Id, b.card.Name, b.card.Id) }

// byPlaceName skips "The": The Archive stands under A.
func byPlaceName(a, b nameFacts) int {
	return byTitle(withoutThe(a.card.Name), a.card.Id, withoutThe(b.card.Name), b.card.Id)
}

func withoutThe(name string) string {
	if rest, ok := strings.CutPrefix(strings.ToLower(name), "the "); ok {
		return rest
	}
	return name
}

// mostStories is the page's own order: most stories first, then the one met
// first, then by name.
func mostStories(a, b nameFacts) int {
	return cmp.Or(cmp.Compare(b.stories, a.stories), cmp.Compare(a.metOrder(), b.metOrder()), byName2(a, b))
}

// nameSteps gives each name its step in the opening: one for every volume
// somebody was first met in, and one more for everyone else.
func nameSteps(list []nameFacts) int {
	var volumes []int
	for _, f := range list {
		if !slices.Contains(volumes, min(f.metOrder(), unknownFirst-1)) {
			volumes = append(volumes, min(f.metOrder(), unknownFirst-1))
		}
	}
	slices.Sort(volumes)
	for i := range list {
		list[i].card.Step = slices.Index(volumes, min(list[i].metOrder(), unknownFirst-1))
	}
	return len(volumes)
}

func nameIDs(list []nameFacts) []string {
	out := []string{}
	for _, f := range list {
		out = append(out, f.card.Id)
	}
	return out
}

// nameSorts is everyone but the leads in the four orders. By number of stories
// they stand in groups; another way they are one group, and the leads stay.
// Places in a story are medium plates without a heading, and the ones in none
// come after them in every order.
func nameSorts(k nameKind, rest []nameFacts, leads bool) []api.NameSort {
	groups := []api.NameGroup{}
	add := func(to *[]api.NameGroup, plates api.NameGroupPlates, heading, words string, list []nameFacts) {
		if len(list) == 0 {
			return
		}
		g := api.NameGroup{Plates: plates, Names: nameIDs(list)}
		if heading != "" {
			g.Heading, g.Words = &heading, &words
		}
		*to = append(*to, g)
	}
	const inNone = "In no side story"
	byStories := func(heading string, in func(nameFacts) bool) {
		list := only(rest, in)
		add(&groups, api.Small, heading, count(len(list), k.noun), list)
	}
	inStories := func(f nameFacts) bool { return f.stories > 0 }
	none := func(f nameFacts) bool { return f.stories == 0 }
	if k.places {
		add(&groups, api.Medium, "", "", only(rest, inStories))
	} else {
		byStories("In several stories", func(f nameFacts) bool { return f.stories > 1 })
		byStories("In one story", func(f nameFacts) bool { return f.stories == 1 })
	}
	byStories(inNone, none)

	heading := k.everyone
	if leads {
		heading += " else"
	}
	byName := byName2
	if k.places {
		byName = byPlaceName
	}
	one := func(key api.NameSortKey, label, words string, order func(a, b nameFacts) int) api.NameSort {
		s := api.NameSort{Key: key, Label: label, Groups: []api.NameGroup{}}
		sorted := slices.SortedFunc(slices.Values(rest), order)
		if k.places {
			add(&s.Groups, api.Medium, heading, words, only(sorted, inStories))
			last := only(sorted, none)
			add(&s.Groups, api.Small, inNone, count(len(last), k.noun), last)
			return s
		}
		add(&s.Groups, api.Small, heading, words, sorted)
		return s
	}
	return []api.NameSort{
		{Key: api.NameSortKeyStories, Label: "Most stories", Groups: groups},
		one(api.NameSortKeyName, "Name", "A to Z", byName),
		one(api.NameSortKeyMet, "First "+k.verb, "in the order you "+k.saw+" them", func(a, b nameFacts) int {
			return cmp.Or(cmp.Compare(a.metOrder(), b.metOrder()), byName(a, b))
		}),
		one(api.NameSortKeyAverage, "Average", "best average first", func(a, b nameFacts) int {
			switch {
			case a.scored > 0 && b.scored > 0:
				return cmp.Or(b.average.Cmp(a.average), byName(a, b))
			case a.scored > 0:
				return -1
			case b.scored > 0:
				return 1
			}
			return byName(a, b)
		}),
	}
}

func only(list []nameFacts, in func(nameFacts) bool) []nameFacts {
	var out []nameFacts
	for _, f := range list {
		if in(f) {
			out = append(out, f)
		}
	}
	return out
}

// hiddenNames is "Hidden by you".
func (w *World) hiddenNames(k nameKind, in map[string][]inStory) []api.NameHidden {
	out := []api.NameHidden{}
	for _, e := range w.d.Entities {
		if e.Kind != k.kind || !w.gate.HiddenByHim(e.ID) {
			continue
		}
		words := "in no side story"
		if n := len(in[e.ID]); n > 0 {
			words = storiesText(n)
		}
		out = append(out, api.NameHidden{Id: e.ID, Stamp: nameStamp(e.Name, e.Aliases, true), Name: e.Name, Words: words})
	}
	slices.SortFunc(out, func(a, b api.NameHidden) int { return byTitle(a.Name, a.Id, b.Name, b.Id) })
	return out
}

// sideStoriesFirst is what a save sends for "Side stories".
const sideStoriesFirst = ""

// firstChoices is "First met in": the finished volumes and the one he is in,
// the latest first, then the side stories.
func (w *World) firstChoices() []api.NameFirst {
	out := []api.NameFirst{}
	for n := max(w.position, w.startedVolume()); n > 0; n-- {
		out = append(out, api.NameFirst{Value: strconv.Itoa(n), Label: "Volume " + strconv.Itoa(n)})
	}
	return append(out, api.NameFirst{Value: sideStoriesFirst, Label: "Side stories"})
}

// nameStamp is what a name looks like, as a save compares it: its spelling,
// its other names in order, and whether it is hidden. It is made from what he
// can see alone, so nothing else that happened to the row shows in it.
func nameStamp(name string, also []string, hidden bool) string {
	h := sha256.New()
	for _, part := range append([]string{strconv.FormatBool(hidden), name}, also...) {
		h.Write([]byte(strconv.Itoa(len(part)) + ":" + part))
	}
	return hex.EncodeToString(h.Sum(nil))[:16]
}
