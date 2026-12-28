package api

import "encoding/json"

// The volumes' bodies are read strictly (phase 45), like the story form's: a
// missing "to" would otherwise read as "no volume" and move a story there.

// UnmarshalJSON reads some of a volume's values, none of them null.
func (v *VolumeFields) UnmarshalJSON(data []byte) error {
	if err := whole(data, nil, []string{"pages", "firstTextPage", "edition", "notes"}); err != nil {
		return err
	}
	type plain VolumeFields
	return json.Unmarshal(data, (*plain)(v))
}

// UnmarshalJSON reads a change to a volume.
func (b *VolumeChange) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "start", "values"}, nil); err != nil {
		return err
	}
	type plain VolumeChange
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads whether a volume is in the queue.
func (b *VolumeQueued) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "queued"}, nil); err != nil {
		return err
	}
	type plain VolumeQueued
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads a story's move.
func (b *StoryMove) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "story", "from", "to"}, nil, "from", "to"); err != nil {
		return err
	}
	type plain StoryMove
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads where a story is kept.
func (p *StoryPlace) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"volume", "none", "queueKey"}, nil, "volume", "queueKey"); err != nil {
		return err
	}
	type plain StoryPlace
	return json.Unmarshal(data, (*plain)(p))
}

// UnmarshalJSON reads an undo.
func (u *StoryUndo) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"story", "now", "back"}, nil); err != nil {
		return err
	}
	type plain StoryUndo
	return json.Unmarshal(data, (*plain)(u))
}

// UnmarshalJSON reads the body that puts a story back.
func (b *StoryPutBack) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "undo"}, nil); err != nil {
		return err
	}
	type plain StoryPutBack
	return json.Unmarshal(data, (*plain)(b))
}
