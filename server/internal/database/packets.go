package database

import (
	"context"
	"net"

	"github.com/jackc/pgx/v5/pgconn"
)

// packet is the most bytes sent to the database in one piece: the size every
// network has to carry (what QUIC uses too).
const packet = 1200

// smallPackets sends everything in pieces of at most a packet.
//
// From the laptop, some connections to Neon never carry a full-size packet
// (1,500 bytes): it is sent again and again for 19 seconds, then Windows gives
// the connection up. The views' queries, asked together, are 7 KB and so hung on
// 19 of 78 fresh connections; in pieces on none of 234, and just as fast
// (31 Dec 2026). The opening of a connection is cured by the same.
type smallPackets struct{ net.Conn }

func (c smallPackets) Write(b []byte) (int, error) {
	sent := 0
	for {
		n, err := c.Conn.Write(b[sent:min(sent+packet, len(b))])
		sent += n
		if err != nil || sent == len(b) {
			return sent, err
		}
	}
}

// inSmallPackets is a dialer whose connections send small packets. Go turns
// Nagle's waiting off by itself, so a piece leaves at once.
func inSmallPackets(dial pgconn.DialFunc) pgconn.DialFunc {
	return func(ctx context.Context, network, addr string) (net.Conn, error) {
		conn, err := dial(ctx, network, addr)
		if err != nil {
			return nil, err
		}
		return smallPackets{conn}, nil
	}
}
