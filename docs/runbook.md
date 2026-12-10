# Runbook

How to do things by hand. Updated every phase (HELP-5). All commands are for PowerShell, run from `C:\dev\rezero-db`.

## The spoiler guard

### Set up on a laptop (once)
```powershell
git config core.hooksPath .githooks
```

### Rebuild the hidden-name list (when you finish a volume)
Claude Code can't read `data/sealed/`, so you run these yourself.
1. Build the list. Change `--position` to the last volume you have finished:
   ```powershell
   go run ./tools/spoiler-guard build --position 6 --sections characters,locations data/sealed/data/research/rezero-entries-research.json data/sealed/data/spoiler-guarded/characters.tsv data/sealed/data/spoiler-guarded/locations.tsv
   ```
   It prints only counts. On 9 Dec 2026 (position 6): 348 rows read, 170 phrases guarded.
2. Upload it to GitHub without printing it:
   ```powershell
   Get-Content data/guard/hidden.txt -Raw | gh secret set GUARD_HASHES
   Get-Content data/guard/hidden.txt -Raw | gh secret set GUARD_HASHES --app dependabot
   ```
3. Check it: `go run ./tools/spoiler-guard selftest`, then update the reading position in `CLAUDE.md`.

The salt (`data/guard/salt`) is made once. It's uploaded once too, as `GUARD_SALT` (for Actions and for Dependabot):
```powershell
Get-Content data/guard/salt -Raw | gh secret set GUARD_SALT
Get-Content data/guard/salt -Raw | gh secret set GUARD_SALT --app dependabot
```
It, and it's inside every backup of `data/`. If it's lost: see `tools/spoiler-guard/README.md`.

## Vercel

