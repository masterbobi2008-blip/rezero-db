# Copies the backups onto this laptop (phase 73). Windows runs it once a day and at
# sign-in, after the task of docs/runbook.md, "Backups", is made. It takes its own three
# settings from .env, never deletes anything, and ends with 0 when all is well.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
Get-Content .env | Where-Object { $_ -match '^\s*(BACKUP_FETCH_KEY|BACKUP_FOLDER|BACKUP_API_URL)=(.*)$' } |
    ForEach-Object { Set-Item "env:$($Matches[1])" $Matches[2] }
$ErrorActionPreference = 'Continue'
uv run --locked --project jobs python -m rezero_jobs backup fetch
exit $LASTEXITCODE
