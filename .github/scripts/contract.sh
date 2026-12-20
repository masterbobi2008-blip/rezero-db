#!/usr/bin/env bash
# The contract checks (D12 S2, phase 10). CI's "Contract" job runs them.
#
#   contract.sh breaking     the breaking-change check: oasdiff compares
#                            contract/openapi.yaml with main's (on main: with
#                            the commit before) and fails on a breaking change
#                            not listed in contract/breaking-allowed.txt
#   contract.sh canaries <file>...
#                            fail if a hidden value's marker (CANARY#) is in
#                            any of the files (Schemathesis's recorded
#                            answers, the server's log)
#
#   contract.sh canaries-before-saves <file.har>
#                            the same for the full Schemathesis run, which also
#                            saves: only its answers up to the first save that
#                            worked are searched (a save can show the queue's
#                            current item on purpose; the reads-only run covers
#                            every read strictly)
#
#   contract.sh speed       Home's API time (PERF-5, phase 29): GET /views/home
#                            20 times with the made-up session (SESSION_TOKEN);
#                            the median must be at most 300 ms
#
# oasdiff (Apache-2.0) runs pinned with `go run`, like sqlc; nothing is added
# to a go.mod.
set -euo pipefail

OASDIFF=github.com/oasdiff/oasdiff@v1.43.0
CONTRACT=contract/openapi.yaml
ALLOWED=contract/breaking-allowed.txt
CANARY='CANARY#'

