package app

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/api"
	"github.com/masterbobi2008-blip/rezero-db/server/internal/saves"
)

// Asking the jobs service (jobs/, Python) for something (phase 71). It lives next
// to this API: the same deployment on Vercel, 127.0.0.1:8082 on the laptop.

const (
	// jobsStart is the most a save waits for the jobs service to start. The
	// service answers "started" at once and works on.
	jobsStart = time.Second
	// jobsLook is how long opening a sheet may take.
	jobsLook = 25 * time.Second
	// maxJobsAnswer is the most it may answer: the Sidecontent tab as it stands.
	maxJobsAnswer = 4 << 20
)

var (
	errJobsNotSetUp    = errors.New("jobs.not_set_up")
	errJobsUnreachable = errors.New("jobs.unreachable")
)

type hostKey struct{}

// jobsClient follows nothing: the key goes to the address asked and no further.
var jobsClient = &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

// jobsAddress is where the jobs service is. On Vercel only the deployment's own
// host counts, and Vercel hands this function no other.
func jobsAddress(host string) (string, bool) {
	if os.Getenv("VERCEL") == "" {
		if a := os.Getenv("JOBS_URL"); a != "" {
			return strings.TrimRight(a, "/"), strings.HasPrefix(a, "http://127.0.0.1:")
		}
		return "http://127.0.0.1:8082", true
	}
	return "https://" + host, strings.HasSuffix(host, ".vercel.app") && !strings.ContainsAny(host, "/@?#:")
}

// sheetKeyed says whether this deployment can reach Google (or, on a preview, the
// stand-in sheet that only counts).
var sheetKeyed = func() bool {
	return len(os.Getenv("JOBS_API_KEY")) >= 32 &&
		(os.Getenv("GOOGLE_SERVICE_ACCOUNT") != "" || os.Getenv("GOOGLE_KEY_FILE") != "" ||
			(os.Getenv("JOBS_SHEET") == "stand-in" && !onProduction()))
}

// sheetAccount is the address a sheet is shared with: the service account's own
// name, the one part of Google's key that is no secret. Nothing else of the key is
// read here, and it goes nowhere but into the window for linking (phase 76).
var sheetAccount = func() string {
	if os.Getenv("JOBS_SHEET") == "stand-in" && !onProduction() {
		return "made-up@example.com"
	}
	key := []byte(os.Getenv("GOOGLE_SERVICE_ACCOUNT"))
	if file := os.Getenv("GOOGLE_KEY_FILE"); len(key) == 0 && file != "" {
		key, _ = os.ReadFile(file) // the laptop; a key that can't be read has no address
	}
	var who struct {
		Email string `json:"client_email"`
	}
	if json.Unmarshal(key, &who) != nil || !accountAddress.MatchString(who.Email) {
		return ""
	}
	return who.Email
}

var accountAddress = regexp.MustCompile(`^[A-Za-z0-9._-]{1,100}@[A-Za-z0-9.-]{1,150}$`)

// askJobs sends one request to the jobs service. When only its start counts, no
// answer in time is a start: the request has arrived, and the work goes on there.
// Tests stand in for it.
var askJobs = func(ctx context.Context, path string, body any, limit time.Duration, startOnly bool) ([]byte, error) {
	host, _ := ctx.Value(hostKey{}).(string)
	base, ok := jobsAddress(host)
	keyed := sheetKeyed
	if path == "/backup" || path == "/check" {
		keyed = backupKeyed // needs no key of Google's
	}
	if !ok || !keyed() {
		return nil, errJobsNotSetUp
	}
	sent, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	// Not the request's own context: the page may be gone before the push starts.
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), limit)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+BaseURL+"/jobs"+path, bytes.NewReader(sent))
	if err != nil {
		return nil, errJobsUnreachable
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set(JobsKeyHeader, os.Getenv("JOBS_API_KEY"))
	if bypass := os.Getenv("VERCEL_AUTOMATION_BYPASS_SECRET"); bypass != "" {
		req.Header.Set("X-Vercel-Protection-Bypass", bypass) // past Vercel's sign-in, on a preview
	}
	res, err := jobsClient.Do(req)
	if err != nil {
		if startOnly && errors.Is(ctx.Err(), context.DeadlineExceeded) {
			return nil, nil
		}
		return nil, errJobsUnreachable
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		return nil, errJobsUnreachable
	}
	if startOnly {
		return nil, nil
	}
	out, err := io.ReadAll(io.LimitReader(res.Body, maxJobsAnswer))
	if err != nil {
		return nil, errJobsUnreachable
	}
	return out, nil
}

// jobsPush is what the jobs service is asked to do: a push after a save waits for
// quiet and takes the sheet itself; one asked for has it already.
type jobsPush struct {
	Why    api.SheetClaimRequestWhy `json:"why"`
	Change int64                    `json:"change,omitempty"`
	Claim  string                   `json:"claim,omitempty"`
}

// afterSave starts a push when the request's save changed something the sheet
// shows (D9 W2). The save is committed by then, so it can't fail because of this;
// a push that couldn't be started is made up for by the next one.
func afterSave(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var mark saves.SheetMark
		ctx := saves.WithSheetMark(context.WithValue(r.Context(), hostKey{}, r.Host), &mark)
		next.ServeHTTP(w, r.WithContext(ctx))
		if mark.Push {
			_, _ = askJobs(ctx, "/push", jobsPush{Why: api.Save, Change: mark.Change}, jobsStart, true)
		}
	})
}
