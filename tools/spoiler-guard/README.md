# Spoiler guard

Blocks any commit that contains a name from a volume Bobi hasn't read yet: in a file, a file name or a commit message. It never prints a name: only the file, the line and a short match ID such as `match 1a2b3c4d`.

## How it works
- The names still hidden are kept only as **salted hashes** (HMAC-SHA256, 16 hex characters each). Without the salt, a hash can't be checked against a guess.
- Every text is split into words the same way names are ("First-Last", "first_last", "FirstLast" and "first last" all match), and every run of 1 to N words is hashed and looked up. A run may cross a line break.
- **On the laptop**, the pre-commit and commit-msg hooks in `.githooks/` read `data/guard/salt` and `data/guard/hidden.txt` (never committed).
- **In CI**, the same check reads the GitHub secrets `GUARD_SALT` and `GUARD_HASHES` and scans every tracked file and every commit message. Missing secrets make CI fail: the guard fails closed.
- Every list also holds a made-up **test canary** name (in `canary.go`), so `selftest` can prove the loaded list blocks it.
- Binary files (pictures, PDFs) can't be read and are skipped; the report counts them.
- Phase 1 guards the character and location master lists. Chapter titles and the research files join in phase 23, when the reference loader exists.

## Commands
Run from the repository's root folder:

| Command | What it does |
| --- | --- |
| `go run ./tools/spoiler-guard inspect <folder>` | Shows the files' structure: names of fields, row counts, number ranges. Never a value |
| `go run ./tools/spoiler-guard build --position N <files>` | Builds the hashed list from master lists; N is the last finished volume. Prints counts only |
| `go run ./tools/spoiler-guard scan --staged` | What the pre-commit hook runs |
| `go run ./tools/spoiler-guard scan --all --messages` | What CI runs |
| `go run ./tools/spoiler-guard scan --dir web/dist` | Checks every file in a folder git doesn't track: CI runs it on the web app's build (phase 11), third-party code included. A match inside a library is still a stop: ask before anything else |
| `go run ./tools/spoiler-guard selftest` | Proves the loaded list blocks the canary |

**Claude Code is blocked from `data/sealed/`**, so Bobi runs `inspect` and `build` himself, in his own PowerShell window.

## When the reading position moves (Bobi, on the laptop)
1. `go run ./tools/spoiler-guard build --position N <the master list files>` with the new last finished volume (the exact command is in the runbook from phase 1).
2. Upload the new list to GitHub, without printing it:
   ```powershell
   Get-Content data/guard/hidden.txt -Raw | gh secret set GUARD_HASHES
   Get-Content data/guard/hidden.txt -Raw | gh secret set GUARD_HASHES --app dependabot
   ```
3. Update the reading position in the root `CLAUDE.md`.

The salt is made once and kept: allowlist IDs depend on it. Only delete `data/guard/salt` together with every line of `allow.txt`, then rebuild and upload both secrets again.

## False alarms
A hidden name can also be an ordinary English word. When a match is only that word, used in its ordinary sense:
1. Prefer rewording the line.
2. Otherwise add `<match id> <path or pattern>` to `allow.txt` (for example `1a2b3c4d docs/spec/*.md`). The ID is a hash prefix and reveals nothing by itself; scope it to as few paths as possible.

Never "fix" a real match by splitting or misspelling the name: remove it.
