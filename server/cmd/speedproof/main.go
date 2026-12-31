// Command speedproof measures on a preview how long Bobi waits (phase 78, Part 3):
// Log reading's answer after each change, and Volumes, the Reading Queue and Rankings
// with every picture on them. CI runs it after each preview's deploy; nobody else can:
//
//	DATABASE_URL=<the preview's own branch> go run ./server/cmd/speedproof https://….vercel.app
//
// It lays a made-up journey as big as his own over the preview's copy of the database
// (fakedata.Grow) and takes it away again. If that copy holds real data, it adds
// nothing and measures what is there. The pictures are two made-up ones, a cover and a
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

// middle and slowest of the answers' own times.
func middle(all []previewproof.Timed) (time.Duration, time.Duration) {
	times := make([]time.Duration, len(all))
	for i, t := range all {
		times[i] = t.Answer
	}
	slices.Sort(times)
	return times[len(times)/2], times[len(times)-1]
}

// logReading asks Log reading's question eleven times over one connection.
func (p *proof) logReading(ctx context.Context) error {
	answer, _, err := p.Curl(ctx, "GET", "/api/v1/views/log", "", 1)
	if err != nil {
		return err
	}
	var view struct {
		Opening struct{ Work, From string }
	}
	if err := json.Unmarshal([]byte(answer), &view); err != nil {
		return errors.New("Log reading's view can't be read") //nolint:staticcheck // the page's name
	}
	body, err := json.Marshal(map[string]string{"work": view.Opening.Work, "from": view.Opening.From, "to": view.Opening.From})
	if err != nil {
		return err
	}
	all, err := p.Times(ctx, "POST", slices.Repeat([]string{"/api/v1/previews/log"}, 11), string(body), false)
	if err != nil {
		return err
	}
	mid, slowest := middle(all[1:])
	fmt.Printf("- Log reading's answer: %s in the middle of 10, the slowest %s (the first of all %s)\n", ms(mid), ms(slowest), ms(all[0].Answer))
	return nil
}

// page asks for a view and then for all its pictures at once, three times.
func (p *proof) page(ctx context.Context, name, path string) error {
	line := ""
	count := 0
	for i := range 3 {
		asked, err := p.Times(ctx, "GET", []string{path, path}, "", false)
		if err != nil {
			return fmt.Errorf("%s: %w", name, err)
		}
		answer, _, err := p.Curl(ctx, "GET", path, "", 1)
		if err != nil {
			return err
		}
		paths, err := pictures(answer)
		if err != nil {
			return err
		}
		count = len(paths)
		last := time.Duration(0)
		if count > 0 {
			got, err := p.Times(ctx, "GET", paths, "", true)
			if err != nil {
				return fmt.Errorf("%s, its pictures: %w", name, err)
			}
			for _, t := range got {
				last = max(last, t.All)
			}
		}
		view := asked[1].Answer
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
	case errors.Is(err, fakedata.ErrRealData):
		grown = false
	case err != nil:
		return errors.Join(err, fakedata.Shrink(context.WithoutCancel(ctx), p.DB))
	default:
		defer func() { err = errors.Join(err, fakedata.Shrink(context.WithoutCancel(ctx), p.DB)) }()
	}
	signOut, err := p.SignIn(ctx, "CI · speed proof")
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, signOut()) }()

	if grown {
		for _, one := range []struct {
			purpose string
			n       int
			data    []byte
		}{{"cover", 1, cover}, {"spine", fakedata.GrownPictures, spine}} {
			thumb := "/api/v1/media/files/" + fakedata.GrownPicture(one.n) + "/thumb"
			if _, err := p.Times(ctx, "GET", []string{thumb}, "", false); err == nil {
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
	_, err := p.Times(ctx, "GET", []string{"/api/v1/media/files/" + up + "/thumb"}, "", false)
	_, back := p.DB.Exec(ctx, use, up, fakedata.GrownPicture(n))
	return errors.Join(err, back)
}
