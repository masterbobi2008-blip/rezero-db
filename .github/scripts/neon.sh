#!/usr/bin/env bash
# Neon branches for CI (phase 6, D6 DB2). Needs NEON_API_KEY (a GitHub
# secret) and NEON_PROJECT_ID (a GitHub variable) in the environment.
#
#   neon.sh preview <git-branch>      make preview/<git-branch> a fresh copy of
#                                     production (create it, or reset it to its parent)
#   neon.sh url [branch] [--pooled]   print the owner's connection string, for
#                                     migrations (the caller captures and masks
#                                     it; default branch: production)
#   neon.sh api-url <branch>          give the API's login (rezero_api) a new
#                                     password on that branch only, then print
#                                     its pooled connection string
#   neon.sh media-url <branch>        the same for the media service's login
#                                     (rezero_media)
#   neon.sh backup-url <branch>       the same for the backup's login, which only
#                                     reads (rezero_backup)
#   neon.sh restore-point <label>     a restore point of production, no compute
#   neon.sh cleanup                   delete merged previews' branches and all
#                                     but the newest restore points
#
# Only "url", "api-url", "media-url" and "backup-url" ever print a connection string. Neon Free allows 10 branches per
# project, the main one included: production, dev, test, one or two
# previews and the restore points have to fit.
set -euo pipefail

KEEP_RESTORE_POINTS=3
OWNER_ROLE=neondb_owner # runs the migrations; the apps never sign in as it
API_ROLE=rezero_api     # the Go API's own login (migration 00008)
MEDIA_ROLE=rezero_media # the media service's login (migration 00008)
BACKUP_ROLE=rezero_backup # the backup's own login (migration 00023)
PREVIEW_CU=0.25 # a fixed small compute: keeps the 100 free CU-hours a month far away

neon() { npx --yes neonctl@9.15.3 --no-analytics --no-color "$@"; }

# branch_names prints every branch's name, newest first.
branch_names() {
  neon branches list -o json |
    jq -r '(if type == "array" then . else .branches end) | sort_by(.created_at) | reverse | .[].name'
}

has_branch() { branch_names | grep -Fxq -- "$1"; }

case "${1:-}" in
  preview)
    name="preview/${2:?the git branch}"
    if has_branch "$name"; then
      # Back to production's state, so this phase's migrations run on a clean
      # copy every time (a migration edited mid-phase runs again).
      neon branches reset "$name" --parent -o json >/dev/null
      echo "Reset $name to production."
    else
      neon branches create --name "$name" --cu "$PREVIEW_CU" --no-secrets -o json >/dev/null
      echo "Created $name."
    fi
    ;;

  url)
    branch="${2:-}"
    shift $(( $# >= 2 ? 2 : 1 ))
    if [ -n "$branch" ]; then
      neon connection-string "$branch" --role-name "$OWNER_ROLE" "$@"
    else
      neon connection-string --role-name "$OWNER_ROLE" "$@"
    fi
    ;;

  api-url | media-url | backup-url)
    # A preview is a copy of production, roles and passwords included: a new
    # password on the preview's branch means its connection string never
    # opens production. The reset prints the password, so its output is
    # thrown away.
    branch="${2:?a branch}"
    role="$API_ROLE"
    [ "$1" = "media-url" ] && role="$MEDIA_ROLE"
    [ "$1" = "backup-url" ] && role="$BACKUP_ROLE"
    neon roles reset-password "$role" --branch "$branch" -o json >/dev/null
    neon connection-string "$branch" --role-name "$role" --pooled
    ;;

  restore-point)
    name="restore/$(date -u +%Y-%m-%d-%H%M)-${2:?a label}"
    neon branches create --name "$name" --no-compute --no-secrets -o json >/dev/null
    echo "Restore point $name."
    ;;

  cleanup)
    names="$(branch_names)"
    # A preview's branch goes once its git branch is gone or merged into main.
    for b in $(grep '^preview/' <<<"$names" || true); do
      git_branch="${b#preview/}"
      if ! git rev-parse -q --verify "refs/remotes/origin/$git_branch" >/dev/null \
        || git merge-base --is-ancestor "refs/remotes/origin/$git_branch" HEAD; then
        neon branches delete "$b" -o json >/dev/null
        echo "Deleted $b (its phase is merged or gone)."
      fi
    done
    # Restore points: keep the newest few.
    for b in $(grep '^restore/' <<<"$names" | tail -n +$((KEEP_RESTORE_POINTS + 1)) || true); do
      neon branches delete "$b" -o json >/dev/null
      echo "Deleted $b (older restore point)."
    done
    echo "Branches now: $(branch_names | wc -l) of 10."
    ;;

  *)
    echo "usage: neon.sh preview <git-branch> | url [branch] [--pooled] | api-url <branch> | media-url <branch> | backup-url <branch> | restore-point <label> | cleanup" >&2
    exit 2
    ;;
esac
