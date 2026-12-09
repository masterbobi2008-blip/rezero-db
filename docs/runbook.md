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
- **Every pushed branch** gets a preview, built by Vercel from GitHub. The address is in the Vercel dashboard (project `rezero-db` → Deployments) and on the branch's commit in GitHub.
- **`main` goes to production only through CI**: the "Publish to production" job runs after the spoiler guard and the Go checks are green. `vercel.json` turns off Vercel's own automatic deploys of `main`.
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
