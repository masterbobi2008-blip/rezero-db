// Command speedproof measures on a preview how long Bobi waits (phase 78, Part 3):
// Log reading's answer after each change, and Volumes, the Reading Queue and Rankings
// with every picture on them. CI runs it after each preview's deploy; nobody else can:
//
//	DATABASE_URL=<the preview's own branch> go run ./server/cmd/speedproof https://….vercel.app
//
// It lays a made-up journey as big as his own over the preview's copy of the database
// (fakedata.Grow), shows every cover, and takes it all away again. If that copy holds
// a library of that size already, it adds nothing and measures what is there. The pictures are two made-up ones, a cover and a
// spine, put into the store by the first run ever and found there by the next ones. It
// prints counts and times only.
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/previewproof"
)

func main() {
	previewproof.Run("speedproof", 8*time.Minute, func(ctx context.Context, p *previewproof.Preview) error {
		return (&proof{p}).all(ctx)
	})
}

type proof struct{ *previewproof.Preview }

// picture is a made-up picture of the size a cover has.
func picture(width, height int) ([]byte, string, error) {
	img := image.NewRGBA(image.Rect(0, 0, width, height))
	for y := range height {
		for x := range width {
			img.Set(x, y, color.RGBA{R: uint8(x * 255 / width), G: uint8(y * 255 / height), B: uint8((x ^ y) % 256), A: 255}) //nolint:gosec // all under 256
		}
	}
	var b bytes.Buffer
	if err := png.Encode(&b, img); err != nil {
		return nil, "", err
	}
	sum := sha256.Sum256(b.Bytes())
	return b.Bytes(), hex.EncodeToString(sum[:]), nil
}

// upload sends a picture the way the app does and has its small copy made.
func (p *proof) upload(ctx context.Context, purpose string, data []byte) error {
	answer, _, err := p.Curl(ctx, "POST", "/api/v1/media/uploads", fmt.Sprintf(`{"purpose":%q,"name":"made-up.png","size":%d}`, purpose, len(data)), 1)
	if err != nil {
		return err
	}
	var ticket struct {
		ID, URL string
		Headers map[string]string
	}
	if err := json.Unmarshal([]byte(answer), &ticket); err != nil || !strings.HasPrefix(ticket.URL, "https://vercel.com/") {
		return errors.New("the upload's ticket can't be read")
	}
	put, err := http.NewRequestWithContext(ctx, http.MethodPut, ticket.URL, bytes.NewReader(data))
	if err != nil {
		return errors.New("the upload's address can't be used")
	}
	for name, value := range ticket.Headers {
		put.Header.Set(name, value)
	}
	sent, err := http.DefaultClient.Do(put)
	if err != nil {
		return errors.New("the store took no upload")
	}
	_ = sent.Body.Close()
	if sent.StatusCode != http.StatusOK {
		return fmt.Errorf("the store answered %d to the upload", sent.StatusCode)
	}
	_, _, err = p.Curl(ctx, "POST", "/api/v1/media/uploads/"+ticket.ID+"/finish", "", 1)
	return err
}

// pictures are the addresses in a view's answer, each once.
func pictures(answer string) ([]string, error) {
	var v any
	if err := json.Unmarshal([]byte(answer), &v); err != nil {
		return nil, errors.New("a view's answer isn't JSON")
	}
	var out []string
	var walk func(any)
	walk = func(v any) {
		switch v := v.(type) {
		case map[string]any:
			for _, x := range v {
				walk(x)
			}
		case []any:
			for _, x := range v {
				walk(x)
			}
		case string:
			if strings.HasPrefix(v, "/api/v1/media/files/") && strings.Contains(v, "/thumb") && !slices.Contains(out, v) {
				out = append(out, v)
			}
		}
	}
	walk(v)
	slices.Sort(out)
	return out, nil
}

func ms(d time.Duration) string { return fmt.Sprintf("%d ms", d.Milliseconds()) }

// logReading asks Log reading's question again and again, as the page does.
func (p *proof) logReading(ctx context.Context) error {
	answer, _, err := p.Ask(ctx, "GET", "/api/v1/views/log", "")
	if err != nil {
		return err
	}
	var view struct {
		Opening struct{ Work, From string }
	}
	if err := json.Unmarshal(answer, &view); err != nil {
		return errors.New("the view of Log reading can't be read")
	}
	body, err := json.Marshal(map[string]string{"work": view.Opening.Work, "from": view.Opening.From, "to": view.Opening.From})
	if err != nil {
		return err
	}
	times := make([]time.Duration, 20)
	for i := range times {
		if _, times[i], err = p.Ask(ctx, "POST", "/api/v1/previews/log", string(body)); err != nil {
			return err
		}
	}
	slices.Sort(times)
	fmt.Printf("- Log reading's answer: %s in the middle of %d, the slowest %s\n", ms(times[len(times)/2]), len(times), ms(times[len(times)-1]))
	return nil
}

