# The evening of the switch

**Done on 1 and 2 Jan 2027, and it worked.** What went differently is at the end ("How it went"); the steps below have it in them for another time.

From gen 1 to gen 2, in order, in your own window. Do the steps one after the other and go on only when you see what "Good" says. If you see anything else, **stop there, paste the output to Claude** (it names no story and no key) and do what "If you stop here" says. Until step 8 nothing you use every day has changed.

| Step | What changes | Way back |
| --- | --- | --- |
| 1 The keys, and publishing | settings of the live app | none needed |
| 2 The restore test | nothing | none needed |
| 3 Gen 1's last evening | gen 1's push is off | switch it on again |
| 4 The restore point | nothing | none needed |
| 5 The move | the live app's data | leave it, or "Going back", 2 |
| 6 The names of the lists | the live app's data | the same |
| 7 The comparison | nothing | the same |
| 8 The real sheet | **your sheet** | "Going back", all of it |
| 9 The first backup | nothing | none needed |

**Log no reading in gen 1 from step 3 on, and nothing in gen 2 until step 8 is done.** Steps 3 to 8 belong to one day: finish before midnight, or begin again at step 3 the next day.

## Before you begin

**The window.** Every step runs in PowerShell. In each new window, first:
```powershell
cd C:\dev\rezero-db
Get-Content .env | Where-Object { $_ -match '^\s*([A-Z_]+)=(.*)$' } | ForEach-Object { Set-Item "env:$($Matches[1])" $Matches[2] }
```

**Previews are behind Vercel's wall.** From tonight a preview is a copy of your real data. Vercel → `rezero-db` → Settings → Deployment Protection: `Vercel Authentication` must be **on**.

**There is room in Neon.** The evening needs three free places of the ten:
```powershell
npx --yes neonctl@9.15.3 branches list --project-id cold-truth-38825327
```
Good: at most 7 branches. If there are more, delete old `restore/…` ones ("If the branch limit is reached" in `docs/runbook.md`).

## 1. The keys, and publishing

**On the laptop.** This gives the live app's reading login a password, makes the live app's jobs key, and writes both into `.env`. It shows nothing:
```powershell
npx --yes neonctl@9.15.3 roles reset-password rezero_backup --branch production --project-id cold-truth-38825327 -o json > $null
$db = npx --yes neonctl@9.15.3 connection-string production --role-name rezero_backup --pooled --project-id cold-truth-38825327
if (-not $db) { throw 'Neon gave no connection string: sign in to neonctl first.' }
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $key = -join ($b | ForEach-Object { $_.ToString('x2') })
$lines = @(Get-Content .env | Where-Object { $_ -notmatch '^(LIVE_API_URL|LIVE_JOBS_API_KEY|LIVE_BACKUP_DATABASE_URL|BACKUP_API_URL)=' })
[IO.File]::WriteAllLines("$PWD\.env", [string[]]($lines + "LIVE_API_URL=https://rezero-db.vercel.app" + "LIVE_JOBS_API_KEY=$key" + "LIVE_BACKUP_DATABASE_URL=$db" + "BACKUP_API_URL=https://rezero-db.vercel.app"), (New-Object Text.UTF8Encoding $false)); Remove-Variable db, b, key, lines
```
Load `.env` again (the two lines above). Then the two keys' hashes go into the live database:
```powershell
$env:LIVE_DB = npx --yes neonctl@9.15.3 connection-string production --role-name neondb_owner --project-id cold-truth-38825327
$mine = $env:JOBS_API_KEY; $env:JOBS_API_KEY = $env:LIVE_JOBS_API_KEY
go run ./server/cmd/account -env LIVE_DB jobs-key
$env:JOBS_API_KEY = $mine
go run ./server/cmd/account -env LIVE_DB backup-key
Remove-Item env:LIVE_DB; Remove-Variable mine
```
Good: `The jobs service's key is stored (only its hash).` and the same for `backup`.

**In Vercel** → `rezero-db` → Settings → Environment Variables. Four settings, each only for `Production` and `Sensitive`. If one is there already, edit it. Run one line, paste into the setting of that name, then run the next:
```powershell
Get-Content $env:GOOGLE_KEY_FILE -Raw | Set-Clipboard      # GOOGLE_SERVICE_ACCOUNT
$env:LIVE_JOBS_API_KEY | Set-Clipboard                     # JOBS_API_KEY
$env:LIVE_BACKUP_DATABASE_URL | Set-Clipboard              # BACKUP_DATABASE_URL
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); -join ($b | ForEach-Object { $_.ToString('x2') }) | Set-Clipboard   # CRON_SECRET
Set-Clipboard ' '                                          # at the end
```

