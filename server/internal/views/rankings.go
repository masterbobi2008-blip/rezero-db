package views

import (
	"cmp"
	"maps"
	"slices"
	"strconv"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/scoring"
)

// Rankings is every scored side story in rank order (04, "Rankings"; phase
// 41). The page keeps the whole list and counts places inside a filter from
// the overall ranks: two stories are tied exactly when their ranks are equal,
// so no score is compared in the browser.
func (w *World) Rankings() api.RankingsView {
	v := api.RankingsView{
		Stories: []api.RankedStory{}, Unscored: []api.UnrankedStory{},
		Groups: []api.RankingsGroup{}, Arcs: []api.ArcRef{},
	}
	if w.current != nil {
		v.Rubric = rubricRef(w.current)
	}
	arcs := map[int]bool{}
	camps := map[string]api.EntityRef{}
	stories := map[string]Story{}
	entries := []scoring.Entry{}
	for _, s := range w.d.Stories {
		arcs[s.BannerArc] = true
		var campID *string
		if camp := w.entity(s.Camp); camp != nil {
			camps[camp.Id] = *camp
			campID = &camp.Id
		}
		r, ok := w.currentScore(s.Work)
		if !ok {
			v.Unscored = append(v.Unscored, api.UnrankedStory{
				Id: s.Work, Title: w.d.Works[s.Work].Title, Status: api.StoryStatus(s.Status),
				Arc: s.BannerArc, CampId: campID,
			})
			continue
		}
		stories[s.Work] = s
		entries = append(entries, scoring.Entry{ID: s.Work, Score: r.Score, Uncapped: r.Uncapped})
	}
	// Rank keeps the order it is given within a tie: by name.
	slices.SortFunc(entries, func(a, b scoring.Entry) int {
		return byTitle(w.d.Works[a.ID].Title, a.ID, w.d.Works[b.ID].Title, b.ID)
	})
	slices.SortFunc(v.Unscored, func(a, b api.UnrankedStory) int { return byTitle(a.Title, a.Id, b.Title, b.Id) })
	for _, r := range scoring.Rank(entries) {
		v.Stories = append(v.Stories, w.rankedStory(stories[r.ID], r))
	}
	if n := len(v.Stories); n > 0 {
		v.Subtitle = some(storiesText(n) + " scored with " + w.current.Code)
	}
	for _, b := range slices.Backward(scoring.Bands) {
		v.Groups = append(v.Groups, api.RankingsGroup{Band: b.Number, Heading: strings.ReplaceAll(b.Range, "–", " to ")})
	}
	for _, n := range slices.Sorted(maps.Keys(arcs)) {
		v.Arcs = append(v.Arcs, api.ArcRef{Number: n, Label: reveal.ArcLabel(n)})
	}
	v.Camps = byName(camps)
	return v
}

func (w *World) rankedStory(s Story, r scoring.Ranked) api.RankedStory {
	out := api.RankedStory{
		Id: s.Work, Title: w.d.Works[s.Work].Title, Status: api.StoryStatus(s.Status), Arc: s.BannerArc,
		Rank:      r.Rank,
		Score:     line(scoring.Result{Score: r.Score, Uncapped: r.Uncapped}, w.current.Decimals),
		Cover:     w.cover(w.gate.StoryCover(s.Work), s.CoverFile),
		CoverKind: api.RankedStoryCoverKindComing,
	}
	if out.Cover.Placeholder != nil {
		out.CoverKind = api.RankedStoryCoverKindHidden
	}
	rest := []string{}
	if s.Placement > 0 {
		rest = append(rest, "after Volume "+strconv.Itoa(s.Placement))
	}
	if camp := w.entity(s.Camp); camp != nil {
		out.CampId = &camp.Id
		rest = append(rest, campLabel(camp.Name))
	}
	out.Detail = some(strings.Join(append([]string{reveal.ArcLabel(s.BannerArc)}, rest...), " · "))
	out.DetailInArc = some(strings.Join(rest, " · "))
	return out
}

func storiesText(n int) string {
	if n == 1 {
		return "1 story"
	}
	return whole(n) + " stories"
}

// byTitle orders by name, case ignored; the ID settles two of the same name.
func byTitle(aTitle, aID, bTitle, bID string) int {
	return cmp.Or(cmp.Compare(strings.ToLower(aTitle), strings.ToLower(bTitle)), cmp.Compare(aID, bID))
}
