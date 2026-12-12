#!/usr/bin/env bash
# Health check after a deploy (D13, REL-3; phase 8). CI runs it on every
# preview, and on production twice: on the new deployment's own address
# before it takes traffic, and on the public address after the promote.
#
#   health.sh <address> [--protected]
#
# ROUTES=closed (production, until sign-in in phase 12): the routes added in
# phase 9 must answer 404 there; otherwise (previews) they must answer.
#
# --protected: the address sits behind Vercel's sign-in (previews, and a
# production deployment not yet promoted). `vercel curl` gets past it with
# the project's automation bypass secret; VERCEL_TOKEN comes from the
# environment. Nothing secret is printed.
#
# It passes when /api/v1/health answers 200 with status ok, the database
# ok, this code's version and this commit, and both a Go answer and a static
# file carry the security headers (SEC-3), and the API's answers can't be
# cached (D8, phase 10: "private, no-store", no ETag or Last-Modified).
# Phase 11: "/" is the web app, a deep link (/dev/crash) gets the same page
# with its headers, a missing file of the app is a 404 (not the page), and
# crash reports are closed on production and recorded on a preview.
# On a preview it also prints how long the views take (phase 10; nothing
# fails on speed yet). Neon may be asleep and a cold function slow, so it
# tries a few times before failing.
set -euo pipefail

base="${1:?the address of a deployment}"
base="${base%/}"
case "$base" in http*) ;; *) base="https://$base" ;; esac
protected="${2:-}"

want_version="$(sed -n 's/^const Version = "\(.*\)"$/\1/p' server/internal/buildinfo/buildinfo.go)"
want_commit="${GITHUB_SHA:0:7}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# fetch <path> <name> [json body to POST]: headers into $tmp/<name>.h, body
# into $tmp/<name>.b.
fetch() {
  local args=(--silent --show-error --max-time 40 --dump-header "$tmp/$2.h" --output "$tmp/$2.b")
  if [ -n "${3:-}" ]; then args+=(--request POST --header "Content-Type: application/json" --data "$3"); fi
  if [ "$protected" = "--protected" ]; then
    npx --yes vercel@68 curl "$base$1" --yes -- "${args[@]}"
  else
    curl "${args[@]}" "$base$1"
  fi
}

# header <name> <file>: a header's value (names ignore case).
header() { grep -i "^$1:" "$2" | head -n 1 | cut -d: -f2- | tr -d '\r' | sed 's/^ *//' || true; }

status_of() { head -n 1 "$1" | awk '{print $2}'; }

check_health() {
  fetch /api/v1/health health || return 1
  echo "Answer $(status_of "$tmp/health.h"): $(cat "$tmp/health.b")"
  [ "$(status_of "$tmp/health.h")" = "200" ] || return 1
  jq -e --arg v "$want_version" --arg c "$want_commit" \
    '.status == "ok" and .database.status == "ok" and .version == $v and .commit == $c' \
    "$tmp/health.b" >/dev/null
}

ok=""
for try in 1 2 3 4 5 6; do
  if check_health; then ok=1; break; fi
  echo "Not healthy yet (try $try of 6); waiting 15 seconds."
  sleep 15
done
if [ -z "$ok" ]; then
  echo "::error::$base/api/v1/health isn't healthy (want status ok, database ok, version $want_version, commit $want_commit)."
  exit 1
fi

failed=""
need() { # need <file> <header> <text it must contain>
  local v
  v="$(header "$2" "$1")"
  if [ -z "$v" ] || [[ "$v" != *"$3"* ]]; then
    echo "::error::$4 is missing $2 containing \"$3\" (got \"$v\")."
    failed=1
  fi
}
fetch / page
for f in "$tmp/health.h:the API's answer" "$tmp/page.h:the static page"; do
  file="${f%%:*}"; what="${f#*:}"
  need "$file" Strict-Transport-Security "max-age=" "$what"
  need "$file" X-Content-Type-Options nosniff "$what"
  need "$file" Referrer-Policy no-referrer "$what"
  need "$file" X-Frame-Options DENY "$what"
  need "$file" Permissions-Policy "camera=()" "$what"
  need "$file" Cross-Origin-Opener-Policy same-origin "$what"