### How deploys work
- **Every pushed `phase-…` branch** gets a preview, published by CI (from phase 6) once the spoiler guard and the database job are green, with its own Neon branch. Find its address with `vercel ls` (or Vercel → project `rezero-db` → Deployments). Other branches (Dependabot's) get no preview.
- **`main` goes to production only through CI**: the "Publish to production" job runs after the spoiler guard, the Go checks and the database job are green. `vercel.json` turns off all of Vercel's own automatic deploys.
- **Region:** functions run in `fra1` (Frankfurt), set in `vercel.json`. `/api/v1/health` reports the region it answered from.

### Preview sign-in wall
Vercel protects preview addresses with a Vercel sign-in by default; the production address is not protected. To open previews on the phone, either sign in to Vercel once in the phone's browser, or switch the wall off: Vercel → project `rezero-db` → Settings → Deployment Protection → Vercel Authentication → off. That's safe only while the app holds no real data (until phase 21); from phase 12 the app has its own sign-in.

### Renew the production token (once a year; next due December 2027)
Order matters: **paste the command first, copy the token last.** Copying a command replaces the token in the clipboard (that's what went wrong on 9 Dec 2026).
1. Vercel → Account Settings → Tokens (https://vercel.com/account/settings/tokens) → Create: name `rezero-db GitHub Actions`, scope your own Hobby account, expiration 1 year. Keep the dialog open.
2. Paste this into PowerShell and press Enter. It waits:
   ```powershell
   Read-Host "Now copy the token with Vercel's copy icon, then press Enter here"; $t = (Get-Clipboard -Raw).Trim(); $t.Length; $t -match '^\w+$'
   ```
3. Click the token's copy icon in Vercel, come back, press Enter. You should see a length (about 60 in Dec 2026) and `True`. `False` means the clipboard holds something else: copy again and repeat step 2.
4. Then:
   ```powershell
   gh secret set VERCEL_TOKEN --body $t; Remove-Variable t; Set-Clipboard -Value ' '
   ```
5. Delete the old token in Vercel (leave the Vercel CLI's own sign-in token alone).
6. Check: Actions → the latest run on `main` → "Re-run failed jobs" if "Publish to production" had failed.

### Publish by hand (if CI can't)
```powershell
vercel deploy --prod
```

## Go and the golden checks (from phase 2)
Go's introduction, with every command: `docs/go-intro.md`.

### The golden-check page
- Production: https://rezero-db.vercel.app/golden. A preview: its address + `/golden`.
- The top line says "N of N green". Any red row shows expected and actual side by side.
- Above it, "Today in Sofia: 9 Dec 2026 · journey day 162" is live: worked out on each visit from the server's clock and the time-zone data built into the program (phase 3). If it ever shows the wrong day around midnight, the time zone is wrong.

### Run the checks on the laptop
```powershell
go test ./server/...
```
`ok` on every line means every golden check is green. `go test -v ./server/internal/golden` also prints "446 of 446 golden checks green" (phase 4's count: 222 for scoring, 174 for the journey, 29 for the queue, 21 for the chapters). The queue and chapter checks have no golden file: they are the spec's rules worked out by hand on made-up books, plus the real log's pace (phase 4).

### If a golden file in `docs/spec/golden/` ever changes
The server holds its own copies in `server/internal/golden/files/` (built into the program). Ask Claude Code to copy the file again: the copy needs LF line endings and no byte-order mark, which Windows PowerShell's own copy commands don't guarantee. Then check:
```powershell
go test ./server/internal/golden
```
`TestCopiesMatchTheSpec` fails until the copies match.

## The database (from phase 6)

### What exists
- **Neon project `rezero-db`** (ID `cold-truth-38825327`, Frankfurt, PostgreSQL 18), in your organisation `org-twilight-frog-18392227`. The other project, `my-first-project`, isn't used.
- **Branches** (Neon Free allows **10**, the main one included):
  | Branch | What it's for | Made by |
  | --- | --- | --- |
  | `production` | the live app | Neon (the default branch) |
  | `dev` | the app run on the laptop | phase 6 |
  | `test` | the database tests on the laptop | phase 6 |
  | `preview/phase-N` | that phase's preview: a fresh copy of production on every push, then the phase's migrations | CI, deleted once the phase is merged |
  | `restore/<date>-<commit>` | production just before a deploy that migrated it (no compute) | CI; the newest 3 are kept |
- **Every compute is 0.25 CU fixed**, so the 100 free CU-hours a month last 400 awake hours. A branch sleeps after 5 quiet minutes.
- **Secrets and settings:** GitHub secret `NEON_API_KEY` and variable `NEON_PROJECT_ID` (CI); Vercel `DATABASE_URL`, Production only, stored as a Secret; the laptop's `.env` holds `DATABASE_URL` (dev) and `TEST_DATABASE_URL` (test). Previews get their `DATABASE_URL` from CI, per deployment.

### Neon's command-line tool on the laptop
- Sign in once: `npx --yes neonctl@9.15.3 auth` (opens the browser).
- Every command needs the project: add `--project-id cold-truth-38825327`. For example, the branches: `npx neonctl@9.15.3 branches list --project-id cold-truth-38825327`.
- It never needs to print a connection string for you: the commands below pipe them where they go.

### Load `.env` into PowerShell (once per window)
```powershell
Get-Content .env | Where-Object { $_ -match '^\s*([A-Z_]+)=(.*)$' } | ForEach-Object { Set-Item "env:$($Matches[1])" $Matches[2] }
```

### Migrations
- Status of the dev database: `go run ./server/cmd/migrate status` (after loading `.env`).
- Apply new ones: `go run ./server/cmd/migrate up`. The test database: add `-env TEST_DATABASE_URL`.
- The database tests on the laptop: `go test ./server/internal/database` (needs `TEST_DATABASE_URL`; without it they're skipped).
- **CI does production itself:** on `main`, if a migration is new, it makes a `restore/…` branch, migrates production, publishes, then deletes merged previews' branches and older restore points.
- A new migration: the next number (`00008_what_it_does.sql`), an Up and a Down part, and the table added to `server/internal/database/database.go`. Never edit one that's on `main`.

### Roll production back to a restore point
1. Neon console → project `rezero-db` → **Branches** → `production` → **Restore** → choose the `restore/…` branch (or a moment in the last **6 hours**: Free keeps 6 hours of history).
2. Neon keeps production's old state as a backup branch: delete it afterwards, because it counts towards the 10.
3. If the restore went to before a migration, publish the matching older commit, or add a new migration that fits.

### Replace the Neon API key (if it leaks, or once a year)
Neon console → **Settings → API keys** → create the new key (keep the dialog open), then:
```powershell
Read-Host "Now copy the Neon API key, then press Enter here"; $t = (Get-Clipboard -Raw).Trim(); $t.Length; $t -match '^[\w-]+$'
```
Click the key's copy icon, press Enter (a length and `True`), then:
```powershell
gh secret set NEON_API_KEY --body $t; Remove-Variable t; Set-Clipboard -Value ' '
```
Revoke the old key in Neon.

### If the branch limit is reached
CI's preview job fails with a branch-limit error. List the branches (above), then delete old `preview/…` or `restore/…` ones: `npx neonctl@9.15.3 branches delete <name> --project-id cold-truth-38825327`. Never delete `production`, `dev` or `test`.