**Publish.** Settings count only for a new version. Tell Claude to merge the pull request of phases 76 to 78: that publishes them too, in about 20 minutes. If it was merged before the settings were there, open GitHub → Actions → the newest run on `main` → `Re-run all jobs`. Afterwards the laptop needs the same version:
```powershell
git switch main; git pull
(Invoke-RestMethod https://rezero-db.vercel.app/api/v1/health) | Format-List
```
Good: the version is 0.76 or later. In the live app, Settings → Google Sheet says `No sheet linked yet`, and the window behind `Link your sheet` shows the address the sheet is shared with. Settings → Backups doesn't say `Backups aren't set up yet`.

**Google's key may need a second publish.** If that window shows no address, the live app doesn't have the key yet: GitHub → Actions → the newest run on `main` → the job `Publish to production` → `Re-run job`, and look again.

**If you stop here:** nothing to do. The live app makes a backup every night from now on, and has no sheet.

## 2. The restore test (phase 77)

It shows that a backup of your real data can be put back. Do "Try it on a branch (the drill)" in `docs/runbook.md`, all six steps, with **`dev`** in place of `production` in its step 2: the live app has none of your data yet. Use a window of its own, and close it at the end.

Good: `… every count and every checksum is the zip's.`, `The database is restored.`, and Home, Side content and Rankings show what the app on the laptop shows. The branch `drill` is deleted.

- `restore.other_migration`: that backup is older than the newest tables. Start the app on the laptop ("Run it on the laptop"), Settings → Backups → `Back up now`, fetch it (`$env:BACKUP_API_URL = 'http://127.0.0.1:8080'` first, only in that window), and take the new one.

**Before you go on, look once more at the live app:** Settings → Google Sheet → `Link your sheet` must show the email address the sheet is shared with. Without it step 8 can't work (step 1, "Google's key may need a second publish").

**If you stop here:** delete the branch `drill`. Without this test, don't switch.

## 3. Gen 1's last evening

1. **Log everything you have read** in gen 1.
2. Gen 1 → Settings → Google Sheet → **`Push now`**. Good: `The sheet is up to date`.
3. There, switch **`Push automatically after each save`** off.
4. Settings → Backups → **`Back up now`**, then **`Download everything as Excel`**, right after each other.
5. These put both where the move reads them, and older files out of the way. If your backup folder is another one, change the first line:
   ```powershell
   $from = 'C:\ReZeroDb\backups'
   $old = "data\sealed\older\$(Get-Date -Format yyyy-MM-dd-HHmmss)"
   New-Item -ItemType Directory -Force data\sealed\gen1, data\sealed\compare, $old > $null
   Get-ChildItem data\sealed\gen1, data\sealed\compare -File | Where-Object Extension -in '.zip', '.xlsx' | Move-Item -Destination $old
   Get-ChildItem "$from\*.zip" | Sort-Object LastWriteTime | Select-Object -Last 1 | Copy-Item -Destination data\sealed\gen1
   Get-ChildItem "$HOME\Downloads\*.xlsx" | Sort-Object LastWriteTime | Select-Object -Last 1 | Move-Item -Destination data\sealed\gen1
   ```
6. **The real sheet**, in the browser: **File → Version history → Name current version**, call it `before gen 2`. That name is your way back. Then **File → Download → Microsoft Excel (.xlsx)**, and:
   ```powershell
   Get-ChildItem "$HOME\Downloads\*.xlsx" | Sort-Object LastWriteTime | Select-Object -Last 1 | Move-Item -Destination data\sealed\compare
   Get-ChildItem data\sealed\gen1, data\sealed\compare -File | Group-Object { $_.Directory.Name + ' ' + $_.Extension } -NoElement
   ```
   Good: `gen1 .zip`, `gen1 .xlsx` and `compare .xlsx`, each with a count of 1.
7. **See that gen 1 really is quiet.** It also pushes when it starts. Close it, start it, wait two minutes, and open Settings → Sync history: the newest line must still be your `Push now`. Then close gen 1 for the evening. **If there is a newer push, stop:** two apps would write into one sheet. Tell Claude.

**If you stop here:** switch gen 1's push on again and go on as always.

## 4. The restore point

It keeps the live database as it is now, with the keys of step 1:
```powershell
npx --yes neonctl@9.15.3 branches create --name before-switch --parent production --no-compute --no-secrets --project-id cold-truth-38825327 > $null
npx --yes neonctl@9.15.3 branches list --project-id cold-truth-38825327
```
Good: `before-switch` is in the list. If a key or a password of step 1 is changed later this evening, delete this branch and make it again.

**If you stop here:** as after step 3. The branch may stay.

## 5. The move

