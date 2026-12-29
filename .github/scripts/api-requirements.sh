#!/usr/bin/env bash
# What Vercel installs for the two Python functions (phase 71): it reads one file,
# api/requirements.txt, for the whole folder, so the media service's and the jobs
# service's locked modules stand in it together. Run it after changing either
# lock. A module in both locks with two versions stops it: only one can be
# installed.
set -euo pipefail
cd "$(dirname "$0")/../.."
both="$(for part in media jobs; do
  (cd "$part" && uv export --locked --no-dev --no-emit-project --no-hashes --no-header --no-annotate)
done | tr -d '\r' | LC_ALL=C sort -u)"
twice="$(cut -d= -f1 <<<"$both" | sort | uniq -d)"
if [ -n "$twice" ]; then
  echo "Two versions of the same module: $twice" >&2
  exit 1
fi
printf '%s\n' "$both" >api/requirements.txt
