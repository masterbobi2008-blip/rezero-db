# 7. Operations: backups, logs, files, hosting

How gen 1 keeps the data safe and the app observable. Gen 2 needs the same guarantees in its own stack.

## Backups (gen 1 phase 21; `Core/Backups`, `Data/Backups`)
- **A backup is one zip:** `database.sql` (MySQL's own `mysqldump`), the `files` and `covers` folders, and `backup.json` (kind, last migration, every table's row count, file and cover counts). Rows are counted and dumped under a read lock, so counts always match the dump. The database password reaches the dump tool through a temporary option file, deleted right after, never the command line. Secrets and the Google key are never in a backup.
- **Names** say when and why: `rezerodb-2026-12-05-031500-daily|manual|before-restore.zip` (local time).
- **Folders:** `C:\ReZeroDb\backups`, plus an optional second folder (still undecided: USB drive or a cloud-synced folder such as Google Drive).
- **Daily schedule:** a backup day runs 03:00–03:00. The daily backup is made at 03:00 if the app runs then, otherwise 5 minutes after startup. A failure retries after an hour. "Back up now" doesn't count as the daily one.
- **Keep rule:** the newest daily of each of the 14 most recent days that have one, and of each of the 6 most recent months that have one; applied to both folders after each daily backup. Manual and before-restore backups are never deleted automatically.
- **Verify:** loads the dump into a scratch database, compares row counts with `backup.json` (table names compared ignoring case), reads every zip entry, drops the scratch database. The result sits next to the zip as `.check.json`.
- **Restore** (typed "restore" to confirm): only for a backup with the same last migration; makes a before-restore backup first, loads the dump into the live database, replaces the files and covers folders, checks counts, triggers a sheet push, asks for an app restart. Older backups: by hand (gen 1 README, "Backups and restore").
- **Excel download:** one sheet per table, every row.
- Drill on 5 Dec 2026: a real backup (27 KB, 22 tables, 2,378 rows) verified and restored into a test database; the app opened on it with all data.

**For gen 2:** the gen-1 backup zip is the migration source. `database.sql` is plain MySQL SQL; the Excel download is easier to read from other languages. Load once, then check `10-golden-checks.md`.

## Files and covers (gen 1 phase 20)
- Base folder `C:\ReZeroDb` with `files\` and `covers\` inside (a setting; changing it moves nothing).
- Every upload is saved under a **random stored name**; the database keeps the original name. Only stored names are accepted by the download routes (no paths from the user).
- Attached files: PDF, EPUB, Word, images, up to 100 MB. PDFs and images open in the browser; EPUB and Word download under the original name. A file gone from the folder shows "File missing".
- Covers: images up to 10 MB, shown as uploaded (no resizing). A new cover gets a new stored name, so covers can be cached forever.
- Cover import (phase 29a): pictures checked **by their bytes only** (JPEG, PNG or WebP header, pixel size ≥ 200 × 200, ≤ 10 MB; GIF and web pages refused); of several links the largest valid picture wins; only adds (a book with a cover is kept); the downloader sends a generic client name only. **Never open or look at a cover image** when checking pages (they can show later-volume art): gen 1's screenshot script hid `img.cover` and checked covers by alt text and size.

## Logs (gen 1 phase 22, Serilog)
- One file per day, `rezerodb-yyyyMMdd.log`, in `C:\ReZeroDb\logs` (set in config, not in Settings: logging starts before the database opens). Deleted after 30 days by age; a day over 50 MB starts a second file.
- Level Information; framework and database libraries at Warning (no line per SQL command). One request line per page, attached file and Excel download; static files, covers and the live connection left out.
- Sheet events: one line per import, push, pull and cutover with the sync run number. Success Information; an expected failure Warning with the report's first paragraph; anything else Error with the exception.

## Crashes (gen 1 phase 22)
- A page crash shows "Something went wrong on this page. Your data is safe." with an **error ID** (`E-` + 6 characters without 0/O/1/I/L) and Reload. The log line "Page error {ErrorId} on /{page}" carries the same ID and the exception. The menu bar stays usable; navigating clears the panel.
- The server error page uses the same wording and logs "Request error {ErrorId}".
- For gen 2: the same idea per layer (a React error boundary showing the ID, the API returning an error ID in its error responses and logging it).

## Hosting (planned for gen 1 phase 40, not built)
- The PC is the server: the published app runs as a Windows background service without VS Code.
- It listens only on localhost. **Tailscale** (free) gives it a fixed HTTPS address through Tailscale Serve (e.g. `https://rezero.<network>.ts.net`), reachable from Bobi's phone (Samsung S26) over mobile data. Access limited to his devices; Tailscale Funnel never used. A Windows Firewall rule.
- Security headers: Content-Security-Policy, nosniff, Referrer-Policy, Permissions-Policy, HSTS, no Server header.
- Then (phase 41) a one-command safe deploy: back up, publish, stop the service, migrate, start, check a health endpoint, roll back if it fails. (Phase 42) a web app manifest with icons, a branded reconnect screen, edit-conflict protection ("Changed elsewhere: reload or overwrite").
- The PC must be on for the app to work. Nothing here costs money.

## Local machine facts (gen 1)
- Windows 11, VS Code, MySQL 8.0 local (root user). Gen 1 serves at `http://localhost:5080` (Bobi's debug port; checks run on another port such as 5090 so they never block his F5).
- Phone and tablet widths are checked in Chrome DevTools (390, 820, 1440 px); headless Chrome can't go below 500 px.
