package views

import (
	"strconv"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/wire"
)

// EnglishMost is the most volumes that can be out in English (the database's
// check on core.settings).
const EnglishMost = 46

// Settings is what the Settings page shows of the account (phase 68,
// docs/design/settings-picks.md). What a device keeps for itself isn't here.
func (w *World) Settings() api.SettingsView {
	s := w.d.Settings
	out := api.SettingsView{
		Settings: api.Settings{
			Version: s.Version, ListDensity: api.ListDensity(s.ListDensity),
			ShowAllCovers: s.ShowAllCovers, EnglishVolumes: s.EnglishVolumes,
		},
		EnglishLowest: w.englishLowest(), EnglishMost: EnglishMost,
	}
	if s.PlanningPace.Valid {
		pace := wire.NewDecimal(s.PlanningPace.Decimal)
		out.Settings.PlanningPace = &pace
	}
	if r := w.current; r != nil {
		out.Rubric = &api.SettingsRubric{Code: r.Code, Name: r.Name, Stamp: w.versionStamp(r)}
		if !r.Introduced.IsZero() {
			since := wire.NewDate(r.Introduced)
			out.Rubric.Since = &since
		}
	}
	return out
}

// englishLowest is the volume being read, or the last one finished: what he
// has in his hands is out in English.
func (w *World) englishLowest() int { return max(w.startedVolume(), w.position, 1) }

// CheckEnglishVolumes refuses a number below the volume being read.
func (w *World) CheckEnglishVolumes(n int) error {
	if low := w.englishLowest(); n < low {
		return refuse("englishVolumes", "out_of_range", "You’re reading "+volumeName(low)+", so it can’t be below "+strconv.Itoa(low)+".")
	}
	return nil
}
