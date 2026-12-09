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