The live app's own move login gets a password, for this window only:
```powershell
npx --yes neonctl@9.15.3 roles reset-password rezero_move --branch production --project-id cold-truth-38825327 -o json > $null
$env:MOVE_DATABASE_URL = npx --yes neonctl@9.15.3 connection-string production --role-name rezero_move --project-id cold-truth-38825327
```
**The rehearsal.** It does everything and takes it back. It asks for the words `move to production`:
```powershell
uv run --project tools/move move run --check --production
```
Good: every line says `ok`, "Files" would upload 0 or only covers you added lately, and the last line is `PASS: every count matches backup.json`. The counts are gen 1's of today: at least 106 stories, 128 sessions, 204 ratings and 714 values.

**The move**, with the same words:
```powershell
uv run --project tools/move move run --production
```
Good: `PASS` again.

- `guard.foreign_rows`: the live database holds something you made in gen 2. There is no way past this on the live app, on purpose. Often it is old test sessions, and one in the Trash counts too. Stop and paste the counts to Claude.
- `FAIL` or any code: nothing was written.

**If you stop here:** the live app shows a copy of today. Go on with gen 1 (switch its push on). The move may run again another day as long as step 6 wasn't done and nothing was saved in gen 2.

## 6. The names of the lists

```powershell
npx --yes neonctl@9.15.3 roles reset-password rezero_ref --branch production --project-id cold-truth-38825327 -o json > $null
$env:REF_DATABASE_URL = npx --yes neonctl@9.15.3 connection-string production --role-name rezero_ref --project-id cold-truth-38825327
go run ./server/cmd/reference load --check --production
```
It asks for the words `load to production`. Good: the last line is `CHECK DONE: nothing was written.` Then the same without `--check`, and the search for hidden names:
```powershell
go run ./server/cmd/reference load --production
go run ./server/cmd/reference leakcheck
```
Good: `PASS: committed …`, then `PASS: 0 hidden phrases found on their own`.

**If you stop here:** as after step 5, but before another evening the live database must go back to the restore point ("Going back", 2), because the move refuses the lists' rows. **If the search finds a hidden phrase,** don't open the live app: do "Going back", 2, at once.

## 7. The comparison

It asks for the words `compare with production`:
```powershell
uv run --locked --project jobs python -m rezero_jobs compare --production
```
Good: the last line is `Everything matches`. Then open the live app on the laptop and the phone: Home must show gen 1's last day.

- `3 kinds of differences to look at`, or any number: stop, paste all of it to Claude. The file it names is for you alone.
- `The files don't belong together`: something was logged or pushed in between. Begin again at step 3.

**Close the two doors again**, whatever it said. The passwords you just used stop working:
```powershell
npx --yes neonctl@9.15.3 roles reset-password rezero_move --branch production --project-id cold-truth-38825327 -o json > $null
npx --yes neonctl@9.15.3 roles reset-password rezero_ref --branch production --project-id cold-truth-38825327 -o json > $null
Remove-Item env:MOVE_DATABASE_URL, env:REF_DATABASE_URL
```

**If you stop here:** as after step 6. **This is the last place where nothing you use has changed.**

## 8. The real sheet

Gen 1 is closed and its push is off (step 3).

1. **Link it.** In the live app: Settings → Google Sheet → `Link your sheet`, paste the address of the **real** sheet. Good: `Your sheet is linked`, with its name. Linking writes nothing. **Don't press `Push now` yet, and save nothing in the app:** a save would push by itself.
2. **The stories by name.** Both lines ask for the words `link to production`. The first writes nothing:
   ```powershell
   uv run --locked --project jobs python -m rezero_jobs link --check --production
   uv run --locked --project jobs python -m rezero_jobs link --production
   ```
   Good: the first says `Nothing was written.`, and as many cells for Sidecontent as you have stories in that tab. Run the second only then; it says `The sheet is written.` A row it left alone is named by its number: correct the name in the sheet, and run both again.
3. **The first push.** Both lines ask for the words `push to production`:
   ```powershell
   uv run --locked --project jobs python -m rezero_jobs push --check --production
   ```
   Good: the changes are in the `app_` tabs, because every ID is new. Daily Log, Mainline Volumes, Journey Timeline and Sidecontent say 0, or a handful. **If one of those four says more, stop:** nothing is written yet. Otherwise:
   ```powershell
   uv run --locked --project jobs python -m rezero_jobs push --production
   ```
   Good: `The sheet is written.` Run the `--check` once more: 0 everywhere, only `app_Meta` may say 1 (the time of the push).
4. **Look.** In the browser, the sheet's Dashboard and your lists are right, and nothing says `#REF!` or `#N/A` that didn't before. In the live app, Settings says `Your sheet is up to date`. Now log your next reading in gen 2: within a minute it is in the sheet.

- `sheet.not_the_test_copy`: the version with the new lock isn't live (step 1, "Publish").
- `live.…`: "If a command stops" below. `google.…` and `sheet.…`: "If it stops" under "The Google Sheet" in `docs/runbook.md`.

