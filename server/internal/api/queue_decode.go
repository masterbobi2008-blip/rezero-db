package api

import "encoding/json"

// The queue's bodies are read strictly (phase 43), like the volumes': a
// missing "after" would otherwise read as "the end of the queue".

// UnmarshalJSON reads something typed by hand.
func (t *QueueTyped) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"name", "pages"}, nil); err != nil {
		return err
	}
	type plain QueueTyped
	return json.Unmarshal(data, (*plain)(t))
}

// UnmarshalJSON reads what to add.
func (b *QueueAdd) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "after"}, []string{"volume", "story", "library", "typed"}, "after"); err != nil {
		return err
	}
	type plain QueueAdd
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads a move.
func (b *QueueMove) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "after"}, []string{"version"}); err != nil {
		return err
	}
	type plain QueueMove
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads a new page count.
func (b *QueuePages) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "start", "pages"}, nil); err != nil {
		return err
	}
	type plain QueuePages
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads a new label.
func (b *QueueLabel) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "start", "label"}, nil); err != nil {
		return err
	}
	type plain QueueLabel
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads a pace to save.
func (b *QueuePace) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "pace"}, nil); err != nil {
		return err
	}
	type plain QueuePace
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads a pace to try.
func (b *QueuePaceTry) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"pace"}, nil); err != nil {
		return err
	}
	type plain QueuePaceTry
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads a search.
func (b *QueueSearch) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"text"}, nil); err != nil {
		return err
	}
	type plain QueueSearch
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads which save to undo.
func (b *QueueUndo) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "first"}, []string{"last"}); err != nil {
		return err
	}
	type plain QueueUndo
	return json.Unmarshal(data, (*plain)(b))
}
