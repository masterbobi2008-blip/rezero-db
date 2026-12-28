package journey

import "slices"

// Story is what read-around needs to know about a side story.
type Story struct {
	Work string // the story's work ID, as its sessions name it
	// ReadAround is a volume number chosen by hand; 0 means "from the log".
	// A manual choice always wins.
	ReadAround int
	// None is "no volume", chosen by hand (phase 45). It wins like a volume does.
	None bool
}

// ReadAround says which side stories were read after each volume, from the
// log rather than the sheet's placement (03, "Read around a volume"):
//   - a volume's start is its first Mainline session;
//   - a story's start is its first Side content session (re-reads don't
//     count);
//   - a story belongs to the latest volume whose first session comes before
//     the story's first session; before any volume, to none;
//   - a manual choice always wins, "no volume" too.
//
// The answer maps a volume number to its stories' work IDs: logged stories
// in the order of their first session, then manual stories with no session
// in the order they came in. Volumes that haven't started get nothing from
// the log.
func ReadAround(volumes []Volume, stories []Story, sessions []Session) map[int][]string {
	byWork := make(map[string]Volume, len(volumes))
	for _, v := range volumes {
		byWork[v.Work] = v
	}
	// Positions in the log (by date, then the order logged within a day)
	// say which session came first.
	type firstSession struct {
		at     int
		volume int
	}
	var volumeStarts []firstSession
	storyStart := make(map[string]int)
	seenVolume := make(map[int]bool)
	for at, s := range inLogOrder(sessions) {
		switch s.Kind {
		case Mainline:
			if v, ok := byWork[s.Work]; ok && !seenVolume[v.Number] {
				seenVolume[v.Number] = true
				volumeStarts = append(volumeStarts, firstSession{at, v.Number})
			}
		case SideContent:
			if _, ok := storyStart[s.Work]; !ok {
				storyStart[s.Work] = at
			}
		}
	}

	type placed struct {
		work   string
		at     int
		logged bool
		order  int
	}
	byVolume := make(map[int][]placed)
	for order, st := range stories {
		at, logged := storyStart[st.Work]
		if st.None {
			continue
		}
		volume := st.ReadAround
		if volume == 0 {
			if !logged {
				continue
			}
			// volumeStarts is in log order, so the last one before the
			// story's start is the latest.
			for _, vs := range volumeStarts {
				if vs.at >= at {
					break
				}
				volume = vs.volume
			}
			if volume == 0 {
				continue // read before any volume
			}
		}
		byVolume[volume] = append(byVolume[volume], placed{st.Work, at, logged, order})
	}

	out := make(map[int][]string, len(byVolume))
	for volume, list := range byVolume {
		slices.SortStableFunc(list, func(a, b placed) int {
			switch {
			case a.logged && b.logged:
				return a.at - b.at
			case a.logged != b.logged:
				if a.logged {
					return -1
				}
				return 1
			default:
				return a.order - b.order
			}
		})
		for _, p := range list {
			out[volume] = append(out[volume], p.work)
		}
	}
	return out
}

// ReadingPosition is the highest volume whose last page is logged (Volume
// 6 on 9 Dec 2026); 0 before any (03, "Reading position and reach").
func ReadingPosition(volumes []Volume, sessions []Session) int {
	furthest := make(map[string]int)
	for _, s := range sessions {
		if s.Kind == Mainline {
			furthest[s.Work] = max(furthest[s.Work], s.To)
		}
	}
	position := 0
	for _, v := range volumes {
		if v.LastPage > 0 && furthest[v.Work] >= v.LastPage {
			position = max(position, v.Number)
		}
	}
	return position
}

// Reached reports whether a volume is reached: its number is at most the
// reading position + 1. A volume past that shows only its number, a
// placeholder and its pages (and the queue's plan); never cover, notes,
// edition, dates or chapter titles. The reveal package (phase 5) applies it.
func Reached(volume, position int) bool {
	return volume <= position+1
}
