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

  *)
    echo "usage: contract.sh breaking | canaries <file>..." >&2
    exit 2
    ;;
esac
