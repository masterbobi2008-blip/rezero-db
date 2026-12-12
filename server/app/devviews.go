package app

import (
	"bytes"
	"context"
	_ "embed"
	"encoding/json"
	"html/template"
	"log"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/auth"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/buildinfo"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/database"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/fakedata"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/journey"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/rounding"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/views"
)

// The dev page (phase 9, pick 1a): /dev/views shows each view exactly as
// the API sends it, as tables with the raw JSON under them, and checks
// every answer for the made-up data's CANARY# markers. Its forms try the
// two previews and the two saves through the real API routes, so two tabs
// can produce a "changed elsewhere". Closed on production, and (phase 12)
// needs a session; in no menu. Phase 11's web app replaces it.

//go:embed devviews.html
var devViewsHTML string

var devViewsPage = template.Must(template.New("dev").Funcs(template.FuncMap{
	"deref": func(p any) any {
		switch v := p.(type) {
		case *int:
			if v != nil {
				return *v
			}
		case *string:
			if v != nil {
				return *v
			}
		case *api.Date:
			if v != nil {
				return v.String()
			}
		case *api.StoryStatus:
			if v != nil {
				return string(*v)
			}
		}
		return ""
	},
}).Parse(devViewsHTML))

type devPage struct {
	Info     buildinfo.Info
	Problem  string // the database couldn't be read
	Summary  string // counts only
	Pace     string
	Canaries canaryCheck

	Home      api.HomeView
	HomeJSON  string
	Side      api.SideContentView
	SideJSON  string
	Story     *api.StoryView
	StoryJSON string
	Settings  api.Settings
	Rubric    []string // the Current version's component codes
	Works     []devWork

	Tried *devAnswer // the answer to the form just sent
	Form  url.Values // what it sent, to fill the forms in again
}

type canaryCheck struct {
	Answers int
	Found   []string // where, never the marker's text
}

type devWork struct{ ID, Label string }

type devAnswer struct {
	What, Method, Path, Sent string
	Status                   int
	Body                     string
	Conflict                 bool
	CurrentVersion           int
}

// devViews serves the dev page, and the forms it sends back to itself.
func devViews(w http.ResponseWriter, r *http.Request) {
	page := devPage{Info: buildinfo.Current(), Form: url.Values{}}
	if r.Method == http.MethodPost {
		if err := r.ParseForm(); err == nil {
			page.Form = r.PostForm
			page.Tried = tryForm(r, r.PostForm)
		}
	}
	page.fill(r.Context(), r.URL.Query().Get("story"))
	h := w.Header()
	h.Set("Content-Type", "text/html; charset=utf-8")
	// Its own inline styles, and its forms post to itself.
	h.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
	if err := devViewsPage.Execute(w, page); err != nil {
		log.Printf("dev page: %v", err)
	}
}

// fill builds every view from one load, the way the API does.
func (p *devPage) fill(ctx context.Context, storyID string) {
	pool, err := database.Pool()
	if err != nil {
		p.Problem = "No database: " + oplogSafe(err)
		return
	}
	ctx, cancel := context.WithTimeout(ctx, dbTimeout)
	defer cancel()
	d, err := views.Load(ctx, pool)
	if err != nil {
		p.Problem = "The database couldn't be read: " + oplogSafe(err)
		return
	}
	var settings *api.Settings
	if s, err := (server{}).GetSettings(ctx, api.GetSettingsRequestObject{}); err == nil {
		if ok, isOK := s.(api.GetSettings200JSONResponse); isOK {
			got := api.Settings(ok)
			settings = &got
		}
	}
	p.show(d, storyID, settings)
}

// show fills the page from data already read: the database's on a preview,
// the made-up journey's in the tests.
func (p *devPage) show(d *views.Data, storyID string, settings *api.Settings) {
	w := views.Build(d, now())
	p.Summary = d.String()
	if pace := w.Plan().Pace; pace.Valid() {
		p.Pace = rounding.Fixed(pace.Value(), journey.PaceDecimals) + " pages a day"
		if pace.Measured {
			p.Pace += " (measured)"
		} else {
			p.Pace += " (planning pace)"
		}
	}
	p.Home = w.Home()
	p.HomeJSON = p.check("Home", p.Home)
	p.Side = w.SideContent()
	p.SideJSON = p.check("side content", p.Side)
	for _, row := range p.Side.Stories {
		v, err := w.Story(row.Id)
		if err != nil {
			continue
		}
		text := p.check("story "+row.Id, v)
		if row.Id == storyID || (storyID == "" && p.Story == nil) {
			p.Story, p.StoryJSON = &v, text
		}
	}
	if settings != nil {
		p.Settings = *settings
		p.check("settings", p.Settings)
	}
	for _, rb := range d.Rubrics {
		if rb.Status == "current" {
			for _, c := range rb.Components {
				p.Rubric = append(p.Rubric, c.Code)
			}
		}
	}
	for _, v := range d.Volumes {
		if v.Number <= p.Home.ReadingPosition+3 {
			p.Works = append(p.Works, devWork{v.Work, "Volume " + strconv.Itoa(v.Number)})
		}
	}
	for _, row := range p.Side.Stories {
		p.Works = append(p.Works, devWork{row.Id, row.Title})
	}
}

