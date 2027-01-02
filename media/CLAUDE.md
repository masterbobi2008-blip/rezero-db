# media/: the media service (Python)

Covers and attached files (phase 38; D6 DB3, D8 A4): upload tokens, checks on a file's bytes, WebP thumbnails, and sending a file after the Go API says it may be shown. The root `CLAUDE.md` and `docs/GEN2-DECISIONS.md` still apply, above all the spoiler rules.

## Never break these
- **The service decides no rule.** Sign-in and the cover rule are Go's: every read asks `GET /api/v1/media-access/{id}` first (`api.py`), and nothing is read from the store before the answer. **One exception (phase 78):** a small copy whose address carries a good pass (`until`, `pass`), which Go's view made when it decided that this session may see the picture now (`views.SignPictures`; 10 to 20 minutes, no good without that session's cookie). A bad or old pass decides nothing: Go is asked as ever. A refused file and an unknown one answer the same.
- **Never open or look at a real picture or file.** Tests make their own.
- **A type comes from the bytes** (`checks.sniff`), never the name. The name only says what the upload token may carry.
- **Only one thing is ever deleted:** an upload that just failed its check or repeats a file already kept, under its own `up/<random>` name. `dev` and production share the store, so never delete anything else.
- **Nothing is logged but codes**: no file name, storage key, ID, ticket, cookie, token or connection string. An error is a short code and an error ID.
- **A link is fetched as if it were hostile** (`fetch.py`, phase 39): https and port 443 only, public addresses only, checked again after every redirect (3 at most), the connection made to the very address that was checked, 10 MB, 15 seconds, no cookies, and none of the other site's words in an answer or a log. Never loosen one of these, and never add a list of allowed or refused hosts instead.
- **A lost connection is tried again, an answer never is** (`blob.py`, phase 45.1): four tries within 15 seconds for a read. `_ask` may run a request more than once, so only put requests through it that change nothing the second time; an upload goes up again under the same name, never a new one.
- **The store's read-write token never leaves the server.** The browser gets a token for one name, one type and one size, ten minutes long.
- **Free only:** 1 GB of store (uploads stop at 900 MB), and Vercel's free limits.
- The service writes `media.file` only (login `rezero_media`, migration 00005). The one exception isn't the service: `spines.py`, Bobi's import script, also links each spine to its volume: on `dev` with the API's own login, on the live app (`--production`, the typed words) everything as `rezero_spines` (migration 00024). **Never let it need a login the live app uses there.**

## Layout (`src/rezero_media/`)
`service.py` (the routes; no network or database of its own, so the tests use made-up ones), `web.py` (the WSGI `app`, settings, headers), `blob.py` (the store's HTTP calls; `Lines` keeps connections open for the next request, and `_context` keeps a connection's opening message under one packet: a bigger one hangs at times from the laptop), `db.py` (the only SQL), `api.py` (the questions to Go), `checks.py` (types and sizes), `fetch.py` (a picture from a link, phase 39), `images.py` (pictures), `__main__.py` (the laptop's server, port 8081), `spines.py` (phase 39.1: checks and imports every picture of `data/assets/spines/` and `spines-ex/`; `--production` fills the live app; prints volume numbers, counts and codes; Bobi runs it). `api/media.py` is Vercel's entry file.

Settings (environment only): `MEDIA_DATABASE_URL`, `MEDIA_API_KEY` (its hash goes into the database with `account service-key`), `BLOB_READ_WRITE_TOKEN`; `MEDIA_API_URL` on the laptop only; `spines.py` also `DATABASE_URL` and `MOVE_PRODUCTION_HOST`, and for the live app `SPINES_DATABASE_URL`.

## Tooling
The same as `tools/move/CLAUDE.md`'s "Tooling": Python 3.15 with uv (`media/` is its own project), exact versions, ruff, mypy strict, pytest, and **a new module needs Bobi's OK first** (Pillow, HPND licence, approved in phase 38). `api/.python-version` tells Vercel which Python to run (without it it takes 3.12, which can't read this code); keep it the same as `media/.python-version`. `api/requirements.txt` is what Vercel installs; it holds the media service's and the jobs service's modules together (phase 71), so after changing a dependency of either, make it again from the repository's root:

    bash .github/scripts/api-requirements.sh
