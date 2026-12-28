#!/usr/bin/env bash
# The fuzz tests (D7 R3, D18 F3, phase 34.1). CI runs the targets a push can
# have broken; nightly.yml runs them all on main. A new target gets a line in
# `targets` below.
#
#   fuzz.sh all              runs every target
#   fuzz.sh changed <base>   runs the targets whose code differs between <base>
#                            and HEAD (every one when <base> is unknown)
#   fuzz.sh list <base>      only prints what `changed <base>` would run
#
# A target's code is its package and every package of this repository the
# package or its tests use (Go works that out), with their testdata. FuzzLogCheck
# is the exception: its package uses nearly all of server/, so it runs only when
# the log check itself changes. A change to the Go version or to server's
# libraries runs everything.
#
# Needs: go, git (with the history <base> is in).
set -euo pipefail

module="github.com/masterbobi2008-blip/rezero-db"
seconds=20

targets="
server/internal/rules/rounding FuzzRoundSymmetric
server/internal/rules/scoring FuzzV3
server/internal/rules/scoring FuzzSum
server/internal/rules/calendar FuzzDays
server/internal/rules/journey FuzzDailyStats
server/internal/rules/journey FuzzTimeline
server/internal/rules/journey FuzzRanges
server/internal/rules/queue FuzzReorder
server/internal/rules/chapters FuzzParts
server/internal/rules/chapters FuzzTheEditorAgreesWithTheMap
server/internal/auth/password FuzzParse
server/internal/rules/reveal FuzzRevealsOnlyGrow
server/internal/views FuzzLogCheck
"

mode="${1:-}"
base="${2:-}"
case "$mode" in
  all) ;;
  changed | list) ;;
  *)
    echo "usage: fuzz.sh all | changed <base> | list <base>" >&2
    exit 2
    ;;
esac

# Why everything runs, or nothing when the choice is by what changed.
why=""
changed=""
if [ "$mode" = "all" ]; then
  why="asked for"
elif ! git cat-file -e "$base^{commit}" 2>/dev/null; then
  why="there is no commit to compare with"
else
  # --no-renames: a moved file counts where it was and where it is now.
  changed="$(git diff --name-only --no-renames "$base" HEAD)"
  if echo "$changed" | grep -q -E '^(go\.work|server/go\.(mod|sum))$'; then
    why="the Go version or the libraries changed"
  fi
fi

# affected <package folder> <target>: did its code change?
affected() {
  if [ "$2" = "FuzzLogCheck" ]; then
    echo "$changed" | grep -q -E '^server/internal/views/(log\.go|log_test\.go|testdata/fuzz/FuzzLogCheck/.*)$'
    return
  fi
  local deps dir file
  deps="$(go list -deps -test -f '{{.ImportPath}}' "./$1")"
  deps="$(echo "$deps" | cut -d' ' -f1 | grep "^$module/" | sed "s#^$module/##" | sort -u)"
  for file in $changed; do
    for dir in $deps; do
      if [ "${file%/*}" = "$dir" ] || [[ "$file" == "$dir"/testdata/* ]]; then
        return 0
      fi
    done
  done
  return 1
}

run=()
while read -r dir name; do
  [ -n "$dir" ] || continue
  if [ -n "$why" ] || affected "$dir" "$name"; then
    run+=("$dir $name")
  fi
done <<<"$targets"

if [ -n "$why" ]; then echo "Every fuzz target: $why."; fi
echo "Fuzz targets to run: ${#run[@]}"
for target in "${run[@]+"${run[@]}"}"; do echo "  $target"; done
[ "$mode" = "list" ] && exit 0

# All of them are tried, so one run shows every failure.
failed=0
for target in "${run[@]+"${run[@]}"}"; do
  read -r dir name <<<"$target"
  go test "./$dir" -run '^$' -fuzz "^$name\$" -fuzztime "${seconds}s" || failed=1
done
exit $failed