**If you stop between 1 and 3:** switch `Push after each save` off in the live app, or the night's push writes the sheet by itself. **If gen 1 is to go on,** do all of "Going back".

## 9. The first backup of the live app

1. In the live app: Settings → Backups → `Back up now`. After a minute: `Check this backup` in its three dots. Good: `All right, checked today`.
2. Fetch it:
   ```powershell
   uv run --locked --project jobs python -m rezero_jobs backup fetch
   ```
   Good: at least one new backup and no `Stopped:`. In the app: `On your laptop since …`.
3. **The real spines.** Gen 1 has none, so the move doesn't bring them: "Real spines", "The live app" in `docs/runbook.md`.
4. Let Windows do that every day: "Let Windows fetch them by itself" in `docs/runbook.md`, four lines.

**Gen 1 stays closed** from now on: only to look something up, and with its push off. **Tell Claude that the switch worked:** then comes version 1.0. Your story library comes into the live app with phase 78.1; until then its PDFs and lists are missing there.

After a week without trouble, delete the restore point:
```powershell
npx --yes neonctl@9.15.3 branches delete before-switch --project-id cold-truth-38825327
```

## Going back to gen 1

Gen 1 and its data were never touched. What you logged in gen 2 since the switch is only there: write it down first, and log it in gen 1 afterwards.

1. **Stop gen 2's push.** Live app → Settings → Google Sheet: `Push after each save` off.
2. **The live database as it was before the move.** It also takes the link to your sheet away. What was there stays as a branch `after-switch`:
   ```powershell
   npx --yes neonctl@9.15.3 branches restore production before-switch --preserve-under-name after-switch --project-id cold-truth-38825327
   ```
   Good: after a minute the live app opens without your data, and Settings → Google Sheet says `No sheet linked yet`. You are still signed in, and the keys still fit. In Neon's website it is Branches → `production` → Restore.
3. **The sheet.** In the browser: File → Version history → See version history → `before gen 2` → **Restore this version**. It brings back gen 1's numbers in Sidecontent, by which gen 1 finds its rows. What you typed into the sheet yourself since then is gone too: copy it out first.
4. **Gen 1.** Start it, Settings → Google Sheet → switch `Push automatically after each save` on, then `Push now`. Good: `The sheet is up to date`.

Another evening begins again at step 3; delete `after-switch` before it.

## If a command stops

The commands with `--production` print `Stopped:` and a code, and have then done nothing.
- **`live.not_confirmed`:** the words weren't typed exactly.
- **`live.no_address`, `live.no_key`, `live.no_database`, `live.no_production_host`:** `.env` isn't loaded in this window, or step 1 wasn't done.
- **`live.not_the_live_app`:** what answers isn't the live app, or not yet the new version (step 1, "Publish").
- **`live.not_production`:** `LIVE_BACKUP_DATABASE_URL` isn't the live database's. Do the first part of step 1 again.
- **`live.production_needs_flag`:** the address is the live app's and `--production` is missing.
- **`live.bad_address`, `live.bad_database`:** that line in `.env` is damaged. Do the first part of step 1 again.
- **`api.key_refused`:** the hash of step 1 isn't that of the key in `.env`. **`api.unreachable`:** no internet, or the live app is being published.
- **`guard.…`:** the move ("If it refuses or fails" under "The move"). **`lock.…`:** the lists, the same under "The reference loader". **`compare.…`:** "The comparison".

## How it went (1 and 2 Jan 2027)

The restore test passed (36 tables, 4,140 rows), the move passed, the comparison ended with `Everything matches`, the real sheet was linked and pushed, three new days were logged and reached it, the first live backup came to the laptop, and the Windows task returned 0. Four things went differently:

1. **The move stopped at `guard.foreign_rows`.** The live database still held 4 old test sessions. It went on once they were deleted.
2. **Google's key didn't reach the live app** until the publish job had run a second time. Since then steps 1 and 2 say to look for the email address behind `Link your sheet`.
3. **The search for hidden names (step 6) failed,** with two false alarms. Nothing hidden was shown: one was his own focus note in the search behind `Add a story` on a volume's page, the other two prepared books called only by the series' name, `EX Volume` and a number. Both are excused since version 1.0, as narrowly as they can be; tests prove that a hidden name in the same places is still found.
4. **The real spines weren't on the live app.** They had only ever been put into `dev`, and the import couldn't do more. Since version 1.0 it can (step 9).

## How this page was checked

Every command stands in the code or in `docs/runbook.md`. The whole order runs in CI on made-up data: `jobs/tests/test_switch.py` plays it on a database that every command takes for production, with a made-up Google and a made-up store: the keys, the restore point, the move, the lists, the comparison, linking, the push, a save, the backup and its restore, and going back. What no test can show: Neon's, Vercel's and Google's own pages, and gen 1.
