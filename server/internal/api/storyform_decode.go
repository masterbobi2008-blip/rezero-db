package api

import (
	"encoding/json"
	"errors"
	"slices"
)

// The story form's bodies are read strictly (phase 36). Go fills a missing or
// null field with an empty value, which the form would take for "cleared": a
// body the contract does not allow is unreadable instead. Written by hand next
// to the generated types; the lists follow the contract's `required`.

var errIncomplete = errors.New("a part of the body is missing")

// whole checks that an object holds every required key, and that of the keys
// the contract names (required and optional) only the nullable ones are null.
// Other keys are allowed by the contract and ignored.
func whole(data []byte, required, optional []string, nullable ...string) error {
	var keys map[string]json.RawMessage
	if err := json.Unmarshal(data, &keys); err != nil {
		return err
	}
	for _, key := range required {
		if _, ok := keys[key]; !ok {
			return errIncomplete
		}
	}
	for _, key := range slices.Concat(required, optional) {
		if string(keys[key]) == "null" && !slices.Contains(nullable, key) {
			return errIncomplete
		}
	}
	return nil
}

// UnmarshalJSON reads a whole set of the form's values.
func (v *StoryFormValues) UnmarshalJSON(data []byte) error {
	err := whole(data, []string{
		"name", "arc", "status", "placement", "pages", "source", "period",
		"book", "camp", "focusNote", "people", "places", "notes",
	}, []string{"rating", "drafts", "noteUnscored", "noteRated", "library"},
		"arc", "placement", "source", "period", "book", "camp")
	if err != nil {
		return err
	}
	type plain StoryFormValues
	if err := json.Unmarshal(data, (*plain)(v)); err != nil {
		return err
	}
	if !v.Status.Valid() {
		return errIncomplete
	}
	return nil
}

// UnmarshalJSON reads the rating on the Current version.
func (r *StoryFormRating) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"values", "ratedOn", "datePicked"}, nil, "ratedOn"); err != nil {
		return err
	}
	type plain StoryFormRating
	return json.Unmarshal(data, (*plain)(r))
}

// UnmarshalJSON reads a draft's values.
func (d *StoryFormDraft) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"version", "values"}, nil); err != nil {
		return err
	}
	type plain StoryFormDraft
	return json.Unmarshal(data, (*plain)(d))
}

// UnmarshalJSON reads component codes and their values, none of them null.
func (v *StoryFormRatingValues) UnmarshalJSON(data []byte) error {
	var keys map[string]*string
	if err := json.Unmarshal(data, &keys); err != nil {
		return err
	}
	out := StoryFormRatingValues{}
	for code, value := range keys {
		if value == nil {
			return errIncomplete
		}
		out[code] = *value
	}
	*v = out
	return nil
}

// UnmarshalJSON reads a book, camp or place.
func (r *StoryFormRef) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"name"}, []string{"id"}); err != nil {
		return err
	}
	type plain StoryFormRef
	return json.Unmarshal(data, (*plain)(r))
}

// UnmarshalJSON reads a person and their role.
func (p *StoryFormPerson) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"name", "role"}, []string{"id"}); err != nil {
		return err
	}
	type plain StoryFormPerson
	if err := json.Unmarshal(data, (*plain)(p)); err != nil {
		return err
	}
	if !p.Role.Valid() {
		return errIncomplete
	}
	return nil
}

// UnmarshalJSON reads the body of the form's check.
func (b *StoryFormPreview) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"values"}, []string{"id"}); err != nil {
		return err
	}
	type plain StoryFormPreview
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads the name the library is asked about (phase 39.2).
func (b *LibrarySearch) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"name"}, nil); err != nil {
		return err
	}
	type plain LibrarySearch
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads the body that adds a story.
func (b *StoryFormAdd) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "values"}, nil); err != nil {
		return err
	}
	type plain StoryFormAdd
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads the body that saves a story.
func (b *StoryFormSave) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "start", "values"}, []string{"confirm"}); err != nil {
		return err
	}
	type plain StoryFormSave
	return json.Unmarshal(data, (*plain)(b))
}
