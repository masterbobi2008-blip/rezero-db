package app

import (
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
)

// The rating's limits are the contract's, in both sides of a save (phase 37).
func TestTheRatingsLimits(t *testing.T) {
	long := "00000000000"
	v := api.StoryFormValues{Rating: &api.StoryFormRating{Values: api.StoryFormRatingValues{}, RatedOn: &long}}
	var preview checker
	preview.formValues(v, nil)
	var save checker
	save.formValues(api.StoryFormValues{}, &v)
	if len(preview.errs) != 1 || len(save.errs) != 1 {
		t.Errorf("a date of 11 characters: %d in a check, %d in what a save started from", len(preview.errs), len(save.errs))
	}
}
