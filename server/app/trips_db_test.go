package app

import (
	"context"
	"net"
	"net/http"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
)

// A trip to the database is one wait for its answer. Each costs as long as the
// way there and back (tens of milliseconds from the laptop), so a request that
// makes many is slow however little it asks for. These tests count them on the
// connection itself, so nothing a request does can be missed (phase 78, Part 3).

// trips counts the waits: a write after a read begins a new one.
type trips struct {
	n    atomic.Int64
	read atomic.Bool
}

func (t *trips) of(fn func()) int64 {
	before := t.n.Load()
	fn()
	return t.n.Load() - before
}

type countedConn struct {
	net.Conn
	t *trips
}

func (c countedConn) Read(b []byte) (int, error) {
	n, err := c.Conn.Read(b)
	if n > 0 {
		c.t.read.Store(true)
	}
	return n, err
}

func (c countedConn) Write(b []byte) (int, error) {
	if c.t.read.Swap(false) {
		c.t.n.Add(1)
	}
	return c.Conn.Write(b)
}

func (t *trips) listen(cfg *pgxpool.Config) {
	dial := cfg.ConnConfig.DialFunc
	cfg.ConnConfig.DialFunc = func(ctx context.Context, network, addr string) (net.Conn, error) {
		conn, err := dial(ctx, network, addr)
		if err != nil {
			return nil, err
		}
		return countedConn{conn, t}, nil
	}
}

// mostTrips is what a page may cost: who is asking, the snapshot's beginning, every
// question together, and its end (30 before phase 78, Part 3). A page that needs more
// asks something apart: add it to store's viewQueries instead.
const mostTrips = 4

// TestTripsToTheDatabase: no request asks its questions one after the other.
func TestTripsToTheDatabase(t *testing.T) {
	counted := &trips{}
	onConnect = counted.listen
	t.Cleanup(func() { onConnect = nil })
	inMadeUpJourney(t, func(ctx context.Context, tx pgx.Tx, x ids) {
		same := strings.Repeat("a", 64)
		if err := fakedata.Grow(ctx, tx, fakedata.Pictures{CoverSHA256: same, SpineSHA256: same}); err != nil {
			t.Fatal(err)
		}
		restore := database.Override(database.InTx{Tx: tx})
		defer restore()
		for _, c := range []call{
			{method: http.MethodPost, path: BaseURL + "/previews/log", body: `{"work":"` + x.works[6] + `","from":"1","to":"5"}`},
			{method: http.MethodGet, path: BaseURL + "/views/home"},
			{method: http.MethodGet, path: BaseURL + "/views/log"},
			{method: http.MethodGet, path: BaseURL + "/views/volumes"},
			{method: http.MethodGet, path: BaseURL + "/views/queue"},
			{method: http.MethodGet, path: BaseURL + "/views/rankings"},
			{method: http.MethodGet, path: BaseURL + "/views/side-content"},
		} {
			began := time.Now()
			var a answer
			n := counted.of(func() { a = send(c) })
			t.Logf("%-5s %-34s %d, %2d trips, %4d ms, %d bytes", c.method, c.path, a.status, n, time.Since(began).Milliseconds(), len(a.body))
			if a.status != http.StatusOK {
				t.Fatalf("%s answered %d (%s)", c.path, a.status, a.log)
			}
			if n > mostTrips {
				t.Errorf("%s made %d trips to the database, at most %d", c.path, n, mostTrips)
			}
		}
	})
}
