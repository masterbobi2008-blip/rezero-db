package database

import (
	"bytes"
	"context"
	"errors"
	"net"
	"testing"
)

// wire is a made-up connection: it keeps what arrives, piece by piece, and
// breaks after a number of pieces when asked to.
type wire struct {
	net.Conn
	pieces  [][]byte
	breakAt int
}

var errBroken = errors.New("broken")

func (w *wire) Write(b []byte) (int, error) {
	if w.breakAt > 0 && len(w.pieces) == w.breakAt {
		return 0, errBroken
	}
	w.pieces = append(w.pieces, bytes.Clone(b))
	return len(b), nil
}

// TestSmallPackets: nothing leaves in a piece bigger than a packet, and
// everything arrives once and in order.
func TestSmallPackets(t *testing.T) {
	for _, size := range []int{0, 1, packet - 1, packet, packet + 1, 7*packet + 5} {
		w := &wire{}
		conn, err := inSmallPackets(func(context.Context, string, string) (net.Conn, error) { return w, nil })(context.Background(), "tcp", "made-up:1")
		if err != nil {
			t.Fatal(err)
		}
		all := make([]byte, size)
		for i := range all {
			all[i] = byte(i % 251)
		}
		n, err := conn.Write(all)
		if n != size || err != nil {
			t.Errorf("%d bytes: wrote %d, %v", size, n, err)
		}
		if !bytes.Equal(bytes.Join(w.pieces, nil), all) {
			t.Errorf("%d bytes: something else arrived", size)
		}
		for _, p := range w.pieces {
			if len(p) > packet {
				t.Errorf("%d bytes: a piece of %d", size, len(p))
			}
		}
	}
}

// TestSmallPacketsBreak: a connection that breaks says how much had left.
func TestSmallPacketsBreak(t *testing.T) {
	n, err := smallPackets{&wire{breakAt: 2}}.Write(make([]byte, 5*packet))
	if n != 2*packet || !errors.Is(err, errBroken) {
		t.Errorf("wrote %d, %v; want %d and the break", n, err, 2*packet)
	}
}
