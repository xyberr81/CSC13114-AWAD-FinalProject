#!/usr/bin/env bash
# Stop what verify-web up.sh started: the Vite process group, API process group, and Postgres container.
# Keeps <run-dir>/evidence, web.log, api.log, seed.json and web-seed.json.
#
#   .claude/skills/verify-web/scripts/down.sh <run-dir>
set -uo pipefail
[ $# -eq 1 ] || {
  echo "usage: down.sh <run-dir>" >&2
  exit 2
}
DIR=$1
# shellcheck disable=SC1091
. "$DIR/env" || exit 1

if [ -n "${WEB_PGID:-}" ] && kill -0 -- "-$WEB_PGID" 2>/dev/null; then
  kill -TERM -- "-$WEB_PGID" 2>/dev/null
  for _ in $(seq 1 20); do
    kill -0 -- "-$WEB_PGID" 2>/dev/null || break
    sleep 0.25
  done
  kill -KILL -- "-$WEB_PGID" 2>/dev/null
  echo "web-down: stopped vite process group $WEB_PGID"
else
  echo "web-down: vite process ${WEB_PGID:-?} already gone"
fi

.claude/skills/verify/scripts/down.sh "$DIR"