case "${1:-}" in
  breaking)
    if [ "${GITHUB_REF_NAME:-}" = "main" ]; then
      base="HEAD^" # main moves one squashed phase at a time
    else
      base="$(git merge-base origin/main HEAD)"
    fi
    tmp="$(mktemp -d)"
    trap 'rm -rf "$tmp"' EXIT
    if ! git show "$base:$CONTRACT" >"$tmp/base.yaml" 2>/dev/null; then
      echo "No contract at $base: nothing to compare."
      exit 0
    fi
    echo "Comparing $CONTRACT with $(git rev-parse --short "$base")'s."
    if ! go run "$OASDIFF" breaking "$tmp/base.yaml" "$CONTRACT" --err-ignore "$ALLOWED" --fail-on ERR; then
      echo "::error::The contract has a breaking change (above). Split it across two phases, or, if no client can be hurt by it, list it in $ALLOWED with the reason."
      exit 1
    fi
    echo "No breaking change outside $ALLOWED."
    ;;

  canaries)
    shift
    found=""
    for f in "$@"; do
      if [ ! -s "$f" ]; then
        echo "::error::$f is missing or empty: nothing was checked."
        exit 1
      fi
      # Counts only: a match is a leak, and the hidden value is never printed.
      n="$(grep -c -F "$CANARY" "$f" || true)"
      echo "$f: $n lines with a hidden value's marker."
      [ "$n" = "0" ] || found=1
      # Where it came from, still without a value (phase 26): the method, the
      # route with every ID taken out, the status, and whether the marker was in
      # the answer or in the request. Only for the HAR file (it is JSON).
      if [ "$n" != "0" ] && [ "${f##*.}" = "har" ] && command -v jq >/dev/null 2>&1; then
        echo "Answers and requests holding the marker, by route and status:"
        jq -r '
          def route: (.request.url | sub("\\?.*$"; "") | sub("^https?://[^/]+"; "")
                      | gsub("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"; "{id}"));
          .log.entries | to_entries[]
          | select(((.value.response.content.text // "") | contains("'"$CANARY"'"))
                   or ((.value.request.postData.text // "") | contains("'"$CANARY"'")))
          | .value as $e
          | "\($e.request.method) \($e | route) \($e.response.status) in "
            + (if (($e.response.content.text // "") | contains("'"$CANARY"'")) then "the answer" else "the request" end)
        ' "$f" 2>/dev/null | sort | uniq -c | sort -rn | head -20 || true
        echo "Saves that worked (2xx writes) before the first answer with the marker, in order:"
        jq -r '
          def route: (.request.url | sub("\\?.*$"; "") | sub("^https?://[^/]+"; "")
                      | gsub("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"; "{id}"));
          [.log.entries[] | select((.response.content.text // "") | contains("'"$CANARY"'")) ] as $hits
          | if ($hits | length) == 0 then empty else
              ($hits[0].startedDateTime) as $first
              | .log.entries[]
              | select(.startedDateTime <= $first and .request.method != "GET" and .response.status >= 200 and .response.status < 300)
              | "\(.request.method) \(route) \(.response.status)"
            end
        ' "$f" 2>/dev/null | head -30 || true
      fi
    done
    if [ -n "$found" ]; then
      echo "::error::A hidden value (CANARY#) reached an answer or the log during the Schemathesis run."
      exit 1
    fi
    ;;

  canaries-before-saves)
    # The full Schemathesis run also saves (a session, a story's status, the
    # settings). A save can change what the reveal rules show, on purpose: the
    # queue's current item is shown (phase 5, pick 4a) and its title carries the
    # marker. So its answers are searched only up to the first save that worked;
    # the reads-only run covers every read strictly, and the Go leak tests cover
    # answers after a save. Counts and routes only, never a value.
    f="${2:?usage: contract.sh canaries-before-saves FILE.har}"
    if [ ! -s "$f" ]; then
      echo "::error::$f is missing or empty: nothing was checked."
      exit 1
    fi
    counts="$(jq -r --arg c "$CANARY" '
      def saved: .request.method != "GET" and .response.status >= 200 and .response.status < 300
                 and (.request.url | test("/(reading-sessions|side-stories|settings)"));
      [.log.entries[]] as $e
      | ([$e | to_entries[] | select(.value | saved) | .key] | first // ($e | length)) as $cut
      | ($e[:$cut] | map(select(((.response.content.text // "") | contains($c))
                               or ((.request.postData.text // "") | contains($c)))) | length) as $hits
      | "\($cut) \($e | length) \($hits)"' "$f")"
    read -r cut total hits <<<"$counts"
    echo "$f: searched the first $cut of $total recorded requests (up to the first save that worked): $hits held a hidden value's marker."
    echo "Writes that worked, by route (what follows the first save is not searched here):"
    jq -r '.log.entries[]
           | select(.request.method != "GET" and .response.status >= 200 and .response.status < 300)
           | "\(.request.method) \(.request.url | sub("\\?.*$"; "") | sub("^https?://[^/]+"; "")) \(.response.status)"' "$f" \
      | sed -E 's/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/{id}/g' | sort | uniq -c | sort -rn | head -20 || true
    if [ "$hits" != "0" ]; then
      echo "::error::A hidden value (CANARY#) reached an answer before any save changed what is shown."
      exit 1
    fi
    ;;

  speed)
    # The web app's budget (web/src/budget/speed.ts) counts the API at 300 ms.
    # Only times are printed, never an answer.
    limit_ms=300
    url="http://127.0.0.1:8080/api/v1/views/home"
    : "${SESSION_TOKEN:?SESSION_TOKEN is not set}"
    times=""
    for _ in $(seq 1 21); do
      t="$(curl -s -o /dev/null -w '%{http_code} %{time_total}' --cookie "__Host-rezero_session=$SESSION_TOKEN" "$url")"
      code="${t%% *}"
      if [ "$code" != "200" ]; then
        echo "::error::GET /views/home answered $code, not 200."
        exit 1
      fi
      times="$times ${t#* }"
    done
    # The first answer warms the connection and is left out; the median of the other 20 is judged.
    median_ms="$(printf '%s\n' $times | tail -n +2 | awk '{ printf "%d\n", $1 * 1000 }' | sort -n | awk '{ a[NR] = $1 } END { print int((a[int((NR + 1) / 2)] + a[int(NR / 2) + 1]) / 2) }')"
    echo "GET /views/home, median of 20: $median_ms ms (limit $limit_ms ms)."
    if [ "$median_ms" -gt "$limit_ms" ]; then
      echo "::error::Home's API answer takes $median_ms ms (limit $limit_ms ms): the 2-second budget (PERF-5) no longer holds."
      exit 1
    fi
    ;;

  *)
    echo "usage: contract.sh breaking | canaries <file>... | speed" >&2
    exit 2
    ;;
esac
