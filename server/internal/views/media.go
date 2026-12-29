package views

import (
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/reveal"
)

// Covers and files (phase 38, D6 DB3). The cover rule is decided here and
// nowhere else: a picture's address is written only for a cover that may be
// shown, and the media service asks FileVisible before it sends a byte.

// mediaPath is where the media service serves a file.
const mediaPath = "/api/v1/media/files/"

// cover is a cover as a list sends it. own is the story's own cover file,
// empty for anything else.
func (w *World) cover(c reveal.Cover, own string) api.Cover {
	out := api.Cover{Shown: c.Show}
	if c.Placeholder != "" {
		out.Placeholder = &c.Placeholder
	}
	out.Image = w.coverImage(c, own)
	return out
}

// coverImage is the address of a shown cover's small picture; nil for a
// hidden cover or none.
func (w *World) coverImage(c reveal.Cover, own string) *string {
	if !c.Show {
		return nil
	}
	file := w.coverFile(c, own)
	if file == "" {
		return nil
	}
	return some(mediaPath + file + "/thumb")
}

func (w *World) coverFile(c reveal.Cover, own string) string {
	switch c.From {
	case reveal.FromVolume:
		return w.d.Books[w.volumeBook(c.Volume)].CoverFile
	case reveal.FromBook:
		return w.d.Books[c.Book].CoverFile
	case reveal.FromOwn:
		return own
	}
	return ""
}

func (w *World) volumeBook(n int) string {
	for _, v := range w.d.Volumes {
		if v.Number == n {
			return v.Book
		}
	}
	return ""
}

// FileVisible says whether any page may send the file now: an attached file
// of a work, or a cover the rule shows somewhere. A file nothing uses (or one
// whose only uses are hidden) is not there.
func (w *World) FileVisible(id string) bool {
	id = strings.ToLower(id)
	if id == "" {
		return false
	}
	for _, files := range w.d.Files {
		for _, f := range files {
			if f.ID == id {
				return true
			}
		}
	}
	for _, v := range w.d.Volumes {
		if v.SpineFile == id && w.gate.SpineShows(v.Number) {
			return true
		}
		if w.d.Books[v.Book].CoverFile == id && w.gate.VolumeCover(v.Number).Show {
			return true
		}
	}
	for _, b := range w.d.Books {
		if b.CoverFile == id && w.gate.BookCover(b.ID).Show {
			return true
		}
	}
	for _, s := range w.d.Stories {
		c := w.gate.StoryCover(s.Work)
		if c.Show && w.coverFile(c, s.CoverFile) == id {
			return true
		}
	}
	return false
}

// spineImage is the address of a volume's spine picture; nil when it has none
// or may not be shown.
func (w *World) spineImage(n int) *string {
	v, ok := w.volume(n)
	if !ok || v.SpineFile == "" || !w.gate.SpineShows(n) {
		return nil
	}
	return some(mediaPath + v.SpineFile + "/thumb")
}

// Spines is Settings' list: every volume by number, whether a spine is
// stored, and the picture of one already reached. A volume not reached says
// only that one is stored, with "Show all covers" on too (Bobi, 27 Dec 2026).
func (w *World) Spines() api.SpinesView {
	out := api.SpinesView{Volumes: []api.SpineSlot{}}
	for _, v := range w.d.Volumes {
		slot := api.SpineSlot{Number: v.Number, Stored: v.SpineFile != "", Reached: w.gate.Reached(v.Number)}
		if v.Number > w.d.Settings.EnglishVolumes && !slot.Stored && !slot.Reached {
			continue
		}
		if slot.Reached {
			slot.Image = w.spineImage(v.Number)
		}
		out.Volumes = append(out.Volumes, slot)
	}
	return out
}

// RemoveCoverTarget is what "Remove cover" unlinks: the holder of the cover
// the story shows, or would show (so the answer says nothing about a hidden
// one). own means the story's own; both empty means there is none. ok is
// false for a story that isn't there.
func (w *World) RemoveCoverTarget(work string) (book string, own, ok bool) {
	if _, ok := w.storyByWork[work]; !ok {
		return "", false, false
	}
	switch h := w.gate.CoverHolder(work); h.From {
	case reveal.FromVolume:
		return w.volumeBook(h.Volume), false, true
	case reveal.FromBook:
		return h.Book, false, true
	case reveal.FromOwn:
		return "", true, true
	}
	return "", false, true
}
