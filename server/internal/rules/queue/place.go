package queue

import (
	"github.com/shopspring/decimal"
)

// Where an item stands and where one goes (phase 45). The queue is one flat
// list: a volume's part of it is the volume and everything up to the next
// volume. A place in it is a sort key with room on both sides (D6), so adding
// or moving an item writes one row.

// Belongs says which volume each item stands after: the last volume before it
// in the queue, and a volume itself after its own number. What stands before
// the first volume is read before it, so after the volume with the number
// before; in a queue with no volume, after started (the last one begun). 0 is
// none.
func Belongs(items []Item, started int) []int {
	out := make([]int, len(items))
	at := started
	for _, it := range items {
		if it.Kind == Volume {
			at = it.Volume - 1
			break
		}
	}
	for i, it := range items {
		if it.Kind == Volume {
			at = it.Volume
		}
		out[i] = at
	}
	return out
}

// Has says whether the volume itself is in the queue.
func Has(items []Item, volume int) bool {
	for _, it := range items {
		if it.Kind == Volume && it.Volume == volume {
			return true
		}
	}
	return false
}

// EndOf is the place after a volume's last item: the index a new item gets.
// For a volume that isn't in the queue it is the place before the first later
// volume, else the end.
func EndOf(items []Item, volume int) int {
	if !Has(items, volume) {
		for i, it := range items {
			if it.Kind == Volume && it.Volume > volume {
				return i
			}
		}
		return len(items)
	}
	inside := false
	for i, it := range items {
		if it.Kind != Volume {
			continue
		}
		if inside {
			return i
		}
		inside = it.Volume == volume
	}
	return len(items)
}

var half = decimal.RequireFromString("0.5")

// Between is a sort key between two others, as short as it can be. An empty
// side means there is nothing on that side.
func Between(before, after decimal.NullDecimal) decimal.Decimal {
	one := decimal.NewFromInt(1)
	switch {
	case !before.Valid && !after.Valid:
		return one
	case !after.Valid:
		return before.Decimal.Floor().Add(one)
	case !before.Valid:
		return after.Decimal.Ceil().Sub(one)
	}
	middle := before.Decimal.Add(after.Decimal).Mul(half)
	for places := int32(0); ; places++ {
		// The middle itself is exact after finitely many places, so this ends.
		k := middle.Truncate(places)
		if k.GreaterThan(before.Decimal) && k.LessThan(after.Decimal) {
			return k
		}
		if k.Equal(middle) {
			return middle // two equal keys: the unique index refuses it
		}
	}
}
