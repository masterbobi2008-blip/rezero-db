package api

import "encoding/json"

// The chapter editor's bodies are read strictly (phase 47): a list left out
// would otherwise read as "no parts" and remove every one of them.

// UnmarshalJSON reads one part as it is on the page.
func (p *ChapterTyped) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"kind", "start"}, []string{"id", "number", "label", "title"}); err != nil {
		return err
	}
	type plain ChapterTyped
	if err := json.Unmarshal(data, (*plain)(p)); err != nil {
		return err
	}
	if !p.Kind.Valid() {
		return errIncomplete
	}
	return nil
}

// UnmarshalJSON reads the parts to check.
func (b *ChapterPreview) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"parts"}, []string{"line"}); err != nil {
		return err
	}
	type plain ChapterPreview
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads a volume's parts to save.
func (b *VolumeChaptersSave) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "version", "parts"}, nil); err != nil {
		return err
	}
	type plain VolumeChaptersSave
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads a story's parts and switch to save.
func (b *StoryChaptersSave) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "version", "parts", "track"}, nil); err != nil {
		return err
	}
	type plain StoryChaptersSave
	return json.Unmarshal(data, (*plain)(b))
}
