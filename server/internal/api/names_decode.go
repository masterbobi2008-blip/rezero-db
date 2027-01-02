package api

import "encoding/json"

// The names' bodies are read strictly (phase 78), like the volumes': a null
// "also" would otherwise read as "no other names" and clear them.

// UnmarshalJSON reads a name to add.
func (b *NameAdd) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "kind", "name", "also", "first"}, nil); err != nil {
		return err
	}
	type plain NameAdd
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads a new name.
func (b *NameRename) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "stamp", "name"}, nil); err != nil {
		return err
	}
	type plain NameRename
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads the other names.
func (b *NameOthers) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "stamp", "also"}, nil); err != nil {
		return err
	}
	type plain NameOthers
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads whether a name is hidden.
func (b *NameHide) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "stamp", "hidden"}, nil); err != nil {
		return err
	}
	type plain NameHide
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads a merge.
func (b *NameMergeInto) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"opId", "stamp", "into", "intoStamp"}, nil); err != nil {
		return err
	}
	type plain NameMergeInto
	return json.Unmarshal(data, (*plain)(b))
}

// UnmarshalJSON reads the merge to look at first.
func (b *NameMergeAsk) UnmarshalJSON(data []byte) error {
	if err := whole(data, []string{"from", "into"}, nil); err != nil {
		return err
	}
	type plain NameMergeAsk
	return json.Unmarshal(data, (*plain)(b))
}
