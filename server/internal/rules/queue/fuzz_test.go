package queue

import (
	"strconv"
	"testing"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/shopspring/decimal"
)

// queueFrom turns fuzzed bytes into a queue and a log: each triple of bytes
// is an item (a typed item, a story in one of the five statuses, a volume,
// or a book with no page count) with up to 300 pages, some of them read.
func queueFrom(data []byte) ([]Item, []journey.Session) {
	statuses := []Status{Upcoming, Reading, Completed, Bypassed, Dropped}
	var items []Item
	var log []journey.Session
	for i := 0; i+2 < len(data); i += 3 {
		id := "w" + strconv.Itoa(i)
		pages := int(data[i+1])%300 + 1
		read := int(data[i+2]) % (pages + 1)
		kind := journey.SideContent
		var it Item
		switch data[i] % 4 {
		case 0:
			it = typed(id, int(data[i+1])%300)
		case 1:
			it = story(id, statuses[int(data[i])/4%5], pages)
		case 2:
			it = volume(i+1, id, pages, int(data[i])/4%5)
			kind = journey.Mainline
		default:
			it = Item{Kind: Story, Status: Reading, Work: journey.Work{ID: id}, PagesOverride: int(data[i+1]) % 300}
		}
		if read > 0 {
			log = append(log, sess(1+i%150, id, kind, 1, read))
		}
		items = append(items, it)
	}
	return items, log
}

// Reordering the queue never changes its overall finish date (D7, R3), nor
// the pages left or the reading days: they come from the same total.
// Rotating and reversing the queue cover every pair of neighbours swapping.
func FuzzReorder(f *testing.F) {
	f.Add([]byte{0, 120, 0, 0, 5, 0, 0, 50, 0}, uint8(125), uint8(1))
	f.Add([]byte{0, 10, 0, 0, 10, 0, 0, 10, 0}, uint8(150), uint8(2))
	f.Add([]byte{1, 200, 50, 6, 30, 0, 2, 250, 250, 3, 40, 10}, uint8(0), uint8(1))
	f.Fuzz(func(t *testing.T, data []byte, paceByte, shift uint8) {
		items, log := queueFrom(data)
		override := decimal.NullDecimal{}
		if paceByte > 0 { // 0 means the measured pace; else 0.1 to 25.5 a day
			override = decimal.NewNullDecimal(decimal.New(int64(paceByte), -1))
		}
		base := project(items, log, override)

		n := len(items)
		reordered := make([]Item, n)
		for i := range items {
			reordered[i] = items[(i+int(shift))%max(n, 1)]
		}
		if shift%2 == 1 {
			for i, j := 0, n-1; i < j; i, j = i+1, j-1 {
				reordered[i], reordered[j] = reordered[j], reordered[i]
			}
		}
		moved := project(reordered, log, override)

		if moved.FinishDate != base.FinishDate || moved.FinishDay != base.FinishDay {
			t.Fatalf("finish %s became %s after reordering", base.FinishDate, moved.FinishDate)
		}
		if moved.PagesLeft != base.PagesLeft || moved.ReadingDays != base.ReadingDays || moved.WithoutPages != base.WithoutPages {
			t.Fatalf("totals changed: %d pages, %d days → %d pages, %d days",
				base.PagesLeft, base.ReadingDays, moved.PagesLeft, moved.ReadingDays)
		}
		// The last projected item lands on the finish day, and no item
		// lands before today (yesterday is day 157).
		for _, r := range base.Rows {
			if r.Projected() && (r.ProjectedDay < 158 || r.ProjectedDay > base.FinishDay) {
				t.Fatalf("an item on day %d, outside today (158) to the finish (%d)", r.ProjectedDay, base.FinishDay)
			}
		}
	})
}