done
need "$tmp/health.h" Content-Security-Policy "default-src 'none'" "the API's answer"
need "$tmp/health.h" Cache-Control "private, no-store" "the API's answer"
need "$tmp/page.h" Content-Security-Policy "default-src 'self'" "the static page"
# The web app (phase 11): its page at "/" and at a deep link, which Vercel
# answers with the same page (the app picks the route in the browser); a
# missing file of the app stays a 404.
fetch /dev/crash deep || failed=1
for f in page:/ deep:/dev/crash; do
  name="${f%%:*}"; path="${f#*:}"
  if [ "$(status_of "$tmp/$name.h")" != "200" ] || ! grep -q 'id="root"' "$tmp/$name.b"; then
    echo "::error::$path isn't the web app's page (status $(status_of "$tmp/$name.h"))."
    failed=1
  fi
done
need "$tmp/deep.h" Content-Security-Policy "default-src 'self'" "a deep link into the web app"
need "$tmp/deep.h" X-Frame-Options DENY "a deep link into the web app"
fetch /assets/no-such-file.js asset || failed=1
if [ "$(status_of "$tmp/asset.h")" != "404" ]; then
  echo "::error::A missing file of the web app answered $(status_of "$tmp/asset.h"), not 404."
  failed=1
fi
# Phase 9's routes: closed on production until sign-in (pick 3a), open on
# previews. The settings are the smallest of them to read.
fetch /api/v1/settings settings || failed=1
got="$(status_of "$tmp/settings.h")"
if [ "${ROUTES:-open}" = "closed" ]; then
  if [ "$got" != "404" ]; then
    echo "::error::/api/v1/settings answered $got on production; phase 9's routes must be closed there until sign-in (404)."
    failed=1
  fi
elif [ "$got" != "200" ]; then
  echo "::error::/api/v1/settings answered $got; phase 9's routes must answer on a preview (200)."
  failed=1
fi
# Crash reports (phase 11): closed on production until sign-in (pick 4c);
# on a preview a test report is recorded and its ID comes back.
fetch /api/v1/crash-reports crash \
  '{"errorId":"E-CHECKS","kind":"test","errorType":"Error","page":"/dev/crash","webCommit":"local"}' || failed=1
got="$(status_of "$tmp/crash.h")"
if [ "${ROUTES:-open}" = "closed" ]; then
  if [ "$got" != "404" ]; then
    echo "::error::/api/v1/crash-reports answered $got on production; it must be closed there until sign-in (404)."
    failed=1
  fi
elif [ "$got" != "200" ] || ! jq -e '.errorId | test("^E-[2-9A-HJKMNP-Z]{6}$")' "$tmp/crash.b" >/dev/null; then
  echo "::error::/api/v1/crash-reports answered $got on a preview; a test report must be recorded (200 with its error ID)."
  failed=1
else
  echo "A test crash report is in the preview's log as $(jq -r .errorId "$tmp/crash.b") (event web.crash)."
fi
# Nothing about an answer may be compared or revalidated (D8, phase 10).
for f in "$tmp/health.h:/api/v1/health" "$tmp/settings.h:/api/v1/settings"; do
  file="${f%%:*}"; what="${f#*:}"
  for h in ETag Last-Modified; do
    if [ -n "$(header "$h" "$file")" ]; then
      echo "::error::$what sends $h; the API's answers must never carry one (D8)."
      failed=1
    fi
  done
done

# timed <method> <path> [body]: the status and seconds one request took.
timed() {
  local args=(--silent --show-error --max-time 40 --output /dev/null --write-out '%{http_code} %{time_total}' --request "$1")
  if [ -n "${3:-}" ]; then args+=(--header "Content-Type: application/json" --data "$3"); fi
  if [ "$protected" = "--protected" ]; then
    npx --yes vercel@68 curl "$base$2" --yes -- "${args[@]}" | tail -n 1
  else
    curl "${args[@]}" "$base$2"
  fi
}
# Speed on a preview (phase 9 left it to phase 10): each view twice, the
# second on a warm function and an awake database. Reported, not checked.
if [ "${ROUTES:-open}" != "closed" ]; then
  speeds=""
  for r in "GET /api/v1/views/home" "GET /api/v1/views/side-content" \
    'POST /api/v1/previews/score {"values":{"character":"2.5","world":"1.1","reach":"2.6","craft":"0.3"}}'; do
    read -r method path body <<<"$r"
    first="$(timed "$method" "$path" "${body:-}" || echo "failed")"
    second="$(timed "$method" "$path" "${body:-}" || echo "failed")"
    speeds="$speeds $path: $first s then $second s;"
  done
  echo "::notice title=Speed (status, seconds)::$speeds"
fi
[ -z "$failed" ] || exit 1
echo "Healthy: version $want_version, commit $want_commit, database ok, security headers present, the web app served, phase 9's and 11's routes ${ROUTES:-open}."
