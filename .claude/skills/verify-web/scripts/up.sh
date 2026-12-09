#!/usr/bin/env bash
# Start a throw-away full-stack LeeTKOB instance for UI verification:
#   1. Postgres + migrated/seeded DB + Fastify API (via .claude/skills/verify/scripts/up.sh)
#   2. Password-authenticated web users (web-ta@verify.local, web-student@verify.local) in classA
#   3. Isolated Vite dev server on a random WEB_PORT proxying /v1 -> $BASE_URL
# Never reads .env. Prints the run directory last.
#
#   .claude/skills/verify-web/scripts/up.sh
set -euo pipefail

ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"
API_SCRIPTS=.claude/skills/verify/scripts
WEB_SCRIPTS=.claude/skills/verify-web/scripts

DIR=$("$API_SCRIPTS/up.sh" | tail -1)
# shellcheck disable=SC1091
. "$DIR/env"

fail() {
  echo "web-up: $1 (run dir: $DIR; clean up with $WEB_SCRIPTS/down.sh $DIR)" >&2
  exit 1
}

ADMIN_TOKEN=$(jq -r '.tokens.admin' "$DIR/seed.json")
TA_TOKEN=$(jq -r '.tokens.ta' "$DIR/seed.json")
CLASS_A=$(jq -r '.classes.classA' "$DIR/seed.json")
WEB_PASS="verify-pass-1234"

echo "web-up: seed password-authenticated web users"
post_json() {
  local token=$1 path=$2 body=$3 expected=$4
  local code
  code=$(curl -sS -o /dev/null -w '%{http_code}' \
    -X POST "$BASE_URL$path" \
    -H "Authorization: Bearer $token" \
    -H 'Content-Type: application/json' \
    -d "$body")
  [ "$code" = "$expected" ] || fail "POST $path returned $code (expected $expected)"
}

post_json "$ADMIN_TOKEN" /v1/users \
  "{\"email\":\"web-ta@verify.local\",\"password\":\"$WEB_PASS\",\"role\":\"ta\"}" 201
post_json "$ADMIN_TOKEN" /v1/users \
  "{\"email\":\"web-student@verify.local\",\"password\":\"$WEB_PASS\",\"role\":\"student\"}" 201
post_json "$ADMIN_TOKEN" "/v1/classes/$CLASS_A/members" \
  '{"email":"web-ta@verify.local","role":"ta"}' 200
post_json "$TA_TOKEN" "/v1/classes/$CLASS_A/members" \
  '{"email":"web-student@verify.local","role":"student"}' 200

cat >"$DIR/web-seed.json" <<EOF
{
  "password": "$WEB_PASS",
  "classA": { "id": $CLASS_A, "code": "CSC-A", "name": "Verify class A" },
  "users": {
    "ta": { "email": "web-ta@verify.local", "role": "ta" },
    "student": { "email": "web-student@verify.local", "role": "student" }
  }
}
EOF

WEB_PORT=$(node -e "const s=require('net').createServer();s.listen(0,'127.0.0.1',()=>{process.stdout.write(String(s.address().port));s.close()})")
WEB_URL="http://127.0.0.1:$WEB_PORT"

cat >>"$DIR/env" <<EOF
WEB_PORT=$WEB_PORT
WEB_URL=$WEB_URL
EOF

echo "web-up: vite on $WEB_URL (proxying /v1 -> $BASE_URL)"
# env -i: Vite sees only these variables, so .env and host secrets never leak in.
# setsid: Vite leads its own process group; down.sh kills exactly that group.
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=development \
  WEB_PORT="$WEB_PORT" API_TARGET="$BASE_URL" \
  setsid npm run dev -w @leetkob/web >"$DIR/web.log" 2>&1 </dev/null &
echo "WEB_PGID=$!" >>"$DIR/env"

for _ in $(seq 1 40); do
  if [ "$(curl -s -o /dev/null -w '%{http_code}' "$WEB_URL/login" 2>/dev/null || true)" = "200" ] &&
    [ "$(curl -s "$WEB_URL/v1/health" 2>/dev/null || true)" = '{"status":"ok"}' ]; then
    echo "web-up: ready ($WEB_URL)"
    echo "$DIR"
    exit 0
  fi
  sleep 0.5
done

tail -30 "$DIR/web.log" >&2 || true
fail "vite did not answer /login and /v1/health within 20 s"