// check marshals an answer as the API sends it, and looks for canaries.
func (p *devPage) check(where string, v any) string {
	b, err := json.Marshal(v)
	if err != nil {
		return ""
	}
	p.Canaries.Answers++
	if bytes.Contains(b, []byte(fakedata.Canary)) {
		p.Canaries.Found = append(p.Canaries.Found, where)
	}
	return indent(b)
}

func indent(b []byte) string {
	var out bytes.Buffer
	if json.Indent(&out, b, "", "  ") != nil {
		return string(b)
	}
	return out.String()
}

// oplogSafe is an error's code only: a database error can quote a
// connection detail (server/CLAUDE.md).
func oplogSafe(err error) string {
	s := err.Error()
	if i := strings.Index(s, ":"); i > 0 {
		return s[:i]
	}
	return "error"
}

// throughAPI is Handler, set at start-up (Handler's router includes this
// page, so naming it directly would be a loop Go refuses to start with).
var throughAPI http.HandlerFunc

func init() { throughAPI = Handler }

// tryForm sends a form's request through the real API (Handler), so the
// page shows exactly what the API answers: field problems, 409s and all.
//
// The forms' requests carry the page's own session cookie (phase 12): the
// page itself needed one to open.
func tryForm(from *http.Request, f url.Values) *devAnswer {
	ctx := from.Context()
	var a devAnswer
	var body any
	switch f.Get("form") {
	case "score":
		a.What, a.Method, a.Path = "Score preview", http.MethodPost, BaseURL+"/previews/score"
		values := map[string]string{}
		for k, v := range f {
			if code, ok := strings.CutPrefix(k, "value."); ok && strings.TrimSpace(v[0]) != "" {
				values[code] = strings.TrimSpace(v[0])
			}
		}
		req := map[string]any{"values": values}
		if c := strings.TrimSpace(f.Get("rubric")); c != "" {
			req["rubric"] = c
		}
		body = req
	case "pages":
		a.What, a.Method, a.Path = "Pages preview", http.MethodPost, BaseURL+"/previews/pages"
		req := map[string]any{"work": f.Get("work")}
		for _, k := range []string{"pagesFrom", "pagesTo"} {
			if n, err := strconv.Atoi(strings.TrimSpace(f.Get(k))); err == nil {
				req[k] = n
			}
		}
		body = req
	case "settings":
		a.What, a.Method, a.Path = "Save the settings", http.MethodPatch, BaseURL+"/settings"
		base, _ := strconv.Atoi(f.Get("baseVersion"))
		req := map[string]any{"baseVersion": base, "listDensity": f.Get("listDensity")}
		if pace := strings.TrimSpace(f.Get("planningPace")); pace != "" {
			req["planningPace"] = pace
		} else {
			req["planningPace"] = nil // the measured pace
		}
		body = req
	case "notes":
		a.What, a.Method, a.Path = "Save a story's notes", http.MethodPatch, BaseURL+"/side-stories/"+url.PathEscape(f.Get("story"))
		base, _ := strconv.Atoi(f.Get("baseVersion"))
		body = map[string]any{"baseVersion": base, "focusNote": f.Get("focusNote"), "ratingNote": f.Get("ratingNote")}
	default:
		return nil
	}
	sent, _ := json.Marshal(body)
	a.Sent = indent(sent)
	req := httptest.NewRequestWithContext(ctx, a.Method, a.Path, bytes.NewReader(sent))
	req.Header.Set("Content-Type", "application/json")
	if c, err := from.Cookie(auth.CookieName); err == nil {
		req.AddCookie(c)
	}
	req.Header.Set("User-Agent", from.UserAgent())
	rec := httptest.NewRecorder()
	throughAPI(rec, req)
	a.Status = rec.Code
	a.Body = indent(rec.Body.Bytes())
	if a.Status == http.StatusConflict {
		var c api.ChangedElsewhere
		if json.Unmarshal(rec.Body.Bytes(), &c) == nil {
			a.Conflict, a.CurrentVersion = true, c.CurrentVersion
		}
	}
	return &a
}