// page opens a page three times: its view, then all its pictures at once.
func (p *proof) page(ctx context.Context, name, path string) error {
	line := ""
	count := 0
	for i := range 3 {
		answer, view, err := p.Ask(ctx, "GET", path, "")
		if err != nil {
			return fmt.Errorf("%s: %w", name, err)
		}
		paths, err := pictures(string(answer))
		if err != nil {
			return err
		}
		count = len(paths)
		began := time.Now()
		failed := make([]error, count)
		var all sync.WaitGroup
		for n, picture := range paths {
			all.Go(func() { _, _, failed[n] = p.Ask(ctx, "GET", picture, "") })
		}
		all.Wait()
		if err := errors.Join(failed...); err != nil {
			return fmt.Errorf("%s, its pictures: %w", name, err)
		}
		last := time.Since(began)
		if i > 0 {
			line += "; "
		}
		line += fmt.Sprintf("%s (view %s, pictures %s)", ms(view+last), ms(view), ms(last))
	}
	fmt.Printf("- %s with its %d pictures, three times: %s\n", name, count, line)
	return nil
}

func (p *proof) all(ctx context.Context) (err error) {
	cover, coverSum, err := picture(600, 900)
	if err != nil {
		return err
	}
	spine, spineSum, err := picture(150, 900)
	if err != nil {
		return err
	}
	// Whatever an earlier run left half-way goes first.
	if err := fakedata.Shrink(ctx, p.DB); err != nil {
		return err
	}
	grown := true
	switch err := fakedata.Grow(ctx, p.DB, fakedata.Pictures{CoverSHA256: coverSum, SpineSHA256: spineSum}); {
	case errors.Is(err, fakedata.ErrBigEnough):
		grown = false
	case err != nil:
		return errors.Join(err, fakedata.Shrink(context.WithoutCancel(ctx), p.DB))
	default:
		defer func() { err = errors.Join(err, fakedata.Shrink(context.WithoutCancel(ctx), p.DB)) }()
	}
	if grown { // the copy's reading position may be the very beginning: few covers would show
		var before bool
		if err := p.DB.QueryRow(ctx, `UPDATE core.settings s SET show_all_covers = true FROM core.settings old
			WHERE old.id = s.id RETURNING old.show_all_covers`).Scan(&before); err != nil {
			return err
		}
		defer func() {
			_, e := p.DB.Exec(context.WithoutCancel(ctx), `UPDATE core.settings SET show_all_covers = $1`, before)
			err = errors.Join(err, e)
		}()
	}
	signOut, err := p.SignIn(ctx, "CI · speed proof")
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, signOut()) }()
	if err := p.Open(ctx); err != nil {
		return err
	}

	if grown {
		for _, one := range []struct {
			purpose string
			n       int
			data    []byte
		}{{"cover", 1, cover}, {"spine", fakedata.GrownPictures, spine}} {
			thumb := "/api/v1/media/files/" + fakedata.GrownPicture(one.n) + "/thumb"
			if _, _, err := p.Ask(ctx, "GET", thumb, ""); err == nil {
				continue // the store has it from an earlier run
			}
			if err := p.upload(ctx, one.purpose, one.data); err != nil {
				return fmt.Errorf("the made-up %s: %w", one.purpose, err)
			}
			if err := p.small(ctx, one.purpose); err != nil {
				return err
			}
		}
		fmt.Printf("**How fast it is**, on the preview, with %d stories, %d sessions and %d pictures (made up):\n\n",
			fakedata.GrownStories, fakedata.GrownSessions, fakedata.GrownPictures)
	} else {
		fmt.Print("**How fast it is**, on the preview, with the data it was copied from:\n\n")
	}
	if err := p.logReading(ctx); err != nil {
		return err
	}
	for _, page := range [][2]string{{"Volumes", "volumes"}, {"Reading Queue", "queue"}, {"Rankings", "rankings"}} {
		if err := p.page(ctx, page[0], "/api/v1/views/"+page[1]); err != nil {
			return err
		}
	}
	return nil
}

// small has the uploaded picture's small copy made: the upload stands in for one of the
// grown pictures for a moment, because only a picture a page shows is ever sent.
func (p *proof) small(ctx context.Context, purpose string) error {
	n, use := 1, `UPDATE core.publication SET cover_file_id = $2 WHERE cover_file_id = $1`
	if purpose == "spine" {
		n, use = fakedata.GrownPictures-6, `UPDATE core.volume_spine SET file_id = $2 WHERE file_id = $1`
	}
	var up string
	if err := p.DB.QueryRow(ctx, `SELECT id::text FROM media.file WHERE purpose = $1 AND starts_with(storage_key, 'up/')
		ORDER BY created_at DESC LIMIT 1`, purpose).Scan(&up); err != nil {
		return err
	}
	if _, err := p.DB.Exec(ctx, use, fakedata.GrownPicture(n), up); err != nil {
		return err
	}
	_, _, err := p.Ask(ctx, "GET", "/api/v1/media/files/"+up+"/thumb", "")
	_, back := p.DB.Exec(ctx, use, up, fakedata.GrownPicture(n))
	return errors.Join(err, back)
}
