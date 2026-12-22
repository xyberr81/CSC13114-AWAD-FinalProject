#!/usr/bin/env bash
# Runs inside the Grafana container, on its standard input (deploy.sh), and keeps the passwords off
# every command line. Safe to run again: the passwords become those of /etc/leetkob/grafana.env.
set -euo pipefail

# Grafana reads GF_SECURITY_ADMIN_PASSWORD only when it makes its database.
printf '%s\n' "$GF_SECURITY_ADMIN_PASSWORD" |
  GF_PATHS_DATA=/data/grafana/data /otel-lgtm/grafana/bin/grafana cli --homepath /otel-lgtm/grafana \
    admin reset-admin-password --password-from-stdin >/dev/null

# as <login> <password> <path> [curl option...]
as() {
  local login=$1 password=$2 path=$3
  shift 3
  curl -sS -K <(printf 'user = "%s:%s"\n' "$login" "$password") "$@" "http://127.0.0.1:3000$path"
}
# api <method> <path> [curl option...]: sends the standard input as admin.
api() {
  local method=$1 path=$2
  shift 2
  as admin "$GF_SECURITY_ADMIN_PASSWORD" "$path" -X "$method" \
    -H 'Content-Type: application/json' --data-binary @- "$@"
}
# The same, and prints only the status code.
status_of() { api "$@" -o /dev/null -w '%{http_code}'; }

# The read-only account. A new account has the Viewer role; 412 means that it exists.
status=$(printf '{"login":"viewer","name":"Viewer","password":"%s"}' "$GRAFANA_VIEWER_PASSWORD" |
  status_of POST /api/admin/users)
case $status in
  200) echo 'grafana: made the account viewer' ;;
  412)
    # Grafana answers 500 to a new password that is the old one, so it is set only when it differs.
    if [ "$(as viewer "$GRAFANA_VIEWER_PASSWORD" /api/user -o /dev/null -w '%{http_code}')" != 200 ]; then
      id=$(api GET '/api/users/lookup?loginOrEmail=viewer' -f </dev/null | grep -oE '"id":[0-9]+' | cut -d: -f2)
      status=$(printf '{"password":"%s"}' "$GRAFANA_VIEWER_PASSWORD" |
        status_of PUT "/api/admin/users/$id/password")
      [ "$status" = 200 ] || { echo "grafana: the password of viewer answered $status" >&2 && exit 1; }
    fi
    ;;
  *) echo "grafana: making the account viewer answered $status" >&2 && exit 1 ;;
esac

# A running Grafana may not notice new files.
for what in dashboards alerting; do
  status=$(status_of POST "/api/admin/provisioning/$what/reload" </dev/null)
  case $status in
    200 | 202) ;;
    *) echo "grafana: reloading $what answered $status" >&2 && exit 1 ;;
  esac
done
