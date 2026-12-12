package auth

import (
	"context"
	"errors"
	"time"
)

// ErrBusy means two passphrase checks are already running and a third
// waited too long.
var ErrBusy = errors.New("auth: busy")

// The gate lets at most two passphrase checks run at once, so a flood of
// tries can't fill the function's memory (each check holds 64 MiB) or use
// its CPU all at once. The slow-down is checked inside the gate, after the
// tries before it were recorded, so a burst sent at the same instant can't
// all pass an empty count.
var gate = make(chan struct{}, 2)

// gateWait is how long a try waits for its turn before being turned away.
const gateWait = 8 * time.Second

// Exclusive runs fn when one of the two places is free.
func Exclusive(ctx context.Context, fn func() error) error {
	wait := time.NewTimer(gateWait)
	defer wait.Stop()
	select {
	case gate <- struct{}{}:
		defer func() { <-gate }()
		return fn()
	case <-wait.C:
		return ErrBusy
	case <-ctx.Done():
		return ctx.Err()
	}
}
