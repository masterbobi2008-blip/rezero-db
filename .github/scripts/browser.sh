#!/usr/bin/env bash
# The browser tests' helpers (D12 S2, phase 30). CI's "Browser" job runs them.
#
#   browser.sh start     builds the API, starts it on this runner as its own login
#                        (rezero_api) with a made-up account and a made-up session
#                        (-ci-session) and a throwaway passphrase (-ci-passphrase),
#                        waits until it answers, masks the passphrase in the log and
#                        sets E2E_PASSPHRASE_FILE for the next steps. The passphrase
#                        lives in a file on this runner only and is never printed.
#   browser.sh summary   reads web/test-results/results.json and writes to the job's
#                        summary: the tests that passed only on a retry ("flaky"), the
#                        accessibility results axe could not decide ("needs review"),
#                        the known findings, and Home's timing in a throttled browser.
#
# Needs: a migrated database with the made-up data on localhost:5432 (the job's
# service), go, jq.
set -euo pipefail

case "${1:-}" in
  start)
    go build -o "$RUNNER_TEMP/serve" ./server/cmd/serve
    DATABASE_URL="postgres://rezero_api@localhost:5432/postgres?sslmode=disable" \
      nohup "$RUNNER_TEMP/serve" \
        -ci-session "$RUNNER_TEMP/session.txt" \
        -ci-passphrase "$RUNNER_TEMP/passphrase.txt" \
        >"$RUNNER_TEMP/serve.log" 2>&1 &
    for _ in $(seq 1 30); do
      if curl -sf http://127.0.0.1:8080/api/v1/health >/dev/null; then break; fi
      sleep 1
    done
    curl -sf http://127.0.0.1:8080/api/v1/health >/dev/null
    echo "::add-mask::$(cat "$RUNNER_TEMP/passphrase.txt")"
    echo "::add-mask::$(cat "$RUNNER_TEMP/session.txt")"
    echo "E2E_PASSPHRASE_FILE=$RUNNER_TEMP/passphrase.txt" >> "$GITHUB_ENV"
    echo "The API is up on 127.0.0.1:8080."
    ;;

  summary)
    file="web/test-results/results.json"
    out="${GITHUB_STEP_SUMMARY:-/dev/stdout}"
    if [ ! -s "$file" ]; then
      echo "No results file ($file): the run stopped before it wrote one." >> "$out"
      exit 0
    fi
    {
      echo "## Browser tests"
      jq -r '.stats | "\(.expected) passed, \(.unexpected) failed, \(.flaky) flaky, \(.skipped) skipped, \(.duration / 1000 | floor) s."' "$file"
      flaky="$(jq -r '[.. | objects | select(has("tests")) | .title as $t | .tests[] | select(.status == "flaky") | "\(.projectName): \($t)"] | .[]' "$file")"
      if [ -n "$flaky" ]; then
        echo
        echo "### Flaky: passed only on a retry (fix before merging)"
        echo "$flaky" | sed 's/^/- /'
        echo "::warning::Some browser tests passed only on a retry (see the job summary)."
      fi
      review="$(jq -r '[.. | objects | select(has("tests")) | .tests[] | .annotations[]? | select(.type == "needs-review") | .description] | unique | .[]' "$file")"
      if [ -n "$review" ]; then
        echo
        echo "### Axe could not decide these (needs review, not blocking; phase 16 and 17 measured the contrast by hand)"
        echo "$review" | sed 's/^/- /'
      fi
      known="$(jq -r '[.. | objects | select(has("tests")) | .tests[] | .annotations[]? | select(.type == "known-finding") | .description] | unique | .[]' "$file")"
      if [ -n "$known" ]; then
        echo
        echo "### Known findings (recorded in the suite, left for their own chat)"
        echo "$known" | sed 's/^/- /'
      fi
      speed="$(jq -r '[.. | objects | select(has("tests")) | .tests[] | .annotations[]? | select(.type == "home-speed") | .description] | unique | .[]' "$file")"
      if [ -n "$speed" ]; then
        echo
        echo "### Home in a throttled real browser (1.6 Mbit/s, 150 ms, 4x slower CPU; a runner is noisy, so this never blocks)"
        echo "$speed" | sed 's/^/- /'
      fi
    } >> "$out"
    ;;

  *)
    echo "usage: browser.sh start|summary" >&2
    exit 2
    ;;
esac
