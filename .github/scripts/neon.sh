#!/usr/bin/env bash
# Neon branches for CI (phase 6, D6 DB2). Needs NEON_API_KEY (a GitHub
# secret) and NEON_PROJECT_ID (a GitHub variable) in the environment.
#
#   neon.sh preview <git-branch>      make preview/<git-branch> a fresh copy of
#                                     production (create it, or reset it to its parent)
#   neon.sh url [branch] [--pooled]   print a connection string (the caller
#                                     captures and masks it; default: production)
#   neon.sh restore-point <label>     a restore point of production, no compute
#   neon.sh cleanup                   delete merged previews' branches and all
#                                     but the newest restore points
#
# Only "url" ever prints a connection string. Neon Free allows 10 branches per
# project, the main one included: production, dev, test, one or two
# previews and the restore points have to fit.
set -euo pipefail

KEEP_RESTORE_POINTS=3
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
      neon connection-string "$branch" "$@"
    else
      neon connection-string "$@"
    fi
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
    echo "usage: neon.sh preview <git-branch> | url [branch] [--pooled] | restore-point <label> | cleanup" >&2
    exit 2
    ;;
esac
