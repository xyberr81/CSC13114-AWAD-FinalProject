#!/usr/bin/env bash
# Read-only health check for a verify-web run: checks API + Postgres + Vite + proxy.
#
#   .claude/skills/verify-web/scripts/doctor.sh <run-dir>
set -uo pipefail
[ $# -eq 1 ] || {
  echo "usage: doctor.sh <run-dir>" >&2
  exit 2
}
DIR=$1
# shellcheck disable=SC1091
. "$DIR/env" || exit 1

ok=0
check() {
  local label=$1
  shift
  if "$@" >/dev/null 2>&1; then
    echo "ok   $label"
  else
    echo "FAIL $label"
    ok=1
  fi
}

.claude/skills/verify/scripts/doctor.sh "$DIR" || ok=1

check "vite process group ${WEB_PGID:-?} alive" \
  kill -0 -- "-${WEB_PGID:-0}"
check "web /login responds 200 ($WEB_URL/login)" \
  bash -c "[ \"\$(curl -s -o /dev/null -w '%{http_code}' '$WEB_URL/login')\" = '200' ]"
check "web proxy /v1/health responds ok" \
  bash -c "[ \"\$(curl -s '$WEB_URL/v1/health')\" = '{\"status\":\"ok\"}' ]"
check "web-seed.json present" \
  test -f "$DIR/web-seed.json"

exit "$ok"
